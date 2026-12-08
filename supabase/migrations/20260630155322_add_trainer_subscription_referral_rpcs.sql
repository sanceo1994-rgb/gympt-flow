create or replace function public.record_trainer_referral_unchecked(p_code text, p_referred_user_id uuid)
returns public.trainer_referrals
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_code text := upper(trim(coalesce(p_code, '')));
  code_row public.trainer_referral_codes%rowtype;
  referred_trainer public.trainers%rowtype;
  referral_row public.trainer_referrals%rowtype;
begin
  if p_referred_user_id is null or normalized_code = '' then
    return null;
  end if;

  select * into code_row
  from public.trainer_referral_codes
  where upper(code) = normalized_code
    and is_active = true;

  if not found then
    raise exception 'referral code not found';
  end if;

  select * into referred_trainer
  from public.trainers
  where user_id = p_referred_user_id;

  if found and referred_trainer.id = code_row.trainer_id then
    raise exception 'self referral is not allowed';
  end if;

  insert into public.trainer_referrals (
    referral_code_id,
    referrer_trainer_id,
    referred_user_id,
    referred_trainer_id,
    status
  )
  values (
    code_row.id,
    code_row.trainer_id,
    p_referred_user_id,
    case when found then referred_trainer.id else null end,
    case when found then 'signed_up' else 'pending_signup' end
  )
  on conflict (referred_user_id) do update set
    referred_trainer_id = coalesce(excluded.referred_trainer_id, public.trainer_referrals.referred_trainer_id),
    status = case
      when public.trainer_referrals.status = 'pending_signup' and excluded.referred_trainer_id is not null
        then 'signed_up'
      else public.trainer_referrals.status
    end,
    updated_at = now()
  returning * into referral_row;

  return referral_row;
end;
$$;

revoke execute on function public.record_trainer_referral_unchecked(text, uuid) from public, anon, authenticated;

create or replace function public.claim_trainer_referral_code(p_code text, p_referred_user_id uuid default auth.uid())
returns public.trainer_referrals
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_referred_user_id is null or p_referred_user_id is distinct from auth.uid() then
    raise exception 'not allowed';
  end if;

  return public.record_trainer_referral_unchecked(p_code, p_referred_user_id);
end;
$$;

grant execute on function public.claim_trainer_referral_code(text, uuid) to authenticated;

create or replace function public.set_trainer_subscription_plan(p_trainer_id uuid, p_plan_id text)
returns public.trainer_subscriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  trainer_row public.trainers%rowtype;
  plan_row public.subscription_plans%rowtype;
  subscription_row public.trainer_subscriptions%rowtype;
begin
  select * into trainer_row
  from public.trainers
  where id = p_trainer_id;

  if not found then
    raise exception 'trainer not found';
  end if;

  if trainer_row.user_id is distinct from auth.uid() and not public.is_admin() then
    raise exception 'not allowed';
  end if;

  select * into plan_row
  from public.subscription_plans
  where id = p_plan_id;

  if not found then
    raise exception 'subscription plan not found';
  end if;

  update public.trainers
  set subscription_plan = p_plan_id,
      updated_at = now()
  where id = p_trainer_id;

  insert into public.trainer_subscriptions (
    trainer_id,
    plan_id,
    status,
    billing_interval,
    current_period_start,
    current_period_end
  )
  values (
    p_trainer_id,
    p_plan_id,
    'active',
    'monthly',
    now(),
    case when p_plan_id = 'free' then null else now() + interval '1 month' end
  )
  on conflict (trainer_id) do update set
    plan_id = excluded.plan_id,
    status = excluded.status,
    billing_interval = excluded.billing_interval,
    current_period_start = excluded.current_period_start,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = false,
    updated_at = now()
  returning * into subscription_row;

  return subscription_row;
end;
$$;

grant execute on function public.set_trainer_subscription_plan(uuid, text) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text := new.raw_user_meta_data->>'role';
  requested_gym_id uuid := null;
  trainer_row public.trainers%rowtype;
  invite_code text := nullif(new.raw_user_meta_data->>'invite_code', '');
begin
  if (new.raw_user_meta_data->>'gym_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    requested_gym_id := (new.raw_user_meta_data->>'gym_id')::uuid;
  end if;

  insert into public.profiles (id, display_name, avatar_url, email)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data->>'name', ''),
      nullif(new.raw_user_meta_data->>'full_name', ''),
      split_part(new.email, '@', 1)
    ),
    coalesce(
      nullif(new.raw_user_meta_data->>'avatar_url', ''),
      nullif(new.raw_user_meta_data->>'picture', '')
    ),
    new.email
  )
  on conflict (id) do update set
    display_name = excluded.display_name,
    avatar_url = coalesce(excluded.avatar_url, public.profiles.avatar_url),
    email = excluded.email,
    updated_at = now();

  if requested_role in ('trainer', 'student') then
    insert into public.user_roles (user_id, role)
    values (new.id, requested_role::public.app_role)
    on conflict (user_id, role) do nothing;
  end if;

  if requested_role = 'trainer' then
    insert into public.trainers (
      user_id,
      name,
      gym,
      gym_id,
      intro,
      avatar_url,
      theme_from,
      theme_to
    ) values (
      new.id,
      coalesce(
        nullif(new.raw_user_meta_data->>'name', ''),
        nullif(new.raw_user_meta_data->>'full_name', ''),
        split_part(new.email, '@', 1)
      ),
      nullif(new.raw_user_meta_data->>'gym', ''),
      requested_gym_id,
      nullif(new.raw_user_meta_data->>'intro', ''),
      coalesce(
        nullif(new.raw_user_meta_data->>'avatar_url', ''),
        nullif(new.raw_user_meta_data->>'picture', '')
      ),
      coalesce(nullif(new.raw_user_meta_data->>'theme_from', ''), '#FF4E97'),
      coalesce(nullif(new.raw_user_meta_data->>'theme_to', ''), '#FF6FB1')
    )
    on conflict (user_id) do update set
      name = excluded.name,
      gym = excluded.gym,
      gym_id = excluded.gym_id,
      intro = excluded.intro,
      avatar_url = coalesce(excluded.avatar_url, public.trainers.avatar_url),
      theme_from = excluded.theme_from,
      theme_to = excluded.theme_to,
      updated_at = now()
    returning * into trainer_row;

    insert into public.trainer_subscriptions (trainer_id, plan_id, status, billing_interval, current_period_start)
    values (trainer_row.id, coalesce(trainer_row.subscription_plan, 'free'), 'active', 'monthly', now())
    on conflict (trainer_id) do nothing;

    perform public.create_trainer_referral_code_unchecked(trainer_row.id);
  end if;

  if invite_code is not null then
    perform public.record_trainer_referral_unchecked(invite_code, new.id);
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

select pg_notify('pgrst', 'reload schema');

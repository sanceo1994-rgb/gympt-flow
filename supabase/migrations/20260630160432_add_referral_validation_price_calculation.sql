create table if not exists public.subscription_discounts (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  discount_type text not null,
  amount integer not null default 1000,
  status text not null default 'active',
  source_referral_id uuid references public.trainer_referrals(id) on delete set null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscription_discounts_type_check check (
    discount_type in ('referred_signup', 'referral_reward', 'annual', 'manual')
  ),
  constraint subscription_discounts_status_check check (status in ('active', 'inactive')),
  constraint subscription_discounts_amount_check check (amount >= 0)
);

create unique index if not exists subscription_discounts_referral_type_uidx
  on public.subscription_discounts(trainer_id, discount_type, source_referral_id)
  where source_referral_id is not null;

create index if not exists subscription_discounts_trainer_status_idx
  on public.subscription_discounts(trainer_id, status, starts_at);

drop trigger if exists subscription_discounts_touch on public.subscription_discounts;
create trigger subscription_discounts_touch
  before update on public.subscription_discounts
  for each row execute function public.touch_updated_at();

alter table public.subscription_discounts enable row level security;

drop policy if exists "subscription_discounts_select_own" on public.subscription_discounts;
create policy "subscription_discounts_select_own" on public.subscription_discounts
  for select to authenticated
  using (exists (
    select 1 from public.trainers t
    where t.id = trainer_id and t.user_id = auth.uid()
  ));

create or replace function public.mask_referrer_name(p_name text)
returns text
language sql
immutable
as $$
  select case
    when coalesce(trim(p_name), '') = '' then '트레이너'
    when length(trim(p_name)) <= 1 then trim(p_name) || '*'
    when length(trim(p_name)) = 2 then substr(trim(p_name), 1, 1) || '*'
    else substr(trim(p_name), 1, 1) || repeat('*', greatest(length(trim(p_name)) - 2, 1)) || substr(trim(p_name), length(trim(p_name)), 1)
  end
$$;

create or replace function public.validate_referral_code(p_code text, p_referred_user_id uuid default auth.uid())
returns table (
  valid boolean,
  reason text,
  masked_referrer_name text
)
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_code text := upper(trim(coalesce(p_code, '')));
  code_row public.trainer_referral_codes%rowtype;
  referrer public.trainers%rowtype;
  referred public.trainers%rowtype;
begin
  if normalized_code = '' then
    return query select false, 'empty_code', null::text;
    return;
  end if;

  select * into code_row
  from public.trainer_referral_codes
  where upper(code) = normalized_code;

  if not found then
    return query select false, 'not_found', null::text;
    return;
  end if;

  if not code_row.is_active then
    return query select false, 'disabled', null::text;
    return;
  end if;

  select * into referrer
  from public.trainers
  where id = code_row.trainer_id;

  if not found then
    return query select false, 'referrer_missing', null::text;
    return;
  end if;

  if p_referred_user_id is not null then
    select * into referred
    from public.trainers
    where user_id = p_referred_user_id;

    if found and referred.id = referrer.id then
      return query select false, 'self_referral', null::text;
      return;
    end if;

    if exists (
      select 1 from public.trainer_referrals r
      where r.referred_user_id = p_referred_user_id
    ) then
      return query select false, 'already_applied', null::text;
      return;
    end if;

    if exists (
      select 1
      from auth.users referred_user
      join auth.users referrer_user on referrer_user.id = referrer.user_id
      where referred_user.id = p_referred_user_id
        and (
          lower(coalesce(referred_user.email, '')) = lower(coalesce(referrer_user.email, ''))
          or regexp_replace(coalesce(referred_user.raw_user_meta_data->>'phone', ''), '[^0-9]', '', 'g')
             = regexp_replace(coalesce(referrer_user.raw_user_meta_data->>'phone', ''), '[^0-9]', '', 'g')
        )
        and (
          coalesce(referred_user.email, '') <> ''
          or coalesce(referred_user.raw_user_meta_data->>'phone', '') <> ''
        )
    ) then
      return query select false, 'same_identity', null::text;
      return;
    end if;
  end if;

  return query select true, 'ok', public.mask_referrer_name(referrer.name);
end;
$$;

grant execute on function public.validate_referral_code(text, uuid) to anon, authenticated;

create or replace function public.calculate_trainer_subscription_price(
  p_trainer_id uuid,
  p_plan_id text,
  p_billing_interval text default 'monthly'
)
returns table (
  original_amount integer,
  annual_discount_amount integer,
  referral_discount_amount integer,
  discount_amount integer,
  final_amount integer,
  active_referral_count integer,
  referred_signup_discount_amount integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  trainer_row public.trainers%rowtype;
  plan_row public.subscription_plans%rowtype;
  base_amount integer;
  annual_discount integer := 0;
  referred_discount integer := 0;
  reward_discount integer := 0;
  active_rewards integer := 0;
  total_discount integer := 0;
  computed_final integer := 1000;
begin
  if p_billing_interval not in ('monthly', 'annual') then
    raise exception 'invalid billing interval';
  end if;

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

  base_amount := case
    when p_billing_interval = 'annual' then plan_row.monthly_price * 12
    else plan_row.monthly_price
  end;

  annual_discount := case
    when p_billing_interval = 'annual' then round(base_amount * 0.3)::integer
    else 0
  end;

  select coalesce(sum(d.amount), 0)::integer into referred_discount
  from public.subscription_discounts d
  where d.trainer_id = p_trainer_id
    and d.discount_type = 'referred_signup'
    and d.status = 'active'
    and d.starts_at <= now()
    and (d.ends_at is null or d.ends_at > now());

  select
    count(*)::integer,
    coalesce(sum(d.amount), 0)::integer
  into active_rewards, reward_discount
  from public.subscription_discounts d
  where d.trainer_id = p_trainer_id
    and d.discount_type = 'referral_reward'
    and d.status = 'active'
    and d.starts_at <= now()
    and (d.ends_at is null or d.ends_at > now());

  total_discount := annual_discount + referred_discount + reward_discount;
  computed_final := greatest(1000, base_amount - total_discount);

  if plan_row.monthly_price = 0 then
    computed_final := 0;
    total_discount := 0;
    annual_discount := 0;
    referred_discount := 0;
    reward_discount := 0;
  end if;

  return query select
    base_amount,
    annual_discount,
    referred_discount + reward_discount,
    total_discount,
    computed_final,
    active_rewards,
    referred_discount;
end;
$$;

grant execute on function public.calculate_trainer_subscription_price(uuid, text, text) to authenticated;

create or replace function public.claim_trainer_referral_code(p_code text, p_referred_user_id uuid default auth.uid())
returns public.trainer_referrals
language plpgsql
security definer
set search_path = public
as $$
declare
  referral_row public.trainer_referrals%rowtype;
  referred_trainer public.trainers%rowtype;
begin
  if p_referred_user_id is null or p_referred_user_id is distinct from auth.uid() then
    raise exception 'not allowed';
  end if;

  referral_row := public.record_trainer_referral_unchecked(p_code, p_referred_user_id);

  if referral_row.id is not null then
    select * into referred_trainer
    from public.trainers
    where user_id = p_referred_user_id;

    if found then
      insert into public.subscription_discounts (
        trainer_id,
        discount_type,
        amount,
        status,
        source_referral_id,
        starts_at
      )
      values (
        referred_trainer.id,
        'referred_signup',
        1000,
        'active',
        referral_row.id,
        now()
      )
      on conflict (trainer_id, discount_type, source_referral_id)
      where source_referral_id is not null
      do update set
        status = 'active',
        amount = excluded.amount,
        starts_at = least(public.subscription_discounts.starts_at, excluded.starts_at),
        ends_at = null,
        updated_at = now();
    end if;
  end if;

  return referral_row;
end;
$$;

grant execute on function public.claim_trainer_referral_code(text, uuid) to authenticated;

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
  referral_row public.trainer_referrals%rowtype;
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
    referral_row := public.record_trainer_referral_unchecked(invite_code, new.id);

    if referral_row.id is not null and requested_role = 'trainer' and trainer_row.id is not null then
      insert into public.subscription_discounts (
        trainer_id,
        discount_type,
        amount,
        status,
        source_referral_id,
        starts_at
      )
      values (
        trainer_row.id,
        'referred_signup',
        1000,
        'active',
        referral_row.id,
        now()
      )
      on conflict (trainer_id, discount_type, source_referral_id)
      where source_referral_id is not null
      do update set
        status = 'active',
        amount = excluded.amount,
        ends_at = null,
        updated_at = now();
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

select pg_notify('pgrst', 'reload schema');

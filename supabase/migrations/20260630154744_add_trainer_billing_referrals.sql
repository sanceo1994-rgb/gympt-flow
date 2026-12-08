create table if not exists public.trainer_subscriptions (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  plan_id text not null references public.subscription_plans(id),
  status text not null default 'active',
  billing_interval text not null default 'monthly',
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz,
  trial_ends_at timestamptz,
  cancel_at_period_end boolean not null default false,
  provider text,
  provider_customer_id text,
  provider_subscription_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trainer_subscriptions_one_current unique (trainer_id),
  constraint trainer_subscriptions_status_check check (status in ('trialing', 'active', 'past_due', 'cancelled', 'incomplete')),
  constraint trainer_subscriptions_interval_check check (billing_interval in ('monthly', 'annual'))
);

create unique index if not exists trainer_subscriptions_provider_subscription_uidx
  on public.trainer_subscriptions(provider, provider_subscription_id)
  where provider is not null and provider_subscription_id is not null;

create index if not exists trainer_subscriptions_plan_idx on public.trainer_subscriptions(plan_id);

drop trigger if exists trainer_subscriptions_touch on public.trainer_subscriptions;
create trigger trainer_subscriptions_touch
  before update on public.trainer_subscriptions
  for each row execute function public.touch_updated_at();

create table if not exists public.trainer_billing_events (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  subscription_id uuid references public.trainer_subscriptions(id) on delete set null,
  event_type text not null,
  status text not null default 'succeeded',
  title text not null,
  amount integer not null default 0,
  currency text not null default 'KRW',
  occurred_at timestamptz not null default now(),
  payment_method_label text,
  provider text,
  provider_event_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint trainer_billing_events_type_check check (event_type in ('subscription_payment', 'alimtalk_topup', 'referral_credit', 'manual_adjustment')),
  constraint trainer_billing_events_status_check check (status in ('pending', 'succeeded', 'failed', 'refunded'))
);

create unique index if not exists trainer_billing_events_provider_event_uidx
  on public.trainer_billing_events(provider, provider_event_id)
  where provider is not null and provider_event_id is not null;

create index if not exists trainer_billing_events_trainer_time_idx
  on public.trainer_billing_events(trainer_id, occurred_at desc);

create table if not exists public.trainer_referral_codes (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  code text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trainer_referral_codes_one_per_trainer unique (trainer_id),
  constraint trainer_referral_codes_code_format check (code ~ '^PGPT-[A-Z0-9]{8}$')
);

create unique index if not exists trainer_referral_codes_code_uidx
  on public.trainer_referral_codes(upper(code));

drop trigger if exists trainer_referral_codes_touch on public.trainer_referral_codes;
create trigger trainer_referral_codes_touch
  before update on public.trainer_referral_codes
  for each row execute function public.touch_updated_at();

create table if not exists public.trainer_referrals (
  id uuid primary key default gen_random_uuid(),
  referral_code_id uuid not null references public.trainer_referral_codes(id),
  referrer_trainer_id uuid not null references public.trainers(id),
  referred_user_id uuid not null references auth.users(id) on delete cascade,
  referred_trainer_id uuid references public.trainers(id) on delete set null,
  status text not null default 'pending_signup',
  reward_weeks_referrer integer not null default 1,
  reward_weeks_referred integer not null default 1,
  first_schedule_at timestamptz,
  first_payment_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trainer_referrals_status_check check (status in ('pending_signup', 'signed_up', 'first_schedule_created', 'first_payment_completed', 'rewarded', 'cancelled')),
  constraint trainer_referrals_not_self check (referrer_trainer_id is distinct from referred_trainer_id),
  constraint trainer_referrals_one_referral_per_user unique (referred_user_id)
);

create index if not exists trainer_referrals_referrer_idx
  on public.trainer_referrals(referrer_trainer_id, created_at desc);

drop trigger if exists trainer_referrals_touch on public.trainer_referrals;
create trigger trainer_referrals_touch
  before update on public.trainer_referrals
  for each row execute function public.touch_updated_at();

alter table public.trainer_subscriptions enable row level security;
alter table public.trainer_billing_events enable row level security;
alter table public.trainer_referral_codes enable row level security;
alter table public.trainer_referrals enable row level security;

drop policy if exists "trainer_subscriptions_select_own" on public.trainer_subscriptions;
create policy "trainer_subscriptions_select_own" on public.trainer_subscriptions
  for select to authenticated
  using (exists (
    select 1 from public.trainers t
    where t.id = trainer_id and t.user_id = auth.uid()
  ));

drop policy if exists "trainer_billing_events_select_own" on public.trainer_billing_events;
create policy "trainer_billing_events_select_own" on public.trainer_billing_events
  for select to authenticated
  using (exists (
    select 1 from public.trainers t
    where t.id = trainer_id and t.user_id = auth.uid()
  ));

drop policy if exists "trainer_referral_codes_select_own" on public.trainer_referral_codes;
create policy "trainer_referral_codes_select_own" on public.trainer_referral_codes
  for select to authenticated
  using (exists (
    select 1 from public.trainers t
    where t.id = trainer_id and t.user_id = auth.uid()
  ));

drop policy if exists "trainer_referrals_select_referrer_or_referred" on public.trainer_referrals;
create policy "trainer_referrals_select_referrer_or_referred" on public.trainer_referrals
  for select to authenticated
  using (
    referred_user_id = auth.uid()
    or exists (
      select 1 from public.trainers t
      where t.id = referrer_trainer_id and t.user_id = auth.uid()
    )
  );

create or replace function public.generate_trainer_referral_code()
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  candidate text;
begin
  loop
    candidate := 'PGPT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (
      select 1 from public.trainer_referral_codes c
      where upper(c.code) = candidate
    );
  end loop;
  return candidate;
end;
$$;

revoke execute on function public.generate_trainer_referral_code() from public, anon, authenticated;

create or replace function public.ensure_trainer_referral_code(p_trainer_id uuid)
returns public.trainer_referral_codes
language plpgsql
security definer
set search_path = public
as $$
declare
  trainer_row public.trainers%rowtype;
  code_row public.trainer_referral_codes%rowtype;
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

  select * into code_row
  from public.trainer_referral_codes
  where trainer_id = p_trainer_id;

  if found then
    return code_row;
  end if;

  loop
    begin
      insert into public.trainer_referral_codes (trainer_id, code)
      values (p_trainer_id, public.generate_trainer_referral_code())
      returning * into code_row;
      return code_row;
    exception when unique_violation then
      -- Extremely unlikely, but the unique index is the final guard.
    end;
  end loop;
end;
$$;

grant execute on function public.ensure_trainer_referral_code(uuid) to authenticated;

create or replace function public.create_trainer_referral_code_unchecked(p_trainer_id uuid)
returns public.trainer_referral_codes
language plpgsql
security definer
set search_path = public
as $$
declare
  code_row public.trainer_referral_codes%rowtype;
begin
  select * into code_row
  from public.trainer_referral_codes
  where trainer_id = p_trainer_id;

  if found then
    return code_row;
  end if;

  loop
    begin
      insert into public.trainer_referral_codes (trainer_id, code)
      values (p_trainer_id, public.generate_trainer_referral_code())
      returning * into code_row;
      return code_row;
    exception when unique_violation then
      -- Retry until the DB-level unique index accepts the code.
    end;
  end loop;
end;
$$;

revoke execute on function public.create_trainer_referral_code_unchecked(uuid) from public, anon, authenticated;

create or replace function public.claim_trainer_referral_code(p_code text, p_referred_user_id uuid default auth.uid())
returns public.trainer_referrals
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_code text := upper(trim(p_code));
  code_row public.trainer_referral_codes%rowtype;
  referred_trainer public.trainers%rowtype;
  referral_row public.trainer_referrals%rowtype;
begin
  if p_referred_user_id is null or p_referred_user_id is distinct from auth.uid() then
    raise exception 'not allowed';
  end if;

  if normalized_code = '' then
    raise exception 'referral code is required';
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

grant execute on function public.claim_trainer_referral_code(text, uuid) to authenticated;

insert into public.trainer_subscriptions (
  trainer_id,
  plan_id,
  status,
  billing_interval,
  current_period_start,
  current_period_end
)
select
  t.id,
  coalesce(t.subscription_plan, 'free'),
  'active',
  'monthly',
  t.created_at,
  case
    when coalesce(t.subscription_plan, 'free') = 'free' then null
    else t.created_at + interval '1 month'
  end
from public.trainers t
on conflict (trainer_id) do update set
  plan_id = excluded.plan_id,
  updated_at = now();

do $$
declare
  trainer_row record;
begin
  for trainer_row in select id from public.trainers loop
    perform public.create_trainer_referral_code_unchecked(trainer_row.id);
  end loop;
end;
$$;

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

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

select pg_notify('pgrst', 'reload schema');

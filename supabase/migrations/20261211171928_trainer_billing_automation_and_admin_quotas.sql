-- Billing automation and admin quota controls.
--
-- 1. trainers.subscription_plan can no longer be changed by the trainer
--    (directly or through set_trainer_subscription_plan) to a paid plan.
--    Paid plans come only from a confirmed payment or from an admin.
-- 2. apply_trainer_subscription_payment(): the payment server (service role)
--    calls it once per payment. A succeeded payment of the right amount
--    switches the plan and extends the period; a failed one marks it past due.
--    The same payment id is never applied twice.
-- 3. expire_trainer_subscriptions(): runs every night (pg_cron) and moves ended
--    subscriptions back to Free.
-- 4. Admins can set a trainer's monthly Alimtalk allowance, give or take extra
--    Alimtalk, and give or take credits. Every admin change goes to
--    admin_audit_log.

-- ---------------------------------------------------------------------------
-- Audit log
-- ---------------------------------------------------------------------------
create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_user_id uuid,
  trainer_id uuid references public.trainers(id) on delete cascade,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  note text,
  created_at timestamptz not null default now()
);

create index admin_audit_log_trainer_idx on public.admin_audit_log (trainer_id, created_at desc);

alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;
grant all on public.admin_audit_log to service_role;

create policy "admin_audit_log_admin_select" on public.admin_audit_log
  for select to authenticated using (coalesce(public.is_admin(), false));
grant select on public.admin_audit_log to authenticated;

-- ---------------------------------------------------------------------------
-- Plan column guard
-- ---------------------------------------------------------------------------
-- Functions below set app.plan_sync = 'on' for the one update they make.
create or replace function public.guard_trainer_subscription_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(current_setting('app.plan_sync', true), '') = 'on'
    or coalesce(auth.role(), '') <> 'authenticated'
    or coalesce(public.is_admin(), false)
  then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.subscription_plan := 'free';
  elsif new.subscription_plan is distinct from old.subscription_plan then
    new.subscription_plan := old.subscription_plan;
  end if;
  return new;
end;
$$;

revoke execute on function public.guard_trainer_subscription_plan() from public, anon, authenticated;

drop trigger if exists trainers_guard_subscription_plan on public.trainers;
create trigger trainers_guard_subscription_plan
  before insert or update of subscription_plan on public.trainers
  for each row execute function public.guard_trainer_subscription_plan();

create or replace function public.sync_trainer_plan(p_trainer_id uuid, p_plan_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('app.plan_sync', 'on', true);
  update public.trainers
  set subscription_plan = p_plan_id, updated_at = now()
  where id = p_trainer_id and subscription_plan is distinct from p_plan_id;
  perform set_config('app.plan_sync', '', true);
end;
$$;

revoke execute on function public.sync_trainer_plan(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Trainer's own plan change: free / cancel / resume only
-- ---------------------------------------------------------------------------
create or replace function public.set_trainer_subscription_plan(p_trainer_id uuid, p_plan_id text)
returns public.trainer_subscriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  trainer_row public.trainers%rowtype;
  plan_row public.subscription_plans%rowtype;
  sub public.trainer_subscriptions%rowtype;
  is_admin_caller boolean := coalesce(public.is_admin(), false);
begin
  select * into trainer_row from public.trainers where id = p_trainer_id;
  if not found then
    raise exception 'trainer not found';
  end if;
  if trainer_row.user_id is distinct from auth.uid() and not is_admin_caller then
    raise exception 'not allowed';
  end if;

  select * into plan_row from public.subscription_plans where id = p_plan_id;
  if not found then
    raise exception 'subscription plan not found';
  end if;

  select * into sub from public.trainer_subscriptions where trainer_id = p_trainer_id for update;

  if not is_admin_caller then
    if plan_row.monthly_price > 0 then
      -- Same paid plan that is set to end: keep it going (해지 취소).
      if sub.id is not null and sub.plan_id = p_plan_id and sub.cancel_at_period_end
        and sub.status in ('active', 'trialing') and sub.current_period_end > now()
      then
        update public.trainer_subscriptions
        set cancel_at_period_end = false, updated_at = now()
        where id = sub.id
        returning * into sub;
        return sub;
      end if;
      raise exception 'payment required';
    end if;

    -- Free while a paid period is still running: stop at the end of it.
    if sub.id is not null and sub.plan_id <> p_plan_id
      and sub.status in ('active', 'trialing') and sub.current_period_end > now()
    then
      update public.trainer_subscriptions
      set cancel_at_period_end = true, updated_at = now()
      where id = sub.id
      returning * into sub;
      return sub;
    end if;
  end if;

  insert into public.trainer_subscriptions (
    trainer_id, plan_id, status, billing_interval, current_period_start, current_period_end
  )
  values (
    p_trainer_id, p_plan_id, 'active', 'monthly', now(),
    case when plan_row.monthly_price = 0 then null else now() + interval '1 month' end
  )
  on conflict (trainer_id) do update set
    plan_id = excluded.plan_id,
    status = excluded.status,
    billing_interval = excluded.billing_interval,
    current_period_start = excluded.current_period_start,
    current_period_end = excluded.current_period_end,
    trial_ends_at = null,
    cancel_at_period_end = false,
    updated_at = now()
  returning * into sub;

  perform public.sync_trainer_plan(p_trainer_id, p_plan_id);
  return sub;
end;
$$;

revoke all on function public.set_trainer_subscription_plan(uuid, text) from public, anon;
grant execute on function public.set_trainer_subscription_plan(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Payment → plan
-- ---------------------------------------------------------------------------
create or replace function public.apply_trainer_subscription_payment(
  p_trainer_id uuid,
  p_plan_id text,
  p_billing_interval text,
  p_amount integer,
  p_status text,
  p_provider text,
  p_provider_payment_id text,
  p_paid_at timestamptz default now(),
  p_payment_method_label text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  plan_row public.subscription_plans%rowtype;
  sub public.trainer_subscriptions%rowtype;
  cfg record;
  v_base integer;
  v_annual integer := 0;
  v_credit integer;
  v_credit_used integer;
  v_expected integer;
  v_start timestamptz;
  v_end timestamptz;
  v_title text;
  v_event_id uuid;
begin
  if p_status not in ('succeeded', 'failed') then
    raise exception 'invalid payment status';
  end if;
  if p_billing_interval not in ('monthly', 'annual') then
    raise exception 'invalid billing interval';
  end if;
  if nullif(trim(coalesce(p_provider, '')), '') is null
    or nullif(trim(coalesce(p_provider_payment_id, '')), '') is null
  then
    raise exception 'payment id required';
  end if;

  select * into plan_row from public.subscription_plans where id = p_plan_id;
  if not found or plan_row.monthly_price <= 0 then
    raise exception 'subscription plan not found';
  end if;

  -- One payment at a time per trainer.
  perform 1 from public.trainers where id = p_trainer_id for update;
  if not found then
    raise exception 'trainer not found';
  end if;

  select id into v_event_id from public.trainer_billing_events
  where provider = p_provider and provider_event_id = p_provider_payment_id;
  if found then
    return jsonb_build_object('result', 'duplicate', 'billing_event_id', v_event_id);
  end if;

  v_title := plan_row.name || case when p_billing_interval = 'annual' then ' 연간 구독' else ' 월 구독' end;
  select * into sub from public.trainer_subscriptions where trainer_id = p_trainer_id for update;

  if p_status = 'failed' then
    insert into public.trainer_billing_events (
      trainer_id, subscription_id, event_type, status, title, amount, occurred_at,
      payment_method_label, provider, provider_event_id, metadata
    ) values (
      p_trainer_id, sub.id, 'subscription_payment', 'failed', v_title, coalesce(p_amount, 0), p_paid_at,
      p_payment_method_label, p_provider, p_provider_payment_id,
      jsonb_build_object('plan_id', p_plan_id, 'billing_interval', p_billing_interval)
    ) returning id into v_event_id;

    if sub.id is not null and sub.plan_id = p_plan_id and sub.status in ('active', 'trialing') then
      update public.trainer_subscriptions set status = 'past_due', updated_at = now() where id = sub.id;
    end if;
    return jsonb_build_object('result', 'failed_recorded', 'billing_event_id', v_event_id);
  end if;

  -- Same price rule as calculate_trainer_subscription_price().
  select * into cfg from public.referral_settings();
  v_base := plan_row.monthly_price * case when p_billing_interval = 'annual' then 12 else 1 end;
  if p_billing_interval = 'annual' then
    v_annual := round(v_base * 0.3)::integer;
  end if;
  select coalesce(sum(c.remaining), 0)::integer into v_credit
  from public.trainer_credits c
  where c.trainer_id = p_trainer_id and c.status = 'active'
    and c.available_at <= now() and c.expires_at > now();
  v_credit_used := least(v_credit, greatest(0, v_base - v_annual - cfg.minimum_payment));
  v_expected := v_base - v_annual - v_credit_used;

  if p_amount = v_base - v_annual and p_amount <> v_expected then
    -- Paid in full without using credits.
    v_credit_used := 0;
    v_expected := p_amount;
  end if;

  if p_amount is distinct from v_expected then
    insert into public.trainer_billing_events (
      trainer_id, subscription_id, event_type, status, title, amount, occurred_at,
      payment_method_label, provider, provider_event_id, metadata
    ) values (
      p_trainer_id, sub.id, 'subscription_payment', 'pending', v_title, coalesce(p_amount, 0), p_paid_at,
      p_payment_method_label, p_provider, p_provider_payment_id,
      jsonb_build_object('plan_id', p_plan_id, 'billing_interval', p_billing_interval,
        'review', 'amount_mismatch', 'expected_amount', v_expected)
    ) returning id into v_event_id;
    return jsonb_build_object('result', 'amount_mismatch', 'billing_event_id', v_event_id,
      'expected_amount', v_expected);
  end if;

  -- Renewal of the same plan before it ends continues from the end date;
  -- anything else starts now.
  if sub.id is not null and sub.plan_id = p_plan_id and sub.billing_interval = p_billing_interval
    and sub.current_period_end > p_paid_at and sub.status in ('active', 'trialing', 'past_due')
  then
    v_start := sub.current_period_end;
  else
    v_start := p_paid_at;
  end if;
  v_end := v_start + case when p_billing_interval = 'annual' then interval '1 year' else interval '1 month' end;

  insert into public.trainer_subscriptions (
    trainer_id, plan_id, status, billing_interval, current_period_start, current_period_end,
    trial_ends_at, cancel_at_period_end, provider
  ) values (
    p_trainer_id, p_plan_id, 'active', p_billing_interval, v_start, v_end, null, false, p_provider
  )
  on conflict (trainer_id) do update set
    plan_id = excluded.plan_id,
    status = 'active',
    billing_interval = excluded.billing_interval,
    current_period_start = excluded.current_period_start,
    current_period_end = excluded.current_period_end,
    trial_ends_at = null,
    cancel_at_period_end = false,
    provider = excluded.provider,
    updated_at = now()
  returning * into sub;

  -- The credits trigger spends metadata.credit_used and rewards the inviter.
  insert into public.trainer_billing_events (
    trainer_id, subscription_id, event_type, status, title, amount, occurred_at,
    payment_method_label, provider, provider_event_id, metadata
  ) values (
    p_trainer_id, sub.id, 'subscription_payment', 'succeeded', v_title, p_amount, p_paid_at,
    p_payment_method_label, p_provider, p_provider_payment_id,
    jsonb_build_object('plan_id', p_plan_id, 'billing_interval', p_billing_interval,
      'credit_used', v_credit_used, 'period_start', v_start, 'period_end', v_end)
  ) returning id into v_event_id;

  perform public.sync_trainer_plan(p_trainer_id, p_plan_id);

  return jsonb_build_object('result', 'applied', 'billing_event_id', v_event_id,
    'subscription_id', sub.id, 'period_end', v_end, 'credit_used', v_credit_used);
end;
$$;

revoke all on function public.apply_trainer_subscription_payment(uuid, text, text, integer, text, text, text, timestamptz, text) from public, anon, authenticated;
grant execute on function public.apply_trainer_subscription_payment(uuid, text, text, integer, text, text, text, timestamptz, text) to service_role;

-- ---------------------------------------------------------------------------
-- Nightly expiry
-- ---------------------------------------------------------------------------
-- * cancel-at-period-end or a trial that ended → Free
-- * a paid period that ended 3 days ago without a renewal → 결제 실패(past_due)
-- * past due for 7 days after the period ended → Free
create or replace function public.expire_trainer_subscriptions()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  n integer := 0;
begin
  if coalesce(auth.role(), '') = 'authenticated' and not coalesce(public.is_admin(), false) then
    raise exception 'not allowed';
  end if;

  for r in
    select s.* from public.trainer_subscriptions s
    where s.plan_id <> 'free' and s.status <> 'cancelled'
      and (
        (s.cancel_at_period_end and s.current_period_end <= now())
        or (s.status = 'trialing' and coalesce(s.trial_ends_at, s.current_period_end) <= now())
        or (s.status = 'past_due' and s.current_period_end <= now() - interval '7 days')
      )
    for update
  loop
    update public.trainer_subscriptions
    set plan_id = 'free', status = 'cancelled', cancel_at_period_end = false, updated_at = now()
    where id = r.id;
    perform public.sync_trainer_plan(r.trainer_id, 'free');
    insert into public.admin_audit_log (trainer_id, action, detail)
    values (r.trainer_id, 'auto_expire', jsonb_build_object('from_plan', r.plan_id, 'from_status', r.status,
      'period_end', r.current_period_end));
    n := n + 1;
  end loop;

  update public.trainer_subscriptions s
  set status = 'past_due', updated_at = now()
  where s.plan_id <> 'free' and s.status = 'active' and not s.cancel_at_period_end
    and s.current_period_end <= now() - interval '3 days';

  return n;
end;
$$;

revoke all on function public.expire_trainer_subscriptions() from public, anon;
grant execute on function public.expire_trainer_subscriptions() to authenticated, service_role;

create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule(
  'expire-trainer-subscriptions',
  '10 15 * * *', -- 00:10 KST
  $$select public.expire_trainer_subscriptions()$$
);

-- ---------------------------------------------------------------------------
-- Alimtalk allowance
-- ---------------------------------------------------------------------------
-- Monthly allowance: the plan's monthly_alimtalk_limit unless an admin set one
-- for this trainer. Extra Alimtalk (purchased or given) does not reset monthly;
-- it is the sum of the ledger.
create table public.trainer_quota_settings (
  trainer_id uuid primary key references public.trainers(id) on delete cascade,
  alimtalk_monthly_limit integer check (alimtalk_monthly_limit between 0 and 100000),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

create table public.trainer_alimtalk_ledger (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  amount integer not null check (amount <> 0),
  kind text not null check (kind in ('admin_grant', 'admin_deduct', 'topup', 'usage', 'refund')),
  note text,
  billing_event_id uuid references public.trainer_billing_events(id) on delete set null,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index trainer_alimtalk_ledger_trainer_idx on public.trainer_alimtalk_ledger (trainer_id, created_at desc);

alter table public.trainer_quota_settings enable row level security;
alter table public.trainer_alimtalk_ledger enable row level security;
revoke all on public.trainer_quota_settings, public.trainer_alimtalk_ledger from anon, authenticated;
grant select on public.trainer_quota_settings, public.trainer_alimtalk_ledger to authenticated;
grant all on public.trainer_quota_settings, public.trainer_alimtalk_ledger to service_role;

create policy "trainer_quota_settings_select_own" on public.trainer_quota_settings
  for select to authenticated using (
    coalesce(public.is_admin(), false)
    or exists (select 1 from public.trainers t where t.id = trainer_id and t.user_id = auth.uid())
  );
create policy "trainer_alimtalk_ledger_select_own" on public.trainer_alimtalk_ledger
  for select to authenticated using (
    coalesce(public.is_admin(), false)
    or exists (select 1 from public.trainers t where t.id = trainer_id and t.user_id = auth.uid())
  );

create or replace function public.get_trainer_alimtalk_quota(p_trainer_id uuid)
returns table (plan_limit integer, monthly_limit integer, is_custom boolean, extra_balance integer)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not coalesce(public.is_admin(), false) and not exists (
    select 1 from public.trainers t where t.id = p_trainer_id and t.user_id = auth.uid()
  ) then
    raise exception 'not allowed';
  end if;

  return query
  select
    p.monthly_alimtalk_limit,
    coalesce(q.alimtalk_monthly_limit, p.monthly_alimtalk_limit),
    q.alimtalk_monthly_limit is not null,
    coalesce((select sum(l.amount)::integer from public.trainer_alimtalk_ledger l where l.trainer_id = t.id), 0)
  from public.trainers t
  join public.subscription_plans p on p.id = coalesce(t.subscription_plan, 'free')
  left join public.trainer_quota_settings q on q.trainer_id = t.id
  where t.id = p_trainer_id;
end;
$$;

revoke all on function public.get_trainer_alimtalk_quota(uuid) from public, anon;
grant execute on function public.get_trainer_alimtalk_quota(uuid) to authenticated;

-- p_monthly_limit null = use the plan's allowance. p_extra_delta adds (or with
-- a minus sign takes away) extra Alimtalk; the balance cannot go below zero.
create or replace function public.admin_set_trainer_alimtalk(
  p_trainer_id uuid,
  p_monthly_limit integer,
  p_extra_delta integer default 0,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  before_limit integer;
  balance integer;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'not allowed';
  end if;
  perform 1 from public.trainers where id = p_trainer_id for update;
  if not found then
    raise exception 'trainer not found';
  end if;
  if p_monthly_limit is not null and (p_monthly_limit < 0 or p_monthly_limit > 100000) then
    raise exception 'invalid alimtalk limit';
  end if;
  if abs(coalesce(p_extra_delta, 0)) > 100000 then
    raise exception 'invalid alimtalk amount';
  end if;
  if length(coalesce(p_note, '')) > 300 then
    raise exception 'note too long';
  end if;

  select alimtalk_monthly_limit into before_limit from public.trainer_quota_settings where trainer_id = p_trainer_id;

  insert into public.trainer_quota_settings (trainer_id, alimtalk_monthly_limit, updated_at, updated_by)
  values (p_trainer_id, p_monthly_limit, now(), auth.uid())
  on conflict (trainer_id) do update set
    alimtalk_monthly_limit = excluded.alimtalk_monthly_limit,
    updated_at = now(),
    updated_by = auth.uid();

  if coalesce(p_extra_delta, 0) <> 0 then
    select coalesce(sum(amount), 0) into balance from public.trainer_alimtalk_ledger where trainer_id = p_trainer_id;
    if balance + p_extra_delta < 0 then
      raise exception 'not enough alimtalk';
    end if;
    insert into public.trainer_alimtalk_ledger (trainer_id, amount, kind, note, created_by)
    values (p_trainer_id, p_extra_delta,
      case when p_extra_delta > 0 then 'admin_grant' else 'admin_deduct' end,
      nullif(trim(coalesce(p_note, '')), ''), auth.uid());
  end if;

  if before_limit is distinct from p_monthly_limit or coalesce(p_extra_delta, 0) <> 0 then
    insert into public.admin_audit_log (admin_user_id, trainer_id, action, detail, note)
    values (auth.uid(), p_trainer_id, 'alimtalk',
      jsonb_build_object('monthly_from', before_limit, 'monthly_to', p_monthly_limit,
        'extra_delta', coalesce(p_extra_delta, 0)),
      nullif(trim(coalesce(p_note, '')), ''));
  end if;
end;
$$;

revoke all on function public.admin_set_trainer_alimtalk(uuid, integer, integer, text) from public, anon;
grant execute on function public.admin_set_trainer_alimtalk(uuid, integer, integer, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Credits
-- ---------------------------------------------------------------------------
-- Positive: a new 'manual' credit, usable now, expiring at p_expires_at
-- (default: the usual credit lifetime). Negative: taken from the credits that
-- expire first.
create or replace function public.admin_adjust_trainer_credit(
  p_trainer_id uuid,
  p_amount integer,
  p_expires_at timestamptz default null,
  p_note text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg record;
  lot record;
  to_take integer;
  part integer;
  total integer;
  v_expires timestamptz;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'not allowed';
  end if;
  perform 1 from public.trainers where id = p_trainer_id for update;
  if not found then
    raise exception 'trainer not found';
  end if;
  if coalesce(p_amount, 0) = 0 or abs(p_amount) > 10000000 then
    raise exception 'invalid credit amount';
  end if;
  if length(coalesce(p_note, '')) > 300 then
    raise exception 'note too long';
  end if;

  select * into cfg from public.referral_settings();

  if p_amount > 0 then
    v_expires := coalesce(p_expires_at, now() + cfg.lifetime);
    if v_expires <= now() then
      raise exception 'invalid expiry';
    end if;
    insert into public.trainer_credits (trainer_id, kind, amount, remaining, available_at, expires_at)
    values (p_trainer_id, 'manual', p_amount, p_amount, now(), v_expires);
  else
    to_take := -p_amount;
    select coalesce(sum(remaining), 0) into total from public.trainer_credits
    where trainer_id = p_trainer_id and status = 'active' and remaining > 0 and expires_at > now();
    if total < to_take then
      raise exception 'not enough credit';
    end if;
    for lot in
      select id, remaining from public.trainer_credits
      where trainer_id = p_trainer_id and status = 'active' and remaining > 0 and expires_at > now()
      order by available_at <= now() desc, expires_at, created_at
      for update
    loop
      exit when to_take <= 0;
      part := least(lot.remaining, to_take);
      update public.trainer_credits set remaining = remaining - part where id = lot.id;
      to_take := to_take - part;
    end loop;
  end if;

  insert into public.admin_audit_log (admin_user_id, trainer_id, action, detail, note)
  values (auth.uid(), p_trainer_id, 'credit',
    jsonb_build_object('amount', p_amount, 'expires_at', v_expires),
    nullif(trim(coalesce(p_note, '')), ''));

  select coalesce(sum(remaining), 0) into total from public.trainer_credits
  where trainer_id = p_trainer_id and status = 'active' and available_at <= now() and expires_at > now();
  return total;
end;
$$;

revoke all on function public.admin_adjust_trainer_credit(uuid, integer, timestamptz, text) from public, anon;
grant execute on function public.admin_adjust_trainer_credit(uuid, integer, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin subscription edit: same as before, now also written to the audit log
-- ---------------------------------------------------------------------------
create or replace function public.admin_update_trainer_subscription(
  p_trainer_id uuid,
  p_plan_id text,
  p_status text,
  p_billing_interval text,
  p_current_period_end timestamptz,
  p_cancel_at_period_end boolean,
  p_note text default null
)
returns public.trainer_subscriptions
language plpgsql
security definer
set search_path = public
as $$
declare
  before_row public.trainer_subscriptions%rowtype;
  result_row public.trainer_subscriptions%rowtype;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'not allowed';
  end if;
  if not exists (select 1 from public.trainers where id = p_trainer_id) then
    raise exception 'trainer not found';
  end if;
  if not exists (select 1 from public.subscription_plans where id = p_plan_id) then
    raise exception 'subscription plan not found';
  end if;
  if p_status not in ('trialing', 'active', 'past_due', 'cancelled', 'incomplete') then
    raise exception 'invalid status';
  end if;
  if p_billing_interval not in ('monthly', 'annual') then
    raise exception 'invalid billing interval';
  end if;
  if length(coalesce(p_note, '')) > 300 then
    raise exception 'note too long';
  end if;

  select * into before_row from public.trainer_subscriptions where trainer_id = p_trainer_id for update;

  insert into public.trainer_subscriptions (
    trainer_id, plan_id, status, billing_interval,
    current_period_start, current_period_end, cancel_at_period_end,
    trial_ends_at
  )
  values (
    p_trainer_id, p_plan_id, p_status, p_billing_interval,
    now(), p_current_period_end, coalesce(p_cancel_at_period_end, false),
    case when p_status = 'trialing' then p_current_period_end end
  )
  on conflict (trainer_id) do update set
    plan_id = excluded.plan_id,
    status = excluded.status,
    billing_interval = excluded.billing_interval,
    current_period_start = case
      when public.trainer_subscriptions.plan_id is distinct from excluded.plan_id then now()
      else public.trainer_subscriptions.current_period_start
    end,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    trial_ends_at = excluded.trial_ends_at,
    updated_at = now()
  returning * into result_row;

  perform public.sync_trainer_plan(p_trainer_id, p_plan_id);

  insert into public.admin_audit_log (admin_user_id, trainer_id, action, detail, note)
  values (auth.uid(), p_trainer_id, 'subscription',
    jsonb_build_object(
      'from', case when before_row.id is null then null else jsonb_build_object(
        'plan_id', before_row.plan_id, 'status', before_row.status,
        'billing_interval', before_row.billing_interval,
        'current_period_end', before_row.current_period_end,
        'cancel_at_period_end', before_row.cancel_at_period_end) end,
      'to', jsonb_build_object(
        'plan_id', p_plan_id, 'status', p_status, 'billing_interval', p_billing_interval,
        'current_period_end', p_current_period_end,
        'cancel_at_period_end', coalesce(p_cancel_at_period_end, false))),
    nullif(trim(coalesce(p_note, '')), ''));

  return result_row;
end;
$$;

revoke all on function public.admin_update_trainer_subscription(uuid, text, text, text, timestamptz, boolean, text) from public, anon;
grant execute on function public.admin_update_trainer_subscription(uuid, text, text, text, timestamptz, boolean, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin list: adds Alimtalk, payments needing a look, and the audit log
-- ---------------------------------------------------------------------------
drop function if exists public.admin_trainer_subscriptions();

create function public.admin_trainer_subscriptions()
returns table (
  trainer_id uuid,
  trainer_name text,
  gym text,
  email text,
  joined_at timestamptz,
  plan_id text,
  plan_name text,
  monthly_price integer,
  status text,
  billing_interval text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  trial_ends_at timestamptz,
  cancel_at_period_end boolean,
  provider text,
  credit_balance integer,
  credit_pending integer,
  alimtalk_plan_limit integer,
  alimtalk_monthly_limit integer,
  alimtalk_is_custom boolean,
  alimtalk_extra integer,
  last_payment_at timestamptz,
  last_payment_amount integer,
  last_payment_status text,
  payments_to_review integer,
  admin_log jsonb,
  updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'not allowed';
  end if;

  return query
  select
    t.id,
    t.name,
    t.gym,
    u.email::text,
    t.created_at,
    coalesce(s.plan_id, 'free'),
    coalesce(p.name, 'Free'),
    coalesce(p.monthly_price, 0),
    coalesce(s.status, 'active'),
    coalesce(s.billing_interval, 'monthly'),
    s.current_period_start,
    s.current_period_end,
    s.trial_ends_at,
    coalesce(s.cancel_at_period_end, false),
    s.provider,
    coalesce((
      select sum(c.remaining)::integer from public.trainer_credits c
      where c.trainer_id = t.id and c.status = 'active' and c.available_at <= now() and c.expires_at > now()
    ), 0),
    coalesce((
      select sum(c.remaining)::integer from public.trainer_credits c
      where c.trainer_id = t.id and c.status = 'active' and c.available_at > now() and c.expires_at > now()
    ), 0),
    tp.monthly_alimtalk_limit,
    coalesce(q.alimtalk_monthly_limit, tp.monthly_alimtalk_limit),
    q.alimtalk_monthly_limit is not null,
    coalesce((select sum(l.amount)::integer from public.trainer_alimtalk_ledger l where l.trainer_id = t.id), 0),
    lp.occurred_at,
    lp.amount,
    lp.status,
    (select count(*)::integer from public.trainer_billing_events e
     where e.trainer_id = t.id and e.status = 'pending'),
    coalesce((
      select jsonb_agg(jsonb_build_object('at', a.created_at, 'action', a.action, 'detail', a.detail, 'note', a.note)
                       order by a.created_at desc)
      from (select * from public.admin_audit_log a0 where a0.trainer_id = t.id
            order by a0.created_at desc limit 10) a
    ), '[]'::jsonb),
    coalesce(s.updated_at, t.updated_at)
  from public.trainers t
  left join auth.users u on u.id = t.user_id
  left join public.trainer_subscriptions s on s.trainer_id = t.id
  left join public.subscription_plans p on p.id = coalesce(s.plan_id, 'free')
  left join public.subscription_plans tp on tp.id = coalesce(t.subscription_plan, 'free')
  left join public.trainer_quota_settings q on q.trainer_id = t.id
  left join lateral (
    select e.occurred_at, e.amount, e.status
    from public.trainer_billing_events e
    where e.trainer_id = t.id and e.event_type = 'subscription_payment'
    order by e.occurred_at desc
    limit 1
  ) lp on true
  order by t.created_at desc;
end;
$$;

revoke all on function public.admin_trainer_subscriptions() from public, anon;
grant execute on function public.admin_trainer_subscriptions() to authenticated;

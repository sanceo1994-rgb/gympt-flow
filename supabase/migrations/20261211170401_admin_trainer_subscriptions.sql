-- Admin view and controls for trainer subscriptions (/admin → 구독 tab).
--
-- admin_trainer_subscriptions(): one row per trainer with plan, status,
--   period, credit balance and the latest payment. Trainers without a
--   subscription row show as the free plan.
-- admin_update_trainer_subscription(...): change plan, status, billing
--   interval, period end and cancel-at-period-end by hand (for support,
--   comps and fixing payment problems). Every change is appended to
--   trainer_subscriptions.metadata.admin_log with who, when, what and why.
--
-- Both refuse anyone but an admin (public.is_admin()).

create or replace function public.admin_trainer_subscriptions()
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
  last_payment_at timestamptz,
  last_payment_amount integer,
  last_payment_status text,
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
      select sum(c.remaining)::integer
      from public.trainer_credits c
      where c.trainer_id = t.id
        and c.status = 'active'
        and c.available_at <= now()
        and c.expires_at > now()
    ), 0),
    lp.occurred_at,
    lp.amount,
    lp.status,
    coalesce(s.metadata -> 'admin_log', '[]'::jsonb),
    coalesce(s.updated_at, t.updated_at)
  from public.trainers t
  left join auth.users u on u.id = t.user_id
  left join public.trainer_subscriptions s on s.trainer_id = t.id
  left join public.subscription_plans p on p.id = coalesce(s.plan_id, 'free')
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
  log_entry jsonb;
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

  select * into before_row
  from public.trainer_subscriptions
  where trainer_id = p_trainer_id
  for update;

  log_entry := jsonb_build_object(
    'at', now(),
    'by', auth.uid(),
    'note', nullif(trim(coalesce(p_note, '')), ''),
    'from', case when before_row.id is null then null else jsonb_build_object(
      'plan_id', before_row.plan_id,
      'status', before_row.status,
      'billing_interval', before_row.billing_interval,
      'current_period_end', before_row.current_period_end,
      'cancel_at_period_end', before_row.cancel_at_period_end
    ) end,
    'to', jsonb_build_object(
      'plan_id', p_plan_id,
      'status', p_status,
      'billing_interval', p_billing_interval,
      'current_period_end', p_current_period_end,
      'cancel_at_period_end', coalesce(p_cancel_at_period_end, false)
    )
  );

  insert into public.trainer_subscriptions (
    trainer_id, plan_id, status, billing_interval,
    current_period_start, current_period_end, cancel_at_period_end, metadata
  )
  values (
    p_trainer_id, p_plan_id, p_status, p_billing_interval,
    now(), p_current_period_end, coalesce(p_cancel_at_period_end, false),
    jsonb_build_object('admin_log', jsonb_build_array(log_entry))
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
    metadata = jsonb_set(
      public.trainer_subscriptions.metadata,
      '{admin_log}',
      coalesce(public.trainer_subscriptions.metadata -> 'admin_log', '[]'::jsonb) || jsonb_build_array(log_entry)
    ),
    updated_at = now()
  returning * into result_row;

  -- trainers.subscription_plan is what the app reads for plan limits.
  update public.trainers
  set subscription_plan = p_plan_id,
      updated_at = now()
  where id = p_trainer_id;

  return result_row;
end;
$$;

revoke all on function public.admin_update_trainer_subscription(uuid, text, text, text, timestamptz, boolean, text) from public, anon;
grant execute on function public.admin_update_trainer_subscription(uuid, text, text, text, timestamptz, boolean, text) to authenticated;

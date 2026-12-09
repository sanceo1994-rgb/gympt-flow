-- Referral credits and consent records.
--
-- Credits replace the earlier per-referral 1,000 KRW discount, which nothing
-- ever granted to the inviter. Rows in subscription_discounts that signup still
-- writes no longer affect the price.

-- Amounts in KRW. Keep in step with src/lib/referral.ts and the published terms.
create or replace function public.referral_settings()
returns table (
  reward integer,
  signup_gift integer,
  bonus_every integer,
  bonus integer,
  hold interval,
  lifetime interval,
  minimum_payment integer
)
language sql
immutable
set search_path = public
as $$
  select 10000, 5000, 5, 10000, interval '7 days', interval '12 months', 1000
$$;

revoke execute on function public.referral_settings() from public, anon, authenticated;

create table public.trainer_credits (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  kind text not null check (kind in ('signup_gift', 'referral_reward', 'referral_bonus', 'refund_restore', 'manual')),
  amount integer not null check (amount > 0),
  -- What is left to spend. Zero once used up or cancelled.
  remaining integer not null check (remaining between 0 and amount),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  referral_id uuid references public.trainer_referrals(id) on delete set null,
  -- The payment that caused this credit.
  billing_event_id uuid references public.trainer_billing_events(id) on delete set null,
  available_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- A referral can give each kind of credit once.
create unique index trainer_credits_referral_kind_uidx
  on public.trainer_credits (referral_id, kind) where referral_id is not null;
create index trainer_credits_trainer_idx on public.trainer_credits (trainer_id, expires_at);

alter table public.trainer_credits enable row level security;
revoke all on public.trainer_credits from anon, authenticated;
grant select on public.trainer_credits to authenticated;
grant all on public.trainer_credits to service_role;

create policy "trainer_credits_select_own" on public.trainer_credits
  for select to authenticated
  using (exists (
    select 1 from public.trainers t
    where t.id = trainer_id and t.user_id = auth.uid()
  ));

-- A trainer who had invited someone could not delete their account.
alter table public.trainer_referrals
  drop constraint trainer_referrals_referral_code_id_fkey,
  add constraint trainer_referrals_referral_code_id_fkey
    foreign key (referral_code_id) references public.trainer_referral_codes(id) on delete cascade,
  drop constraint trainer_referrals_referrer_trainer_id_fkey,
  add constraint trainer_referrals_referrer_trainer_id_fkey
    foreign key (referrer_trainer_id) references public.trainers(id) on delete cascade;

-- Same phone number on both accounts: most likely one person.
create or replace function public.is_same_person_referral(p_referrer_trainer_id uuid, p_referred_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.trainers t
    join auth.users a on a.id = t.user_id
    join auth.users b on b.id = p_referred_user_id
    where t.id = p_referrer_trainer_id
      and (
        a.id = b.id
        or (
          regexp_replace(coalesce(a.raw_user_meta_data->>'phone', ''), '[^0-9]', '', 'g') <> ''
          and regexp_replace(coalesce(a.raw_user_meta_data->>'phone', ''), '[^0-9]', '', 'g')
            = regexp_replace(coalesce(b.raw_user_meta_data->>'phone', ''), '[^0-9]', '', 'g')
        )
      )
  );
$$;

revoke execute on function public.is_same_person_referral(uuid, uuid) from public, anon, authenticated;

-- Welcome gift for a newly signed-up trainer who used an invite code.
create or replace function public.grant_signup_gift()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.referred_trainer_id is null
    or public.is_same_person_referral(new.referrer_trainer_id, new.referred_user_id)
    or not exists (
      select 1 from public.trainers t
      where t.id = new.referred_trainer_id and t.created_at > now() - interval '1 day'
    )
  then
    return new;
  end if;

  insert into public.trainer_credits (trainer_id, kind, amount, remaining, referral_id, expires_at)
  select new.referred_trainer_id, 'signup_gift', s.signup_gift, s.signup_gift, new.id, now() + s.lifetime
  from public.referral_settings() s
  on conflict do nothing;

  return new;
exception when others then
  -- Runs inside signup: a missing gift must not cost us the account.
  raise warning 'signup gift failed: %', sqlerrm;
  return new;
end;
$$;

revoke execute on function public.grant_signup_gift() from public, anon, authenticated;

create trigger trainer_referrals_signup_gift
  after insert or update of referred_trainer_id on public.trainer_referrals
  for each row execute function public.grant_signup_gift();

-- Credits follow the billing events the payment server writes:
--  * a succeeded subscription payment spends `metadata.credit_used` and, when it is
--    the trainer's first, rewards the inviter;
--  * a refund takes back the unused part of that reward. It also returns the spent
--    credits, unless `metadata.refunded_amount` says only a part was refunded.
create or replace function public.apply_billing_event_credits()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg record;
  lot record;
  referral public.trainer_referrals%rowtype;
  credit_used integer := coalesce((new.metadata->>'credit_used')::integer, 0);
  to_spend integer := credit_used;
  part integer;
  paid_invites integer;
  bonuses integer;
  usable_from timestamptz;
begin
  if new.event_type <> 'subscription_payment' then
    return new;
  end if;

  select * into cfg from public.referral_settings();

  if new.status = 'succeeded' and (tg_op = 'INSERT' or old.status in ('pending', 'failed')) then
    -- Never fail here: the money has already been taken, the record must be kept.
    for lot in
      select id, remaining from public.trainer_credits
      where trainer_id = new.trainer_id and status = 'active' and remaining > 0
        and available_at <= now() and expires_at > now()
      order by expires_at, created_at
      for update
    loop
      exit when to_spend <= 0;
      part := least(lot.remaining, to_spend);
      update public.trainer_credits set remaining = remaining - part where id = lot.id;
      to_spend := to_spend - part;
    end loop;

    if new.amount <= 0 then
      return new;
    end if;

    select * into referral from public.trainer_referrals
    where referred_trainer_id = new.trainer_id
      and status in ('signed_up', 'first_schedule_created')
    for update;

    if not found
      or public.is_same_person_referral(referral.referrer_trainer_id, referral.referred_user_id)
      or exists (
        select 1 from public.trainer_billing_events e
        where e.trainer_id = new.trainer_id and e.id <> new.id
          and e.event_type = 'subscription_payment' and e.status in ('succeeded', 'refunded') and e.amount > 0
      )
    then
      return new;
    end if;

    -- One payment at a time per inviter, so that the fifth is counted once.
    perform 1 from public.trainers where id = referral.referrer_trainer_id for update;

    update public.trainer_referrals
    set status = 'first_payment_completed', first_payment_at = new.occurred_at
    where id = referral.id;

    usable_from := new.occurred_at + cfg.hold;
    insert into public.trainer_credits
      (trainer_id, kind, amount, remaining, referral_id, billing_event_id, available_at, expires_at)
    values
      (referral.referrer_trainer_id, 'referral_reward', cfg.reward, cfg.reward, referral.id, new.id,
       usable_from, usable_from + cfg.lifetime);

    select
      count(*) filter (where kind = 'referral_reward'),
      count(*) filter (where kind = 'referral_bonus')
    into paid_invites, bonuses
    from public.trainer_credits
    where trainer_id = referral.referrer_trainer_id and status = 'active';

    if paid_invites / cfg.bonus_every > bonuses then
      insert into public.trainer_credits
        (trainer_id, kind, amount, remaining, referral_id, billing_event_id, available_at, expires_at)
      values
        (referral.referrer_trainer_id, 'referral_bonus', cfg.bonus, cfg.bonus, referral.id, new.id,
         usable_from, usable_from + cfg.lifetime);
    end if;

  elsif tg_op = 'UPDATE' and new.status = 'refunded' and old.status = 'succeeded' then
    update public.trainer_credits
    set status = 'cancelled', remaining = 0
    where billing_event_id = new.id
      and kind in ('referral_reward', 'referral_bonus')
      and status = 'active';

    update public.trainer_referrals r
    set status = 'cancelled'
    from public.trainer_credits c
    where c.billing_event_id = new.id and c.kind = 'referral_reward' and r.id = c.referral_id;

    if credit_used > 0 and coalesce((new.metadata->>'refunded_amount')::integer, new.amount) >= new.amount then
      insert into public.trainer_credits
        (trainer_id, kind, amount, remaining, billing_event_id, expires_at)
      values
        (new.trainer_id, 'refund_restore', credit_used, credit_used, new.id, now() + cfg.lifetime);
    end if;
  end if;

  return new;
end;
$$;

revoke execute on function public.apply_billing_event_credits() from public, anon, authenticated;

create trigger trainer_billing_events_credits
  after insert or update of status on public.trainer_billing_events
  for each row execute function public.apply_billing_event_credits();

-- Same result columns as before; the referral discount is now the usable credit.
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
  v_monthly integer;
  v_base integer;
  v_annual integer := 0;
  v_credit integer := 0;
  v_invites integer := 0;
begin
  if p_billing_interval not in ('monthly', 'annual') then
    raise exception 'invalid billing interval';
  end if;

  if not exists (select 1 from public.trainers t where t.id = p_trainer_id) then
    raise exception 'trainer not found';
  end if;

  if not public.is_admin() and not exists (
    select 1 from public.trainers t where t.id = p_trainer_id and t.user_id = auth.uid()
  ) then
    raise exception 'not allowed';
  end if;

  select monthly_price into v_monthly from public.subscription_plans where id = p_plan_id;
  if not found then
    raise exception 'subscription plan not found';
  end if;

  v_base := v_monthly * case when p_billing_interval = 'annual' then 12 else 1 end;
  if p_billing_interval = 'annual' then
    v_annual := round(v_base * 0.3)::integer;
  end if;

  select
    coalesce(sum(c.remaining) filter (where c.available_at <= now() and c.expires_at > now()), 0)::integer,
    (count(*) filter (where c.kind = 'referral_reward'))::integer
  into v_credit, v_invites
  from public.trainer_credits c
  where c.trainer_id = p_trainer_id and c.status = 'active';

  v_credit := least(
    v_credit,
    greatest(0, v_base - v_annual - (select s.minimum_payment from public.referral_settings() s))
  );

  return query select
    v_base, v_annual, v_credit, v_annual + v_credit, v_base - v_annual - v_credit, v_invites, 0;
end;
$$;

revoke execute on function public.calculate_trainer_subscription_price(uuid, text, text) from public, anon;
grant execute on function public.calculate_trainer_subscription_price(uuid, text, text) to authenticated;

-- Who agreed to which version, and when. Append-only: the newest row per kind counts.
create table public.user_consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('terms', 'privacy', 'marketing')),
  version date not null,
  agreed boolean not null,
  created_at timestamptz not null default now()
);

create index user_consents_user_idx on public.user_consents (user_id, kind, id desc);

alter table public.user_consents enable row level security;
revoke all on public.user_consents from anon, authenticated;
-- The time comes from the database, not from the browser.
grant select, insert (user_id, kind, version, agreed) on public.user_consents to authenticated;
grant all on public.user_consents to service_role;

create policy "user_consents_select_own" on public.user_consents
  for select to authenticated using (user_id = auth.uid());
create policy "user_consents_insert_own" on public.user_consents
  for insert to authenticated with check (user_id = auth.uid());

-- Email signup has no session until the address is confirmed, so the choices
-- travel in the signup metadata: {"consents": {"terms": {"version", "agreed"}, …}}.
create or replace function public.record_signup_consents()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if jsonb_typeof(new.raw_user_meta_data->'consents') = 'object' then
    insert into public.user_consents (user_id, kind, version, agreed)
    select new.id, c.key, (c.value->>'version')::date, (c.value->>'agreed')::boolean
    from jsonb_each(new.raw_user_meta_data->'consents') c;
  end if;
  return new;
exception when others then
  raise warning 'signup consents failed: %', sqlerrm;
  return new;
end;
$$;

revoke execute on function public.record_signup_consents() from public, anon, authenticated;

create trigger on_auth_user_created_consents
  after insert on auth.users
  for each row execute function public.record_signup_consents();

select pg_notify('pgrst', 'reload schema');

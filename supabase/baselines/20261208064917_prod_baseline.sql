-- gympt(개발) DB의 public 구조를 그대로 옮긴 기준본. 데이터와 계정은 없다.

-- 2026-12-08, 마이그레이션 20261208064917 까지 반영된 상태.

-- 빈 DB에 한 번만 적용한다. supabase/migrations 에 넣지 않는다.

begin;

set local check_function_bodies = off;

set local search_path = public, extensions;

create extension if not exists btree_gist with schema extensions;

create type public.app_role as enum ('trainer', 'student');

create type public.assignment_status as enum ('draft', 'confirmed');

create type public.selection_status as enum ('selected', 'unavailable', 'confirmed');

create type public.student_response_status as enum ('not_responded', 'responded', 'unavailable');

create table public."announcements" (
  "id" uuid default gen_random_uuid() not null,
  "trainer_id" uuid not null,
  "content" text not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."app_ads" (
  "id" uuid default gen_random_uuid() not null,
  "audience" text default 'all'::text not null,
  "placement" text default 'mobile_menu'::text not null,
  "label" text default 'AD'::text not null,
  "title" text not null,
  "description" text default ''::text not null,
  "cta_label" text default '자세히 보기'::text not null,
  "cta_href" text default '/'::text not null,
  "tone" text default 'light'::text not null,
  "action" text default 'link'::text not null,
  "priority" integer default 100 not null,
  "is_active" boolean default true not null,
  "starts_at" timestamp with time zone,
  "ends_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "image_url" text,
  "advertiser_name" text,
  "advertiser_contact" text,
  "revenue_amount" integer,
  "paid_at" timestamp with time zone
);

create table public."booking_responses" (
  "id" uuid default gen_random_uuid() not null,
  "schedule_id" uuid not null,
  "student_id" uuid,
  "student_name" text not null,
  "student_phone" text not null,
  "status" student_response_status default 'responded'::student_response_status not null,
  "unavailable_note" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."gym_requests" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid,
  "requester_name" text,
  "requester_phone" text,
  "requester_email" text,
  "gym_name" text not null,
  "naver_map_url" text,
  "status" text default 'pending'::text not null,
  "admin_note" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."gyms" (
  "id" uuid default gen_random_uuid() not null,
  "sido" text,
  "district" text,
  "dong" text,
  "name" text not null,
  "address" text not null,
  "phone" text,
  "walking_distance" numeric,
  "latitude" double precision,
  "longitude" double precision,
  "search_text" text default ''::text not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "popularity_rank" integer,
  "naver_map_url" text
);

create table public."phone_otps" (
  "id" uuid default gen_random_uuid() not null,
  "phone" text not null,
  "code_hash" text not null,
  "attempts" integer default 0 not null,
  "consumed_at" timestamp with time zone,
  "expires_at" timestamp with time zone not null,
  "created_at" timestamp with time zone default now() not null
);

create table public."points" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "amount" integer not null,
  "reason" text not null,
  "week_start" date not null,
  "created_at" timestamp with time zone default now() not null
);

create table public."profiles" (
  "id" uuid not null,
  "display_name" text,
  "avatar_url" text,
  "email" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."pt_sessions" (
  "id" uuid default gen_random_uuid() not null,
  "trainer_id" uuid not null,
  "roster_id" uuid not null,
  "student_user_id" uuid,
  "scheduled_at" timestamp with time zone not null,
  "status" text default 'scheduled'::text not null,
  "note" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "duration_minutes" smallint default 50 not null
);

create table public."response_slot_preferences" (
  "id" uuid default gen_random_uuid() not null,
  "response_id" uuid not null,
  "slot_id" uuid not null,
  "preference_rank" smallint not null,
  "created_at" timestamp with time zone default now() not null
);

create table public."schedule_activity_log" (
  "id" uuid default gen_random_uuid() not null,
  "schedule_id" uuid not null,
  "trainer_id" uuid not null,
  "kind" text not null,
  "who" text,
  "day" text,
  "hour" integer,
  "count" integer,
  "created_at" timestamp with time zone default now() not null,
  "from_day" text,
  "from_hour" integer,
  "minute" smallint default 0 not null,
  "from_minute" smallint default 0 not null
);

create table public."schedule_assignments" (
  "id" uuid default gen_random_uuid() not null,
  "schedule_id" uuid not null,
  "student_id" uuid,
  "response_id" uuid,
  "slot_id" uuid not null,
  "status" assignment_status default 'draft'::assignment_status not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."schedule_request_recipients" (
  "id" uuid default gen_random_uuid() not null,
  "schedule_id" uuid not null,
  "roster_id" uuid,
  "student_user_id" uuid,
  "student_name" text not null,
  "created_at" timestamp with time zone default now() not null
);

create table public."student_rosters" (
  "id" uuid default gen_random_uuid() not null,
  "trainer_id" uuid not null,
  "student_user_id" uuid,
  "student_name" text not null,
  "student_email" text,
  "student_phone" text,
  "remaining_sessions" smallint default 0 not null,
  "total_sessions" smallint default 0 not null,
  "status" text default 'pending'::text not null,
  "memo" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."student_selections" (
  "id" uuid default gen_random_uuid() not null,
  "slot_id" uuid,
  "schedule_id" uuid not null,
  "student_user_id" uuid not null,
  "student_name" text not null,
  "status" selection_status default 'selected'::selection_status not null,
  "created_at" timestamp with time zone default now() not null,
  "assigned_method" text default 'auto'::text not null,
  "available_minutes" smallint[] default '{0,10,20,30,40,50}'::smallint[] not null
);

create table public."students" (
  "id" uuid default gen_random_uuid() not null,
  "trainer_id" uuid not null,
  "name" text not null,
  "phone" text,
  "memo" text,
  "last_pt_label" text,
  "remaining_sessions" integer default 0 not null,
  "total_sessions" integer default 0 not null,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."subscription_discounts" (
  "id" uuid default gen_random_uuid() not null,
  "trainer_id" uuid not null,
  "discount_type" text not null,
  "amount" integer default 1000 not null,
  "status" text default 'active'::text not null,
  "source_referral_id" uuid,
  "starts_at" timestamp with time zone default now() not null,
  "ends_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."subscription_plans" (
  "id" text not null,
  "name" text not null,
  "monthly_price" integer default 0 not null,
  "active_student_limit" integer not null,
  "monthly_alimtalk_limit" integer not null,
  "extra_alimtalk_100_price" integer,
  "extra_alimtalk_purchase_enabled" boolean default true not null,
  "display_order" integer default 0 not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."time_slots" (
  "id" uuid default gen_random_uuid() not null,
  "schedule_id" uuid not null,
  "day_of_week" smallint not null,
  "hour" smallint not null,
  "capacity" smallint default 1 not null,
  "is_available" boolean default true not null,
  "is_closed" boolean default false not null,
  "note" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."trainer_billing_events" (
  "id" uuid default gen_random_uuid() not null,
  "trainer_id" uuid not null,
  "subscription_id" uuid,
  "event_type" text not null,
  "status" text default 'succeeded'::text not null,
  "title" text not null,
  "amount" integer default 0 not null,
  "currency" text default 'KRW'::text not null,
  "occurred_at" timestamp with time zone default now() not null,
  "payment_method_label" text,
  "provider" text,
  "provider_event_id" text,
  "metadata" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now() not null
);

create table public."trainer_default_closed_slots" (
  "id" uuid default gen_random_uuid() not null,
  "trainer_profile_id" uuid not null,
  "day_of_week" smallint not null,
  "hour" smallint not null,
  "created_at" timestamp with time zone default now() not null
);

create table public."trainer_profiles" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "display_name" text not null,
  "gym_name" text,
  "branch_name" text,
  "intro" text,
  "instagram_url" text,
  "avatar_url" text,
  "phone" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "booking_start_hour" smallint default 6 not null,
  "booking_end_hour" smallint default 22 not null
);

create table public."trainer_referral_codes" (
  "id" uuid default gen_random_uuid() not null,
  "trainer_id" uuid not null,
  "code" text not null,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."trainer_referrals" (
  "id" uuid default gen_random_uuid() not null,
  "referral_code_id" uuid not null,
  "referrer_trainer_id" uuid not null,
  "referred_user_id" uuid not null,
  "referred_trainer_id" uuid,
  "status" text default 'pending_signup'::text not null,
  "reward_weeks_referrer" integer default 1 not null,
  "reward_weeks_referred" integer default 1 not null,
  "first_schedule_at" timestamp with time zone,
  "first_payment_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."trainer_subscriptions" (
  "id" uuid default gen_random_uuid() not null,
  "trainer_id" uuid not null,
  "plan_id" text not null,
  "status" text default 'active'::text not null,
  "billing_interval" text default 'monthly'::text not null,
  "current_period_start" timestamp with time zone default now() not null,
  "current_period_end" timestamp with time zone,
  "trial_ends_at" timestamp with time zone,
  "cancel_at_period_end" boolean default false not null,
  "provider" text,
  "provider_customer_id" text,
  "provider_subscription_id" text,
  "metadata" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table public."trainers" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "name" text not null,
  "gym" text,
  "intro" text,
  "instagram_url" text,
  "avatar_url" text,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "theme_from" text default '#FF4E97'::text not null,
  "theme_to" text default '#FF6FB1'::text not null,
  "gallery_urls" text[] default '{}'::text[] not null,
  "subscription_plan" text default 'free'::text not null,
  "onboarding_seen" text[] default '{}'::text[] not null,
  "gym_id" uuid,
  "featured_rank" integer
);

create table public."user_roles" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "role" app_role not null,
  "created_at" timestamp with time zone default now() not null
);

create table public."weekly_schedules" (
  "id" uuid default gen_random_uuid() not null,
  "trainer_id" uuid not null,
  "week_start" date not null,
  "title" text,
  "booking_token" text default encode(gen_random_bytes(16), 'hex'::text) not null,
  "is_published" boolean default false not null,
  "booking_opens_at" timestamp with time zone,
  "booking_closes_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null,
  "request_sent_at" timestamp with time zone,
  "confirmed_at" timestamp with time zone
);

CREATE OR REPLACE FUNCTION public.assign_unregistered_roster(p_schedule_id uuid, p_roster_id uuid, p_slot_id uuid, p_start_minute integer DEFAULT 0, p_duration_minutes integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_trainer_id uuid;
  v_week_start date;
  v_starts_at timestamptz;
  v_minutes integer;
begin
  select t.id, s.week_start
    into v_trainer_id, v_week_start
  from public.weekly_schedules s
  join public.trainer_profiles tp on tp.id = s.trainer_id
  join public.trainers t on t.user_id = tp.user_id
  where s.id = p_schedule_id
    and tp.user_id = auth.uid();

  if v_trainer_id is null then
    raise exception 'not_authorized_or_not_found';
  end if;

  if p_start_minute is null or p_start_minute not in (0, 10, 20, 30, 40, 50) then
    raise exception 'invalid_start_minute';
  end if;

  select coalesce(
      p_duration_minutes,
      case when public.is_ot_member(r.remaining_sessions, r.total_sessions, r.memo) then 20 else 50 end
    )
    into v_minutes
  from public.student_rosters r
  where r.id = p_roster_id and r.trainer_id = v_trainer_id;

  if v_minutes is null then
    raise exception 'roster_not_found';
  end if;

  select public.slot_starts_at(v_week_start, ts.day_of_week, ts.hour, p_start_minute)
    into v_starts_at
  from public.time_slots ts
  where ts.id = p_slot_id and ts.schedule_id = p_schedule_id;

  if v_starts_at is null then
    raise exception 'slot_not_found';
  end if;

  delete from public.pt_sessions ps
  where ps.trainer_id = v_trainer_id
    and ps.roster_id = p_roster_id
    and ps.status = 'scheduled'
    and ps.scheduled_at >= public.slot_starts_at(v_week_start, 0, 0)
    and ps.scheduled_at < public.slot_starts_at(v_week_start, 7, 0)
    and ps.scheduled_at <> v_starts_at;

  perform public.evict_overlapping_sessions(
    v_trainer_id, p_schedule_id, v_week_start, v_starts_at, v_minutes, array[p_roster_id]
  );

  insert into public.pt_sessions (
    trainer_id, roster_id, student_user_id, scheduled_at, duration_minutes, status
  )
  values (v_trainer_id, p_roster_id, null, v_starts_at, v_minutes, 'scheduled')
  on conflict (roster_id, scheduled_at) do update set
    duration_minutes = excluded.duration_minutes,
    status = 'scheduled';
end;
$function$;

CREATE OR REPLACE FUNCTION public.calculate_trainer_subscription_price(p_trainer_id uuid, p_plan_id text, p_billing_interval text DEFAULT 'monthly'::text)
 RETURNS TABLE(original_amount integer, annual_discount_amount integer, referral_discount_amount integer, discount_amount integer, final_amount integer, active_referral_count integer, referred_signup_discount_amount integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.cancel_confirmed_assignment(p_schedule_id uuid, p_student_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_trainer_id uuid;
  v_week_start date;
  v_slot_start timestamptz;
begin
  select t.id, s.week_start
    into v_trainer_id, v_week_start
  from public.weekly_schedules s
  join public.trainer_profiles tp on tp.id = s.trainer_id
  join public.trainers t on t.user_id = tp.user_id
  where s.id = p_schedule_id
    and tp.user_id = auth.uid();

  if v_trainer_id is null then
    raise exception 'not_authorized_or_not_found';
  end if;

  select public.slot_starts_at(v_week_start, ts.day_of_week, ts.hour)
    into v_slot_start
  from public.student_selections sel
  join public.time_slots ts on ts.id = sel.slot_id
  where sel.schedule_id = p_schedule_id
    and sel.student_user_id = p_student_user_id
    and sel.status = 'confirmed';

  if v_slot_start is null then
    raise exception 'no_confirmed_assignment';
  end if;

  update public.student_selections
  set status = 'selected'
  where schedule_id = p_schedule_id
    and student_user_id = p_student_user_id
    and status = 'confirmed';

  -- The session may start at any minute within the slot's hour.
  delete from public.pt_sessions ps
  using public.student_rosters r
  where r.trainer_id = v_trainer_id
    and r.student_user_id = p_student_user_id
    and ps.trainer_id = v_trainer_id
    and ps.roster_id = r.id
    and ps.scheduled_at >= v_slot_start
    and ps.scheduled_at < v_slot_start + interval '1 hour'
    and ps.status = 'scheduled';
end;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_unregistered_roster_assignment(p_schedule_id uuid, p_roster_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_trainer_id uuid;
  v_week_start date;
begin
  select t.id, s.week_start
    into v_trainer_id, v_week_start
  from public.weekly_schedules s
  join public.trainer_profiles tp on tp.id = s.trainer_id
  join public.trainers t on t.user_id = tp.user_id
  where s.id = p_schedule_id
    and tp.user_id = auth.uid();

  if v_trainer_id is null then
    raise exception 'not_authorized_or_not_found';
  end if;

  delete from public.pt_sessions ps
  where ps.trainer_id = v_trainer_id
    and ps.roster_id = p_roster_id
    and ps.status = 'scheduled'
    and ps.scheduled_at >= public.slot_starts_at(v_week_start, 0, 0)
    and ps.scheduled_at < public.slot_starts_at(v_week_start, 7, 0);
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_trainer_referral_code(p_code text, p_referred_user_id uuid DEFAULT auth.uid())
 RETURNS trainer_referrals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.confirm_weekly_schedule(p_schedule_id uuid, p_assignments jsonb, p_mark_week_confirmed boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_trainer_id uuid;
  v_week_start date;
  v_rows jsonb;
  v_rosters uuid[];
  v_row record;
begin
  select t.id, s.week_start
    into v_trainer_id, v_week_start
  from public.weekly_schedules s
  join public.trainer_profiles tp on tp.id = s.trainer_id
  join public.trainers t on t.user_id = tp.user_id
  where s.id = p_schedule_id
    and tp.user_id = auth.uid();

  if v_trainer_id is null then
    raise exception 'not_authorized_or_not_found';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assignments) as rec
    where coalesce((rec->>'start_minute')::integer, 0) not in (0, 10, 20, 30, 40, 50)
  ) then
    raise exception 'invalid_start_minute';
  end if;

  select
    coalesce(jsonb_agg(jsonb_build_object(
      'slot_id', ts.id,
      'student_user_id', rec->>'student_user_id',
      'student_name', rec->>'student_name',
      'method', coalesce(rec->>'method', 'auto'),
      'roster_id', r.id,
      'starts_at', public.slot_starts_at(
        v_week_start, ts.day_of_week, ts.hour, coalesce((rec->>'start_minute')::integer, 0)
      ),
      'minutes', coalesce(
        (rec->>'duration_minutes')::integer,
        case when public.is_ot_member(r.remaining_sessions, r.total_sessions, r.memo) then 20 else 50 end
      )
    )), '[]'::jsonb),
    coalesce(array_agg(r.id), '{}')
    into v_rows, v_rosters
  from jsonb_array_elements(p_assignments) as rec
  join public.time_slots ts
    on ts.id = (rec->>'slot_id')::uuid
    and ts.schedule_id = p_schedule_id
  join lateral (
    select sr.id, sr.remaining_sessions, sr.total_sessions, sr.memo
    from public.student_rosters sr
    where sr.trainer_id = v_trainer_id
      and sr.student_user_id = (rec->>'student_user_id')::uuid
    order by (sr.remaining_sessions > 0) desc, sr.created_at
    limit 1
  ) r on true;

  if jsonb_array_length(v_rows) <> jsonb_array_length(p_assignments) then
    raise exception 'slot_or_roster_not_found';
  end if;

  -- A moved student's previous time this week: both the confirmed selection
  -- and the session, so the trainer and student views never disagree.
  delete from public.student_selections sel
  using jsonb_to_recordset(v_rows) as i(slot_id uuid, student_user_id uuid)
  where sel.schedule_id = p_schedule_id
    and sel.student_user_id = i.student_user_id
    and sel.status = 'confirmed'
    and sel.slot_id is distinct from i.slot_id;

  delete from public.pt_sessions ps
  using jsonb_to_recordset(v_rows) as i(roster_id uuid, starts_at timestamptz)
  where ps.trainer_id = v_trainer_id
    and ps.roster_id = i.roster_id
    and ps.status = 'scheduled'
    and ps.scheduled_at >= public.slot_starts_at(v_week_start, 0, 0)
    and ps.scheduled_at < public.slot_starts_at(v_week_start, 7, 0)
    and ps.scheduled_at <> i.starts_at;

  for v_row in
    select * from jsonb_to_recordset(v_rows) as i(starts_at timestamptz, minutes integer)
  loop
    perform public.evict_overlapping_sessions(
      v_trainer_id, p_schedule_id, v_week_start, v_row.starts_at, v_row.minutes, v_rosters
    );
  end loop;

  with incoming as (
    select *
    from jsonb_to_recordset(v_rows)
      as i(slot_id uuid, student_user_id uuid, student_name text, method text)
  ),
  updated as (
    update public.student_selections sel
    set status = 'confirmed', assigned_method = i.method
    from incoming i
    where sel.schedule_id = p_schedule_id
      and sel.slot_id = i.slot_id
      and sel.student_user_id = i.student_user_id
    returning sel.slot_id, sel.student_user_id
  )
  insert into public.student_selections (
    schedule_id, slot_id, student_user_id, student_name, status, assigned_method
  )
  select p_schedule_id, i.slot_id, i.student_user_id, i.student_name, 'confirmed', i.method
  from incoming i
  where not exists (
    select 1 from updated u
    where u.slot_id = i.slot_id and u.student_user_id = i.student_user_id
  );

  insert into public.pt_sessions (
    trainer_id, roster_id, student_user_id, scheduled_at, duration_minutes, status
  )
  select v_trainer_id, i.roster_id, i.student_user_id, i.starts_at, i.minutes, 'scheduled'
  from jsonb_to_recordset(v_rows)
    as i(roster_id uuid, student_user_id uuid, starts_at timestamptz, minutes integer)
  on conflict (roster_id, scheduled_at) do update set
    student_user_id = excluded.student_user_id,
    duration_minutes = excluded.duration_minutes,
    status = 'scheduled';

  if p_mark_week_confirmed then
    update public.weekly_schedules set confirmed_at = now() where id = p_schedule_id;
  end if;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_trainer_referral_code_unchecked(p_trainer_id uuid)
 RETURNS trainer_referral_codes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.current_trainer_active_student_limit(_trainer_id uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p.active_student_limit
  from public.trainers t
  join public.subscription_plans p on p.id = coalesce(t.subscription_plan, 'free')
  where t.id = _trainer_id
$function$;

CREATE OR REPLACE FUNCTION public.current_user_owns_schedule(_schedule_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.weekly_schedules ws
    join public.trainer_profiles tp on tp.id = ws.trainer_id
    where ws.id = _schedule_id
      and tp.user_id = auth.uid()
  );
$function$;

CREATE OR REPLACE FUNCTION public.current_user_owns_trainer(_trainer_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.trainer_profiles tp
    where tp.id = _trainer_id
      and tp.user_id = auth.uid()
  );
$function$;

CREATE OR REPLACE FUNCTION public.email_exists(check_email text)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from auth.users where lower(email) = lower(check_email)
  );
$function$;

CREATE OR REPLACE FUNCTION public.enforce_trainer_active_student_limit()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_limit integer;
  v_count integer;
begin
  if coalesce(new.remaining_sessions, 0) <= 0 then
    return new;
  end if;

  select p.active_student_limit
    into v_limit
  from public.trainers t
  join public.subscription_plans p on p.id = coalesce(t.subscription_plan, 'free')
  where t.id = new.trainer_id;

  if v_limit is null then
    v_limit := 3;
  end if;

  select count(*)
    into v_count
  from public.student_rosters r
  where r.trainer_id = new.trainer_id
    and r.id is distinct from new.id
    and coalesce(r.remaining_sessions, 0) > 0;

  if v_count + 1 > v_limit then
    raise exception 'active student limit exceeded for subscription plan'
      using errcode = 'P0001', detail = v_limit::text;
  end if;

  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.ensure_trainer_referral_code(p_trainer_id uuid)
 RETURNS trainer_referral_codes
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.evict_overlapping_sessions(p_trainer_id uuid, p_schedule_id uuid, p_week_start date, p_start timestamp with time zone, p_minutes integer, p_keep_rosters uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  with evicted as (
    delete from public.pt_sessions ps
    where ps.trainer_id = p_trainer_id
      and ps.status = 'scheduled'
      and ps.roster_id <> all (p_keep_rosters)
      and ps.scheduled_at >= public.slot_starts_at(p_week_start, 0, 0)
      and ps.scheduled_at < public.slot_starts_at(p_week_start, 7, 0)
      and public.pt_session_range(ps.scheduled_at, ps.duration_minutes)
        && public.pt_session_range(p_start, p_minutes)
    returning ps.student_user_id
  )
  delete from public.student_selections sel
  using evicted e
  where sel.schedule_id = p_schedule_id
    and sel.status = 'confirmed'
    and sel.student_user_id = e.student_user_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.generate_trainer_referral_code()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.get_booking_context(p_schedule_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with me as (
    select
      r.trainer_id,
      s.week_start,
      public.is_ot_member(r.remaining_sessions, r.total_sessions, r.memo) as is_ot
    from public.schedule_request_recipients rec
    join public.weekly_schedules s on s.id = rec.schedule_id
    join public.student_rosters r on r.id = rec.roster_id
    where rec.schedule_id = p_schedule_id
      and r.student_user_id = auth.uid()
    limit 1
  )
  select jsonb_build_object(
    'is_ot', me.is_ot,
    'busy', case when me.is_ot then coalesce((
      select jsonb_agg(jsonb_build_object(
        'day', (t.local_start::date - me.week_start),
        'start', extract(hour from t.local_start)::integer * 60
          + extract(minute from t.local_start)::integer,
        'minutes', t.duration_minutes
      ) order by t.local_start)
      from (
        select ps.scheduled_at at time zone 'Asia/Seoul' as local_start, ps.duration_minutes
        from public.pt_sessions ps
        where ps.trainer_id = me.trainer_id
          and ps.status <> 'cancelled'
          and ps.student_user_id is distinct from auth.uid()
          and ps.scheduled_at >= public.slot_starts_at(me.week_start, 0, 0)
          and ps.scheduled_at < public.slot_starts_at(me.week_start, 7, 0)
      ) t
    ), '[]'::jsonb) else '[]'::jsonb end
  )
  from me;
$function$;

CREATE OR REPLACE FUNCTION public.get_public_booking_schedule(_booking_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'schedule', to_jsonb(ws),
    'trainer', to_jsonb(tp),
    'slots', coalesce(
      (
        select jsonb_agg(to_jsonb(ts) order by ts.day_of_week, ts.hour)
        from public.time_slots ts
        where ts.schedule_id = ws.id
          and ts.is_available = true
          and ts.is_closed = false
      ),
      '[]'::jsonb
    )
  )
  from public.weekly_schedules ws
  join public.trainer_profiles tp on tp.id = ws.trainer_id
  where ws.booking_token = _booking_token
    and ws.is_published = true
    and (ws.booking_opens_at is null or ws.booking_opens_at <= now())
    and (ws.booking_closes_at is null or ws.booking_closes_at >= now())
  limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.get_schedule_demand(p_schedule_id uuid)
 RETURNS TABLE(slot_id uuid, picks integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select sel.slot_id, count(*)::integer as picks
  from public.student_selections sel
  join public.weekly_schedules s on s.id = sel.schedule_id
  join public.trainer_profiles tp on tp.id = s.trainer_id
  join public.trainers t on t.user_id = tp.user_id
  where sel.schedule_id = p_schedule_id
    and sel.slot_id is not null
    and sel.status <> 'unavailable'
    and (
      t.user_id = auth.uid()
      or exists (
        select 1 from public.student_rosters r
        where r.trainer_id = t.id
          and lower(r.student_email) = lower(coalesce(auth.email(), ''))
      )
    )
  group by sel.slot_id;
$function$;

CREATE OR REPLACE FUNCTION public.get_week_points(_user_id uuid, _week_start date)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce(sum(amount), 0)::int from public.points where user_id = _user_id and week_start = _week_start;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and u.email in ('san.ceo1994@gmail.com')
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_ot_member(p_remaining integer, p_total integer, p_memo text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select coalesce(p_memo, '') like '%[OT]%'
    or (coalesce(p_remaining, 0) <= 0 and coalesce(p_total, 0) <= 0);
$function$;

CREATE OR REPLACE FUNCTION public.link_existing_student_on_roster_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  matched_user_id uuid;
  matched_email text;
  normalized_phone text := regexp_replace(coalesce(new.student_phone, ''), '[^0-9]', '', 'g');
begin
  if new.student_user_id is not null or normalized_phone = '' then
    return new;
  end if;

  select u.id, u.email
  into matched_user_id, matched_email
  from auth.users u
  where regexp_replace(
          coalesce(u.raw_user_meta_data ->> 'phone', ''),
          '[^0-9]',
          '',
          'g'
        ) = normalized_phone
  order by u.created_at asc
  limit 1;

  if matched_user_id is not null then
    new.student_user_id := matched_user_id;
    new.student_email := coalesce(new.student_email, matched_email);
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.link_student_roster_on_signup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  metadata_phone text := regexp_replace(
    coalesce(new.raw_user_meta_data ->> 'phone', ''),
    '[^0-9]',
    '',
    'g'
  );
begin
  update public.student_rosters
  set student_user_id = new.id,
      student_email = coalesce(student_email, new.email),
      updated_at = now()
  where student_user_id is distinct from new.id
    and (
      (new.email is not null and student_email is not null and lower(student_email) = lower(new.email))
      or (
        metadata_phone <> ''
        and regexp_replace(coalesce(student_phone, ''), '[^0-9]', '', 'g') = metadata_phone
      )
    );
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.mark_onboarding_seen(p_user_id uuid, p_key text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if p_user_id is distinct from auth.uid() then
    raise exception 'not_authorized';
  end if;

  update public.trainers
  set onboarding_seen = array_append(onboarding_seen, p_key)
  where user_id = p_user_id
    and not (p_key = any(onboarding_seen));
end;
$function$;

CREATE OR REPLACE FUNCTION public.mark_schedule_requested(p_schedule_id uuid, p_roster_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_trainer_id uuid;
begin
  select t.id
    into v_trainer_id
  from public.weekly_schedules s
  join public.trainer_profiles tp on tp.id = s.trainer_id
  join public.trainers t on t.user_id = tp.user_id
  where s.id = p_schedule_id
    and tp.user_id = auth.uid();

  if v_trainer_id is null then
    raise exception 'not_authorized';
  end if;

  update public.weekly_schedules s
  set request_sent_at = coalesce(s.request_sent_at, now())
  where s.id = p_schedule_id;

  insert into public.schedule_request_recipients (
    schedule_id,
    roster_id,
    student_user_id,
    student_name
  )
  select
    p_schedule_id,
    r.id,
    r.student_user_id,
    r.student_name
  from public.student_rosters r
  where r.trainer_id = v_trainer_id
    and case
      when public.is_ot_member(r.remaining_sessions, r.total_sessions, r.memo)
        then r.id = any(p_roster_ids)
      else r.remaining_sessions > 0 and (p_roster_ids is null or r.id = any(p_roster_ids))
    end
  on conflict do nothing;
end;
$function$;

CREATE OR REPLACE FUNCTION public.mask_referrer_name(p_name text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case
    when coalesce(trim(p_name), '') = '' then '트레이너'
    when length(trim(p_name)) <= 1 then trim(p_name) || '*'
    when length(trim(p_name)) = 2 then substr(trim(p_name), 1, 1) || '*'
    else substr(trim(p_name), 1, 1) || repeat('*', greatest(length(trim(p_name)) - 2, 1)) || substr(trim(p_name), length(trim(p_name)), 1)
  end
$function$;

CREATE OR REPLACE FUNCTION public.phone_account_info(check_phone text)
 RETURNS TABLE(email text, provider text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select
    u.email,
    coalesce(u.raw_app_meta_data->>'provider', 'email') as provider
  from auth.users u
  where regexp_replace(coalesce(u.raw_user_meta_data->>'phone', ''), '[^0-9]', '', 'g')
    = regexp_replace(coalesce(check_phone, ''), '[^0-9]', '', 'g')
  order by u.created_at asc
  limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.phone_exists(check_phone text)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from auth.users u
    where regexp_replace(coalesce(u.raw_user_meta_data->>'phone', ''), '[^0-9]', '', 'g')
      = regexp_replace(coalesce(check_phone, ''), '[^0-9]', '', 'g')
  );
$function$;

CREATE OR REPLACE FUNCTION public.pt_session_range(p_start timestamp with time zone, p_minutes integer)
 RETURNS tstzrange
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select tstzrange(p_start, p_start + make_interval(mins => p_minutes), '[)');
$function$;

CREATE OR REPLACE FUNCTION public.record_trainer_referral_unchecked(p_code text, p_referred_user_id uuid)
 RETURNS trainer_referrals
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    return null;
  end if;

  select * into referred_trainer
  from public.trainers
  where user_id = p_referred_user_id;

  if found and referred_trainer.id = code_row.trainer_id then
    return null;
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
$function$;

CREATE OR REPLACE FUNCTION public.schedule_is_public(_schedule_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1
    from public.weekly_schedules ws
    where ws.id = _schedule_id
      and ws.is_published = true
      and (ws.booking_opens_at is null or ws.booking_opens_at <= now())
      and (ws.booking_closes_at is null or ws.booking_closes_at >= now())
  );
$function$;

CREATE OR REPLACE FUNCTION public.set_trainer_subscription_plan(p_trainer_id uuid, p_plan_id text)
 RETURNS trainer_subscriptions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

CREATE OR REPLACE FUNCTION public.slot_starts_at(p_week_start date, p_day_of_week integer, p_hour integer, p_minute integer DEFAULT 0)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select (
    p_week_start::timestamp
    + make_interval(days => p_day_of_week, hours => p_hour, mins => p_minute)
  ) at time zone 'Asia/Seoul';
$function$;

CREATE OR REPLACE FUNCTION public.submit_booking_response(_booking_token text, _student_name text, _student_phone text, _slot_ids uuid[], _unavailable boolean DEFAULT false, _unavailable_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_schedule_id uuid;
  v_trainer_id uuid;
  v_student_id uuid;
  v_response_id uuid;
  v_slot_count integer;
  v_slot_id uuid;
  v_selection_order integer := 1;
begin
  select id, trainer_id
    into v_schedule_id, v_trainer_id
  from public.weekly_schedules
  where booking_token = _booking_token
    and is_published = true
    and (booking_opens_at is null or booking_opens_at <= now())
    and (booking_closes_at is null or booking_closes_at >= now())
  limit 1;

  if v_schedule_id is null then
    raise exception 'Booking link is invalid or closed';
  end if;

  if length(trim(coalesce(_student_name, ''))) = 0 then
    raise exception 'Student name is required';
  end if;

  if length(trim(coalesce(_student_phone, ''))) = 0 then
    raise exception 'Student phone is required';
  end if;

  v_slot_count := coalesce(array_length(_slot_ids, 1), 0);

  -- 선택 개수의 상한은 없으며 최소 한 개만 요구
  if _unavailable = false and v_slot_count < 1 then
    raise exception 'Select at least one available slot';
  end if;

  if _unavailable = true and v_slot_count > 0 then
    raise exception 'Unavailable response cannot include slot selections';
  end if;

  -- 중복 시간 방지
  if v_slot_count > 0
     and (
       select count(*)
       from unnest(_slot_ids) as selected_slot_id
     ) <> (
       select count(distinct selected_slot_id)
       from unnest(_slot_ids) as selected_slot_id
     )
  then
    raise exception 'Duplicate time slots are not allowed';
  end if;

  -- 해당 주에 속한 실제 운영 가능 시간인지 검증
  if v_slot_count > 0 and exists (
    select 1
    from unnest(_slot_ids) as selected_slot_id
    left join public.time_slots ts
      on ts.id = selected_slot_id
     and ts.schedule_id = v_schedule_id
     and ts.is_available = true
     and ts.is_closed = false
    where ts.id is null
  ) then
    raise exception 'One or more selected slots are invalid';
  end if;

  insert into public.students (
    trainer_id,
    name,
    phone
  )
  values (
    v_trainer_id,
    trim(_student_name),
    trim(_student_phone)
  )
  on conflict (trainer_id, phone)
  do update set
    name = excluded.name,
    is_active = true
  returning id into v_student_id;

  insert into public.booking_responses (
    schedule_id,
    student_id,
    student_name,
    student_phone,
    status,
    unavailable_note
  )
  values (
    v_schedule_id,
    v_student_id,
    trim(_student_name),
    trim(_student_phone),
    case
      when _unavailable then 'unavailable'::public.student_response_status
      else 'responded'::public.student_response_status
    end,
    _unavailable_note
  )
  on conflict (schedule_id, student_phone)
  do update set
    student_id = excluded.student_id,
    student_name = excluded.student_name,
    status = excluded.status,
    unavailable_note = excluded.unavailable_note,
    updated_at = now()
  returning id into v_response_id;

  -- 기존 선택을 새 선택으로 교체
  delete from public.response_slot_preferences
  where response_id = v_response_id;

  if _unavailable = false then
    foreach v_slot_id in array _slot_ids
    loop
      insert into public.response_slot_preferences (
        response_id,
        slot_id,
        preference_rank
      )
      values (
        v_response_id,
        v_slot_id,
        v_selection_order
      );

      v_selection_order := v_selection_order + 1;
    end loop;
  end if;

  return v_response_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.validate_referral_code(p_code text, p_referred_user_id uuid DEFAULT auth.uid())
 RETURNS TABLE(valid boolean, reason text, masked_referrer_name text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;

alter table announcements add constraint "announcements_pkey" PRIMARY KEY (id);

alter table app_ads add constraint "app_ads_pkey" PRIMARY KEY (id);

alter table booking_responses add constraint "booking_responses_pkey" PRIMARY KEY (id);

alter table gym_requests add constraint "gym_requests_pkey" PRIMARY KEY (id);

alter table gyms add constraint "gyms_pkey" PRIMARY KEY (id);

alter table phone_otps add constraint "phone_otps_pkey" PRIMARY KEY (id);

alter table points add constraint "points_pkey" PRIMARY KEY (id);

alter table profiles add constraint "profiles_pkey" PRIMARY KEY (id);

alter table pt_sessions add constraint "pt_sessions_pkey" PRIMARY KEY (id);

alter table response_slot_preferences add constraint "response_slot_preferences_pkey" PRIMARY KEY (id);

alter table schedule_activity_log add constraint "schedule_activity_log_pkey" PRIMARY KEY (id);

alter table schedule_assignments add constraint "schedule_assignments_pkey" PRIMARY KEY (id);

alter table schedule_request_recipients add constraint "schedule_request_recipients_pkey" PRIMARY KEY (id);

alter table student_rosters add constraint "student_rosters_pkey" PRIMARY KEY (id);

alter table student_selections add constraint "student_selections_pkey" PRIMARY KEY (id);

alter table students add constraint "students_pkey" PRIMARY KEY (id);

alter table subscription_discounts add constraint "subscription_discounts_pkey" PRIMARY KEY (id);

alter table subscription_plans add constraint "subscription_plans_pkey" PRIMARY KEY (id);

alter table time_slots add constraint "time_slots_pkey" PRIMARY KEY (id);

alter table trainer_billing_events add constraint "trainer_billing_events_pkey" PRIMARY KEY (id);

alter table trainer_default_closed_slots add constraint "trainer_default_closed_slots_pkey" PRIMARY KEY (id);

alter table trainer_profiles add constraint "trainer_profiles_pkey" PRIMARY KEY (id);

alter table trainer_referral_codes add constraint "trainer_referral_codes_pkey" PRIMARY KEY (id);

alter table trainer_referrals add constraint "trainer_referrals_pkey" PRIMARY KEY (id);

alter table trainer_subscriptions add constraint "trainer_subscriptions_pkey" PRIMARY KEY (id);

alter table trainers add constraint "trainers_pkey" PRIMARY KEY (id);

alter table user_roles add constraint "user_roles_pkey" PRIMARY KEY (id);

alter table weekly_schedules add constraint "weekly_schedules_pkey" PRIMARY KEY (id);

alter table booking_responses add constraint "booking_responses_schedule_id_student_phone_key" UNIQUE (schedule_id, student_phone);

alter table gyms add constraint "gyms_name_address_key" UNIQUE (name, address);

alter table pt_sessions add constraint "pt_sessions_roster_id_scheduled_at_key" UNIQUE (roster_id, scheduled_at);

alter table response_slot_preferences add constraint "response_slot_preferences_response_id_preference_rank_key" UNIQUE (response_id, preference_rank);

alter table response_slot_preferences add constraint "response_slot_preferences_response_id_slot_id_key" UNIQUE (response_id, slot_id);

alter table schedule_assignments add constraint "schedule_assignments_schedule_id_response_id_key" UNIQUE (schedule_id, response_id);

alter table schedule_assignments add constraint "schedule_assignments_schedule_id_student_id_key" UNIQUE (schedule_id, student_id);

alter table students add constraint "students_trainer_id_name_key" UNIQUE (trainer_id, name);

alter table students add constraint "students_trainer_id_phone_key" UNIQUE (trainer_id, phone);

alter table time_slots add constraint "time_slots_schedule_id_day_of_week_hour_key" UNIQUE (schedule_id, day_of_week, hour);

alter table trainer_default_closed_slots add constraint "trainer_default_closed_slots_trainer_profile_id_day_of_week_key" UNIQUE (trainer_profile_id, day_of_week, hour);

alter table trainer_profiles add constraint "trainer_profiles_user_id_key" UNIQUE (user_id);

alter table trainer_referral_codes add constraint "trainer_referral_codes_one_per_trainer" UNIQUE (trainer_id);

alter table trainer_referrals add constraint "trainer_referrals_one_referral_per_user" UNIQUE (referred_user_id);

alter table trainer_subscriptions add constraint "trainer_subscriptions_one_current" UNIQUE (trainer_id);

alter table trainers add constraint "trainers_user_id_key" UNIQUE (user_id);

alter table user_roles add constraint "user_roles_user_id_role_key" UNIQUE (user_id, role);

alter table weekly_schedules add constraint "weekly_schedules_booking_token_key" UNIQUE (booking_token);

alter table weekly_schedules add constraint "weekly_schedules_trainer_id_week_start_key" UNIQUE (trainer_id, week_start);

alter table app_ads add constraint "app_ads_action_check" CHECK ((action = ANY (ARRAY['link'::text, 'copy_invite'::text])));

alter table app_ads add constraint "app_ads_audience_check" CHECK ((audience = ANY (ARRAY['all'::text, 'student'::text, 'trainer'::text])));

alter table app_ads add constraint "app_ads_tone_check" CHECK ((tone = ANY (ARRAY['light'::text, 'primary'::text, 'dark'::text])));

alter table gym_requests add constraint "gym_requests_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])));

alter table pt_sessions add constraint "pt_sessions_duration_minutes_check" CHECK ((((duration_minutes >= 10) AND (duration_minutes <= 180)) AND (((duration_minutes)::integer % 10) = 0)));

alter table pt_sessions add constraint "pt_sessions_status_check" CHECK ((status = ANY (ARRAY['scheduled'::text, 'completed'::text, 'cancelled'::text])));

alter table response_slot_preferences add constraint "response_slot_preferences_selection_order_check" CHECK ((preference_rank >= 1));

alter table schedule_activity_log add constraint "schedule_activity_log_kind_check" CHECK ((kind = ANY (ARRAY['confirm'::text, 'manual'::text, 'reschedule'::text, 'request'::text, 'cancel_confirmed'::text])));

alter table student_rosters add constraint "student_rosters_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text])));

alter table student_selections add constraint "student_selections_assigned_method_check" CHECK ((assigned_method = ANY (ARRAY['auto'::text, 'manual'::text])));

alter table student_selections add constraint "student_selections_available_minutes_check" CHECK (((cardinality(available_minutes) > 0) AND (available_minutes <@ '{0,10,20,30,40,50}'::smallint[])));

alter table subscription_discounts add constraint "subscription_discounts_amount_check" CHECK ((amount >= 0));

alter table subscription_discounts add constraint "subscription_discounts_status_check" CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text])));

alter table subscription_discounts add constraint "subscription_discounts_type_check" CHECK ((discount_type = ANY (ARRAY['referred_signup'::text, 'referral_reward'::text, 'annual'::text, 'manual'::text])));

alter table subscription_plans add constraint "subscription_plans_extra_price_check" CHECK (((extra_alimtalk_purchase_enabled AND (extra_alimtalk_100_price IS NOT NULL)) OR ((NOT extra_alimtalk_purchase_enabled) AND (extra_alimtalk_100_price IS NULL))));

alter table time_slots add constraint "time_slots_capacity_check" CHECK ((capacity > 0));

alter table time_slots add constraint "time_slots_day_of_week_check" CHECK (((day_of_week >= 0) AND (day_of_week <= 6)));

alter table time_slots add constraint "time_slots_hour_check" CHECK (((hour >= 0) AND (hour <= 23)));

alter table trainer_billing_events add constraint "trainer_billing_events_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'succeeded'::text, 'failed'::text, 'refunded'::text])));

alter table trainer_billing_events add constraint "trainer_billing_events_type_check" CHECK ((event_type = ANY (ARRAY['subscription_payment'::text, 'alimtalk_topup'::text, 'referral_credit'::text, 'manual_adjustment'::text])));

alter table trainer_default_closed_slots add constraint "trainer_default_closed_slots_day_of_week_check" CHECK (((day_of_week >= 0) AND (day_of_week <= 6)));

alter table trainer_default_closed_slots add constraint "trainer_default_closed_slots_hour_check" CHECK (((hour >= 0) AND (hour <= 23)));

alter table trainer_profiles add constraint "trainer_profiles_booking_end_hour_check" CHECK (((booking_end_hour >= 0) AND (booking_end_hour <= 24)));

alter table trainer_profiles add constraint "trainer_profiles_booking_start_hour_check" CHECK (((booking_start_hour >= 0) AND (booking_start_hour <= 24)));

alter table trainer_referral_codes add constraint "trainer_referral_codes_code_format" CHECK ((code ~ '^PGPT-[A-Z0-9]{8}$'::text));

alter table trainer_referrals add constraint "trainer_referrals_not_self" CHECK ((referrer_trainer_id IS DISTINCT FROM referred_trainer_id));

alter table trainer_referrals add constraint "trainer_referrals_status_check" CHECK ((status = ANY (ARRAY['pending_signup'::text, 'signed_up'::text, 'first_schedule_created'::text, 'first_payment_completed'::text, 'rewarded'::text, 'cancelled'::text])));

alter table trainer_subscriptions add constraint "trainer_subscriptions_interval_check" CHECK ((billing_interval = ANY (ARRAY['monthly'::text, 'annual'::text])));

alter table trainer_subscriptions add constraint "trainer_subscriptions_status_check" CHECK ((status = ANY (ARRAY['trialing'::text, 'active'::text, 'past_due'::text, 'cancelled'::text, 'incomplete'::text])));

alter table trainers add constraint "trainers_theme_from_hex" CHECK ((theme_from ~ '^#[0-9A-Fa-f]{6}$'::text));

alter table trainers add constraint "trainers_theme_to_hex" CHECK ((theme_to ~ '^#[0-9A-Fa-f]{6}$'::text));

alter table pt_sessions add constraint "pt_sessions_no_trainer_overlap" EXCLUDE USING gist (trainer_id WITH =, pt_session_range(scheduled_at, (duration_minutes)::integer) WITH &&) WHERE ((status <> 'cancelled'::text)) DEFERRABLE;

CREATE UNIQUE INDEX announcements_trainer_id_key ON public.announcements USING btree (trainer_id);

CREATE INDEX app_ads_active_placement_idx ON public.app_ads USING btree (placement, audience, priority) WHERE (is_active = true);

CREATE INDEX booking_responses_schedule_id_idx ON public.booking_responses USING btree (schedule_id);

CREATE UNIQUE INDEX gyms_popularity_rank_unique ON public.gyms USING btree (popularity_rank) WHERE (popularity_rank IS NOT NULL);

CREATE INDEX gyms_region_idx ON public.gyms USING btree (sido, district, dong);

CREATE INDEX phone_otps_phone_created_idx ON public.phone_otps USING btree (phone, created_at DESC);

CREATE INDEX points_user_week_idx ON public.points USING btree (user_id, week_start);

CREATE INDEX pt_sessions_student_idx ON public.pt_sessions USING btree (student_user_id, scheduled_at);

CREATE INDEX pt_sessions_trainer_idx ON public.pt_sessions USING btree (trainer_id, scheduled_at);

CREATE INDEX response_slot_preferences_response_id_idx ON public.response_slot_preferences USING btree (response_id);

CREATE INDEX schedule_activity_log_schedule_idx ON public.schedule_activity_log USING btree (schedule_id, created_at DESC);

CREATE INDEX schedule_assignments_schedule_id_idx ON public.schedule_assignments USING btree (schedule_id);

CREATE INDEX schedule_request_recipients_schedule_idx ON public.schedule_request_recipients USING btree (schedule_id);

CREATE UNIQUE INDEX schedule_request_recipients_schedule_roster_uidx ON public.schedule_request_recipients USING btree (schedule_id, roster_id) WHERE (roster_id IS NOT NULL);

CREATE UNIQUE INDEX schedule_request_recipients_schedule_user_uidx ON public.schedule_request_recipients USING btree (schedule_id, student_user_id) WHERE (student_user_id IS NOT NULL);

CREATE INDEX schedule_request_recipients_student_user_idx ON public.schedule_request_recipients USING btree (student_user_id);

CREATE INDEX student_rosters_student_email_idx ON public.student_rosters USING btree (lower(student_email));

CREATE INDEX student_rosters_student_user_idx ON public.student_rosters USING btree (student_user_id);

CREATE UNIQUE INDEX student_rosters_trainer_email_unique ON public.student_rosters USING btree (trainer_id, lower(student_email)) WHERE ((student_email IS NOT NULL) AND (btrim(student_email) <> ''::text));

CREATE INDEX student_rosters_trainer_idx ON public.student_rosters USING btree (trainer_id);

CREATE UNIQUE INDEX student_rosters_trainer_phone_unique ON public.student_rosters USING btree (trainer_id, regexp_replace(student_phone, '[^0-9]'::text, ''::text, 'g'::text)) WHERE ((student_phone IS NOT NULL) AND (regexp_replace(student_phone, '[^0-9]'::text, ''::text, 'g'::text) <> ''::text));

CREATE INDEX student_selections_schedule_idx ON public.student_selections USING btree (schedule_id);

CREATE INDEX student_selections_slot_idx ON public.student_selections USING btree (slot_id);

CREATE INDEX students_trainer_id_idx ON public.students USING btree (trainer_id);

CREATE UNIQUE INDEX subscription_discounts_referral_type_uidx ON public.subscription_discounts USING btree (trainer_id, discount_type, source_referral_id) WHERE (source_referral_id IS NOT NULL);

CREATE INDEX subscription_discounts_trainer_status_idx ON public.subscription_discounts USING btree (trainer_id, status, starts_at);

CREATE INDEX time_slots_schedule_id_idx ON public.time_slots USING btree (schedule_id);

CREATE UNIQUE INDEX trainer_billing_events_provider_event_uidx ON public.trainer_billing_events USING btree (provider, provider_event_id) WHERE ((provider IS NOT NULL) AND (provider_event_id IS NOT NULL));

CREATE INDEX trainer_billing_events_trainer_time_idx ON public.trainer_billing_events USING btree (trainer_id, occurred_at DESC);

CREATE INDEX trainer_default_closed_slots_profile_idx ON public.trainer_default_closed_slots USING btree (trainer_profile_id);

CREATE INDEX trainer_profiles_user_id_idx ON public.trainer_profiles USING btree (user_id);

CREATE UNIQUE INDEX trainer_referral_codes_code_uidx ON public.trainer_referral_codes USING btree (upper(code));

CREATE INDEX trainer_referrals_referrer_idx ON public.trainer_referrals USING btree (referrer_trainer_id, created_at DESC);

CREATE INDEX trainer_subscriptions_plan_idx ON public.trainer_subscriptions USING btree (plan_id);

CREATE UNIQUE INDEX trainer_subscriptions_provider_subscription_uidx ON public.trainer_subscriptions USING btree (provider, provider_subscription_id) WHERE ((provider IS NOT NULL) AND (provider_subscription_id IS NOT NULL));

CREATE UNIQUE INDEX trainers_featured_rank_unique ON public.trainers USING btree (featured_rank) WHERE (featured_rank IS NOT NULL);

CREATE INDEX trainers_gym_id_idx ON public.trainers USING btree (gym_id);

CREATE INDEX trainers_subscription_plan_idx ON public.trainers USING btree (subscription_plan);

CREATE INDEX weekly_schedules_booking_token_idx ON public.weekly_schedules USING btree (booking_token);

CREATE INDEX weekly_schedules_trainer_id_idx ON public.weekly_schedules USING btree (trainer_id);

alter table announcements add constraint "announcements_trainer_id_fkey" FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE;

alter table booking_responses add constraint "booking_responses_schedule_id_fkey" FOREIGN KEY (schedule_id) REFERENCES weekly_schedules(id) ON DELETE CASCADE;

alter table booking_responses add constraint "booking_responses_student_id_fkey" FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL;

alter table gym_requests add constraint "gym_requests_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;

alter table points add constraint "points_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table profiles add constraint "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table pt_sessions add constraint "pt_sessions_roster_id_fkey" FOREIGN KEY (roster_id) REFERENCES student_rosters(id) ON DELETE CASCADE;

alter table pt_sessions add constraint "pt_sessions_trainer_id_fkey" FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE;

alter table response_slot_preferences add constraint "response_slot_preferences_response_id_fkey" FOREIGN KEY (response_id) REFERENCES booking_responses(id) ON DELETE CASCADE;

alter table response_slot_preferences add constraint "response_slot_preferences_slot_id_fkey" FOREIGN KEY (slot_id) REFERENCES time_slots(id) ON DELETE CASCADE;

alter table schedule_activity_log add constraint "schedule_activity_log_schedule_id_fkey" FOREIGN KEY (schedule_id) REFERENCES weekly_schedules(id) ON DELETE CASCADE;

alter table schedule_activity_log add constraint "schedule_activity_log_trainer_id_fkey" FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE;

alter table schedule_assignments add constraint "schedule_assignments_response_id_fkey" FOREIGN KEY (response_id) REFERENCES booking_responses(id) ON DELETE SET NULL;

alter table schedule_assignments add constraint "schedule_assignments_schedule_id_fkey" FOREIGN KEY (schedule_id) REFERENCES weekly_schedules(id) ON DELETE CASCADE;

alter table schedule_assignments add constraint "schedule_assignments_slot_id_fkey" FOREIGN KEY (slot_id) REFERENCES time_slots(id) ON DELETE CASCADE;

alter table schedule_assignments add constraint "schedule_assignments_student_id_fkey" FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE SET NULL;

alter table schedule_request_recipients add constraint "schedule_request_recipients_roster_id_fkey" FOREIGN KEY (roster_id) REFERENCES student_rosters(id) ON DELETE SET NULL;

alter table schedule_request_recipients add constraint "schedule_request_recipients_schedule_id_fkey" FOREIGN KEY (schedule_id) REFERENCES weekly_schedules(id) ON DELETE CASCADE;

alter table student_rosters add constraint "student_rosters_trainer_id_fkey" FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE;

alter table student_selections add constraint "student_selections_schedule_id_fkey" FOREIGN KEY (schedule_id) REFERENCES weekly_schedules(id) ON DELETE CASCADE;

alter table student_selections add constraint "student_selections_slot_id_fkey" FOREIGN KEY (slot_id) REFERENCES time_slots(id) ON DELETE CASCADE;

alter table students add constraint "students_trainer_id_fkey" FOREIGN KEY (trainer_id) REFERENCES trainer_profiles(id) ON DELETE CASCADE;

alter table subscription_discounts add constraint "subscription_discounts_source_referral_id_fkey" FOREIGN KEY (source_referral_id) REFERENCES trainer_referrals(id) ON DELETE SET NULL;

alter table subscription_discounts add constraint "subscription_discounts_trainer_id_fkey" FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE;

alter table time_slots add constraint "time_slots_schedule_id_fkey" FOREIGN KEY (schedule_id) REFERENCES weekly_schedules(id) ON DELETE CASCADE;

alter table trainer_billing_events add constraint "trainer_billing_events_subscription_id_fkey" FOREIGN KEY (subscription_id) REFERENCES trainer_subscriptions(id) ON DELETE SET NULL;

alter table trainer_billing_events add constraint "trainer_billing_events_trainer_id_fkey" FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE;

alter table trainer_default_closed_slots add constraint "trainer_default_closed_slots_trainer_profile_id_fkey" FOREIGN KEY (trainer_profile_id) REFERENCES trainer_profiles(id) ON DELETE CASCADE;

alter table trainer_profiles add constraint "trainer_profiles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table trainer_referral_codes add constraint "trainer_referral_codes_trainer_id_fkey" FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE;

alter table trainer_referrals add constraint "trainer_referrals_referral_code_id_fkey" FOREIGN KEY (referral_code_id) REFERENCES trainer_referral_codes(id);

alter table trainer_referrals add constraint "trainer_referrals_referred_trainer_id_fkey" FOREIGN KEY (referred_trainer_id) REFERENCES trainers(id) ON DELETE SET NULL;

alter table trainer_referrals add constraint "trainer_referrals_referred_user_id_fkey" FOREIGN KEY (referred_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table trainer_referrals add constraint "trainer_referrals_referrer_trainer_id_fkey" FOREIGN KEY (referrer_trainer_id) REFERENCES trainers(id);

alter table trainer_subscriptions add constraint "trainer_subscriptions_plan_id_fkey" FOREIGN KEY (plan_id) REFERENCES subscription_plans(id);

alter table trainer_subscriptions add constraint "trainer_subscriptions_trainer_id_fkey" FOREIGN KEY (trainer_id) REFERENCES trainers(id) ON DELETE CASCADE;

alter table trainers add constraint "trainers_gym_id_fkey" FOREIGN KEY (gym_id) REFERENCES gyms(id) ON DELETE SET NULL;

alter table trainers add constraint "trainers_subscription_plan_fkey" FOREIGN KEY (subscription_plan) REFERENCES subscription_plans(id);

alter table user_roles add constraint "user_roles_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table weekly_schedules add constraint "weekly_schedules_trainer_id_fkey" FOREIGN KEY (trainer_id) REFERENCES trainer_profiles(id) ON DELETE CASCADE;

-- 개발 DB와 다른 점: 조회하는 사람의 권한을 따르게 해 회원 이름·전화번호가 공개되지 않게 한다.

create view public.trainer_dashboard_responses with (security_invoker = true) as
 SELECT ws.id AS schedule_id,
    ws.week_start,
    tp.user_id AS trainer_user_id,
    s.id AS student_id,
    s.name AS student_name,
    s.phone AS student_phone,
    s.last_pt_label,
    s.remaining_sessions,
    s.total_sessions,
    COALESCE(br.status, 'not_responded'::student_response_status) AS response_status,
    br.id AS response_id,
    COALESCE(jsonb_agg(jsonb_build_object('slot_id', ts.id, 'day_of_week', ts.day_of_week, 'hour', ts.hour, 'preference_rank', rsp.preference_rank) ORDER BY rsp.preference_rank) FILTER (WHERE (rsp.id IS NOT NULL)), '[]'::jsonb) AS preferred_slots,
    jsonb_build_object('assignment_id', sa.id, 'slot_id', ats.id, 'day_of_week', ats.day_of_week, 'hour', ats.hour, 'status', sa.status) AS assigned_slot
   FROM (((((((weekly_schedules ws
     JOIN trainer_profiles tp ON ((tp.id = ws.trainer_id)))
     JOIN students s ON (((s.trainer_id = tp.id) AND (s.is_active = true))))
     LEFT JOIN booking_responses br ON (((br.schedule_id = ws.id) AND ((br.student_id = s.id) OR ((br.student_id IS NULL) AND (br.student_phone IS NOT NULL) AND (s.phone IS NOT NULL) AND (br.student_phone = s.phone))))))
     LEFT JOIN response_slot_preferences rsp ON ((rsp.response_id = br.id)))
     LEFT JOIN time_slots ts ON ((ts.id = rsp.slot_id)))
     LEFT JOIN schedule_assignments sa ON (((sa.schedule_id = ws.id) AND ((sa.student_id = s.id) OR (sa.response_id = br.id)))))
     LEFT JOIN time_slots ats ON ((ats.id = sa.slot_id)))
  GROUP BY ws.id, ws.week_start, tp.user_id, s.id, s.name, s.phone, s.last_pt_label, s.remaining_sessions, s.total_sessions, br.id, br.status, sa.id, sa.status, ats.id, ats.day_of_week, ats.hour;

alter table public."announcements" enable row level security;

alter table public."app_ads" enable row level security;

alter table public."booking_responses" enable row level security;

alter table public."gym_requests" enable row level security;

alter table public."gyms" enable row level security;

alter table public."phone_otps" enable row level security;

alter table public."points" enable row level security;

alter table public."profiles" enable row level security;

alter table public."pt_sessions" enable row level security;

alter table public."response_slot_preferences" enable row level security;

alter table public."schedule_activity_log" enable row level security;

alter table public."schedule_assignments" enable row level security;

alter table public."schedule_request_recipients" enable row level security;

alter table public."student_rosters" enable row level security;

alter table public."student_selections" enable row level security;

alter table public."students" enable row level security;

alter table public."subscription_discounts" enable row level security;

alter table public."subscription_plans" enable row level security;

alter table public."time_slots" enable row level security;

alter table public."trainer_billing_events" enable row level security;

alter table public."trainer_default_closed_slots" enable row level security;

alter table public."trainer_profiles" enable row level security;

alter table public."trainer_referral_codes" enable row level security;

alter table public."trainer_referrals" enable row level security;

alter table public."trainer_subscriptions" enable row level security;

alter table public."trainers" enable row level security;

alter table public."user_roles" enable row level security;

alter table public."weekly_schedules" enable row level security;

create policy "announcements_delete_own" on public."announcements" as permissive for delete to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = announcements.trainer_id) AND (t.user_id = auth.uid())))));

create policy "announcements_insert_own" on public."announcements" as permissive for insert to authenticated
  with check ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = announcements.trainer_id) AND (t.user_id = auth.uid())))));

create policy "announcements_select_all" on public."announcements" as permissive for select to public
  using (true);

create policy "announcements_update_own" on public."announcements" as permissive for update to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = announcements.trainer_id) AND (t.user_id = auth.uid())))))
  with check ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = announcements.trainer_id) AND (t.user_id = auth.uid())))));

create policy "app_ads_admin_select_all" on public."app_ads" as permissive for select to authenticated
  using (is_admin());

create policy "app_ads_admin_write" on public."app_ads" as permissive for all to authenticated
  using (is_admin())
  with check (is_admin());

create policy "app_ads_select_active" on public."app_ads" as permissive for select to public
  using (((is_active = true) AND ((starts_at IS NULL) OR (starts_at <= now())) AND ((ends_at IS NULL) OR (ends_at >= now()))));

create policy "booking_responses_insert_public_schedule" on public."booking_responses" as permissive for insert to public
  with check (schedule_is_public(schedule_id));

create policy "booking_responses_select_trainer_owner" on public."booking_responses" as permissive for select to authenticated
  using (current_user_owns_schedule(schedule_id));

create policy "booking_responses_update_trainer_owner" on public."booking_responses" as permissive for update to authenticated
  using (current_user_owns_schedule(schedule_id))
  with check (current_user_owns_schedule(schedule_id));

create policy "gym_requests_admin_write" on public."gym_requests" as permissive for update to authenticated
  using (is_admin())
  with check (is_admin());

create policy "gym_requests_insert_authenticated" on public."gym_requests" as permissive for insert to authenticated
  with check (((user_id = auth.uid()) OR (user_id IS NULL)));

create policy "gym_requests_select_own_or_admin" on public."gym_requests" as permissive for select to authenticated
  using (((user_id = auth.uid()) OR is_admin()));

create policy "gyms_admin_write" on public."gyms" as permissive for all to authenticated
  using (is_admin())
  with check (is_admin());

create policy "gyms_public_select" on public."gyms" as permissive for select to anon, authenticated
  using (true);

create policy "points_insert_own" on public."points" as permissive for insert to authenticated
  with check ((auth.uid() = user_id));

create policy "points_select_own" on public."points" as permissive for select to authenticated
  using ((auth.uid() = user_id));

create policy "profiles_insert_own" on public."profiles" as permissive for insert to authenticated
  with check ((auth.uid() = id));

create policy "profiles_select_own" on public."profiles" as permissive for select to authenticated
  using ((auth.uid() = id));

create policy "profiles_select_own_students" on public."profiles" as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM (student_rosters r
     JOIN trainers t ON ((t.id = r.trainer_id)))
  WHERE ((r.student_user_id = profiles.id) AND (t.user_id = auth.uid())))));

create policy "profiles_update_own" on public."profiles" as permissive for update to authenticated
  using ((auth.uid() = id))
  with check ((auth.uid() = id));

create policy "pt_sessions_select_student_or_trainer" on public."pt_sessions" as permissive for select to authenticated
  using (((auth.uid() = student_user_id) OR (EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = pt_sessions.trainer_id) AND (t.user_id = auth.uid()))))));

create policy "pt_sessions_write_trainer" on public."pt_sessions" as permissive for all to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = pt_sessions.trainer_id) AND (t.user_id = auth.uid())))))
  with check ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = pt_sessions.trainer_id) AND (t.user_id = auth.uid())))));

create policy "response_slot_preferences_delete_trainer_owner" on public."response_slot_preferences" as permissive for delete to authenticated
  using ((EXISTS ( SELECT 1
   FROM booking_responses br
  WHERE ((br.id = response_slot_preferences.response_id) AND current_user_owns_schedule(br.schedule_id)))));

create policy "response_slot_preferences_insert_public_response" on public."response_slot_preferences" as permissive for insert to public
  with check ((EXISTS ( SELECT 1
   FROM (booking_responses br
     JOIN time_slots ts ON ((ts.id = response_slot_preferences.slot_id)))
  WHERE ((br.id = response_slot_preferences.response_id) AND (ts.schedule_id = br.schedule_id) AND schedule_is_public(br.schedule_id) AND (ts.is_available = true) AND (ts.is_closed = false)))));

create policy "response_slot_preferences_select_trainer_owner" on public."response_slot_preferences" as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM booking_responses br
  WHERE ((br.id = response_slot_preferences.response_id) AND current_user_owns_schedule(br.schedule_id)))));

create policy "activity_log_insert_trainer" on public."schedule_activity_log" as permissive for insert to authenticated
  with check ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = schedule_activity_log.trainer_id) AND (t.user_id = auth.uid())))));

create policy "activity_log_select_trainer" on public."schedule_activity_log" as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = schedule_activity_log.trainer_id) AND (t.user_id = auth.uid())))));

create policy "schedule_assignments_delete_trainer_owner" on public."schedule_assignments" as permissive for delete to authenticated
  using (current_user_owns_schedule(schedule_id));

create policy "schedule_assignments_insert_trainer_owner" on public."schedule_assignments" as permissive for insert to authenticated
  with check (current_user_owns_schedule(schedule_id));

create policy "schedule_assignments_select_trainer_owner" on public."schedule_assignments" as permissive for select to authenticated
  using (current_user_owns_schedule(schedule_id));

create policy "schedule_assignments_update_trainer_owner" on public."schedule_assignments" as permissive for update to authenticated
  using (current_user_owns_schedule(schedule_id))
  with check (current_user_owns_schedule(schedule_id));

create policy "schedule_request_recipients_delete_trainer" on public."schedule_request_recipients" as permissive for delete to authenticated
  using ((EXISTS ( SELECT 1
   FROM (weekly_schedules s
     JOIN trainer_profiles tp ON ((tp.id = s.trainer_id)))
  WHERE ((s.id = schedule_request_recipients.schedule_id) AND (tp.user_id = auth.uid())))));

create policy "schedule_request_recipients_insert_trainer" on public."schedule_request_recipients" as permissive for insert to authenticated
  with check ((EXISTS ( SELECT 1
   FROM (weekly_schedules s
     JOIN trainer_profiles tp ON ((tp.id = s.trainer_id)))
  WHERE ((s.id = schedule_request_recipients.schedule_id) AND (tp.user_id = auth.uid())))));

create policy "schedule_request_recipients_select_related" on public."schedule_request_recipients" as permissive for select to authenticated
  using (((auth.uid() = student_user_id) OR (EXISTS ( SELECT 1
   FROM (weekly_schedules s
     JOIN trainer_profiles tp ON ((tp.id = s.trainer_id)))
  WHERE ((s.id = schedule_request_recipients.schedule_id) AND (tp.user_id = auth.uid()))))));

create policy "student_rosters_admin_select" on public."student_rosters" as permissive for select to authenticated
  using (is_admin());

create policy "student_rosters_delete_trainer" on public."student_rosters" as permissive for delete to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = student_rosters.trainer_id) AND (t.user_id = auth.uid())))));

create policy "student_rosters_insert_trainer" on public."student_rosters" as permissive for insert to authenticated
  with check ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = student_rosters.trainer_id) AND (t.user_id = auth.uid())))));

create policy "student_rosters_select_related" on public."student_rosters" as permissive for select to authenticated
  using (((student_user_id = auth.uid()) OR ((student_email IS NOT NULL) AND (lower(student_email) = lower(COALESCE(auth.email(), ''::text)))) OR (EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = student_rosters.trainer_id) AND (t.user_id = auth.uid()))))));

create policy "student_rosters_update_trainer_or_student" on public."student_rosters" as permissive for update to authenticated
  using (((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = student_rosters.trainer_id) AND (t.user_id = auth.uid())))) OR (lower(student_email) = lower(COALESCE(auth.email(), ''::text)))))
  with check (((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = student_rosters.trainer_id) AND (t.user_id = auth.uid())))) OR (lower(student_email) = lower(COALESCE(auth.email(), ''::text)))));

create policy "selections_delete_own" on public."student_selections" as permissive for delete to authenticated
  using ((auth.uid() = student_user_id));

create policy "selections_insert_own" on public."student_selections" as permissive for insert to authenticated
  with check (((auth.uid() = student_user_id) AND ((NOT (EXISTS ( SELECT 1
   FROM weekly_schedules s
  WHERE ((s.id = student_selections.schedule_id) AND (s.request_sent_at IS NOT NULL))))) OR (EXISTS ( SELECT 1
   FROM schedule_request_recipients r
  WHERE ((r.schedule_id = student_selections.schedule_id) AND (r.student_user_id = auth.uid())))))));

create policy "selections_select_own_or_trainer" on public."student_selections" as permissive for select to authenticated
  using (((auth.uid() = student_user_id) OR (EXISTS ( SELECT 1
   FROM (weekly_schedules s
     JOIN trainer_profiles tp ON ((tp.id = s.trainer_id)))
  WHERE ((s.id = student_selections.schedule_id) AND (tp.user_id = auth.uid()))))));

create policy "students_delete_trainer_owner" on public."students" as permissive for delete to authenticated
  using (current_user_owns_trainer(trainer_id));

create policy "students_insert_trainer_owner" on public."students" as permissive for insert to authenticated
  with check (current_user_owns_trainer(trainer_id));

create policy "students_select_trainer_owner" on public."students" as permissive for select to authenticated
  using (current_user_owns_trainer(trainer_id));

create policy "students_update_trainer_owner" on public."students" as permissive for update to authenticated
  using (current_user_owns_trainer(trainer_id))
  with check (current_user_owns_trainer(trainer_id));

create policy "subscription_discounts_select_own" on public."subscription_discounts" as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = subscription_discounts.trainer_id) AND (t.user_id = auth.uid())))));

create policy "subscription_plans_public_select" on public."subscription_plans" as permissive for select to anon, authenticated
  using (true);

create policy "slots_insert_student" on public."time_slots" as permissive for insert to authenticated
  with check ((EXISTS ( SELECT 1
   FROM (((weekly_schedules s
     JOIN trainer_profiles tp ON ((tp.id = s.trainer_id)))
     JOIN trainers t ON ((t.user_id = tp.user_id)))
     JOIN student_rosters r ON ((r.trainer_id = t.id)))
  WHERE ((s.id = time_slots.schedule_id) AND (lower(r.student_email) = lower(COALESCE(auth.email(), ''::text)))))));

create policy "slots_select_all" on public."time_slots" as permissive for select to public
  using (true);

create policy "slots_write_own" on public."time_slots" as permissive for all to authenticated
  using ((EXISTS ( SELECT 1
   FROM (weekly_schedules s
     JOIN trainers t ON ((t.id = s.trainer_id)))
  WHERE ((s.id = time_slots.schedule_id) AND (t.user_id = auth.uid())))))
  with check ((EXISTS ( SELECT 1
   FROM (weekly_schedules s
     JOIN trainers t ON ((t.id = s.trainer_id)))
  WHERE ((s.id = time_slots.schedule_id) AND (t.user_id = auth.uid())))));

create policy "time_slots_delete_owner" on public."time_slots" as permissive for delete to authenticated
  using (current_user_owns_schedule(schedule_id));

create policy "time_slots_insert_owner" on public."time_slots" as permissive for insert to authenticated
  with check (current_user_owns_schedule(schedule_id));

create policy "time_slots_select_owner_or_public" on public."time_slots" as permissive for select to public
  using ((current_user_owns_schedule(schedule_id) OR (schedule_is_public(schedule_id) AND (is_available = true) AND (is_closed = false))));

create policy "time_slots_update_owner" on public."time_slots" as permissive for update to authenticated
  using (current_user_owns_schedule(schedule_id))
  with check (current_user_owns_schedule(schedule_id));

create policy "trainer_billing_events_admin_select" on public."trainer_billing_events" as permissive for select to authenticated
  using (is_admin());

create policy "trainer_billing_events_select_own" on public."trainer_billing_events" as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = trainer_billing_events.trainer_id) AND (t.user_id = auth.uid())))));

create policy "trainer_default_closed_slots_owner_write" on public."trainer_default_closed_slots" as permissive for all to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainer_profiles tp
  WHERE ((tp.id = trainer_default_closed_slots.trainer_profile_id) AND (tp.user_id = auth.uid())))))
  with check ((EXISTS ( SELECT 1
   FROM trainer_profiles tp
  WHERE ((tp.id = trainer_default_closed_slots.trainer_profile_id) AND (tp.user_id = auth.uid())))));

create policy "trainer_default_closed_slots_select_all" on public."trainer_default_closed_slots" as permissive for select to authenticated
  using (true);

create policy "trainer_profiles_insert_own" on public."trainer_profiles" as permissive for insert to authenticated
  with check ((auth.uid() = user_id));

create policy "trainer_profiles_select_public" on public."trainer_profiles" as permissive for select to public
  using (true);

create policy "trainer_profiles_update_own" on public."trainer_profiles" as permissive for update to authenticated
  using ((auth.uid() = user_id))
  with check ((auth.uid() = user_id));

create policy "trainer_referral_codes_select_own" on public."trainer_referral_codes" as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = trainer_referral_codes.trainer_id) AND (t.user_id = auth.uid())))));

create policy "trainer_referrals_admin_select" on public."trainer_referrals" as permissive for select to authenticated
  using (is_admin());

create policy "trainer_referrals_select_referrer_or_referred" on public."trainer_referrals" as permissive for select to authenticated
  using (((referred_user_id = auth.uid()) OR (EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = trainer_referrals.referrer_trainer_id) AND (t.user_id = auth.uid()))))));

create policy "trainer_subscriptions_admin_select" on public."trainer_subscriptions" as permissive for select to authenticated
  using (is_admin());

create policy "trainer_subscriptions_select_own" on public."trainer_subscriptions" as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = trainer_subscriptions.trainer_id) AND (t.user_id = auth.uid())))));

create policy "trainers_admin_write" on public."trainers" as permissive for update to authenticated
  using (is_admin())
  with check (is_admin());

create policy "trainers_delete_own" on public."trainers" as permissive for delete to authenticated
  using ((auth.uid() = user_id));

create policy "trainers_insert_own" on public."trainers" as permissive for insert to authenticated
  with check ((auth.uid() = user_id));

create policy "trainers_select_all" on public."trainers" as permissive for select to public
  using (true);

create policy "trainers_update_own" on public."trainers" as permissive for update to authenticated
  using ((auth.uid() = user_id));

create policy "user_roles_admin_select" on public."user_roles" as permissive for select to authenticated
  using (is_admin());

create policy "user_roles_insert_own" on public."user_roles" as permissive for insert to authenticated
  with check ((auth.uid() = user_id));

create policy "user_roles_select_own" on public."user_roles" as permissive for select to authenticated
  using ((auth.uid() = user_id));

create policy "schedules_delete_own" on public."weekly_schedules" as permissive for delete to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = weekly_schedules.trainer_id) AND (t.user_id = auth.uid())))));

create policy "schedules_insert_own" on public."weekly_schedules" as permissive for insert to authenticated
  with check ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = weekly_schedules.trainer_id) AND (t.user_id = auth.uid())))));

create policy "schedules_insert_student" on public."weekly_schedules" as permissive for insert to authenticated
  with check ((EXISTS ( SELECT 1
   FROM ((trainer_profiles tp
     JOIN trainers t ON ((t.user_id = tp.user_id)))
     JOIN student_rosters r ON ((r.trainer_id = t.id)))
  WHERE ((tp.id = r.trainer_id) AND (lower(r.student_email) = lower(COALESCE(auth.email(), ''::text)))))));

create policy "schedules_select_all" on public."weekly_schedules" as permissive for select to public
  using (true);

create policy "schedules_update_own" on public."weekly_schedules" as permissive for update to authenticated
  using ((EXISTS ( SELECT 1
   FROM trainers t
  WHERE ((t.id = weekly_schedules.trainer_id) AND (t.user_id = auth.uid())))));

create policy "weekly_schedules_delete_owner" on public."weekly_schedules" as permissive for delete to authenticated
  using (current_user_owns_trainer(trainer_id));

create policy "weekly_schedules_insert_owner" on public."weekly_schedules" as permissive for insert to authenticated
  with check (current_user_owns_trainer(trainer_id));

create policy "weekly_schedules_select_owner_or_public" on public."weekly_schedules" as permissive for select to public
  using ((current_user_owns_trainer(trainer_id) OR ((is_published = true) AND ((booking_opens_at IS NULL) OR (booking_opens_at <= now())) AND ((booking_closes_at IS NULL) OR (booking_closes_at >= now())))));

create policy "weekly_schedules_update_owner" on public."weekly_schedules" as permissive for update to authenticated
  using (current_user_owns_trainer(trainer_id))
  with check (current_user_owns_trainer(trainer_id));

create policy "ad_images_admin_write" on storage."objects" as permissive for all to authenticated
  using (((bucket_id = 'ad-images'::text) AND is_admin()))
  with check (((bucket_id = 'ad-images'::text) AND is_admin()));

create policy "ad_images_public_read" on storage."objects" as permissive for select to public
  using ((bucket_id = 'ad-images'::text));

create policy "avatars_owner_delete" on storage."objects" as permissive for delete to authenticated
  using (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "avatars_owner_insert" on storage."objects" as permissive for insert to authenticated
  with check (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "avatars_owner_update" on storage."objects" as permissive for update to authenticated
  using (((bucket_id = 'avatars'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

create policy "avatars_public_read" on storage."objects" as permissive for select to public
  using ((bucket_id = 'avatars'::text));

CREATE TRIGGER announcements_touch BEFORE UPDATE ON public.announcements FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER app_ads_touch BEFORE UPDATE ON public.app_ads FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();

CREATE TRIGGER on_auth_user_created_link_roster AFTER INSERT OR UPDATE OF email ON auth.users FOR EACH ROW EXECUTE FUNCTION link_student_roster_on_signup();

CREATE TRIGGER booking_responses_touch_updated_at BEFORE UPDATE ON public.booking_responses FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER gym_requests_touch BEFORE UPDATE ON public.gym_requests FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER profiles_touch_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER pt_sessions_touch BEFORE UPDATE ON public.pt_sessions FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER schedule_assignments_touch_updated_at BEFORE UPDATE ON public.schedule_assignments FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER before_student_roster_insert_link_user BEFORE INSERT OR UPDATE OF student_phone ON public.student_rosters FOR EACH ROW EXECUTE FUNCTION link_existing_student_on_roster_insert();

CREATE TRIGGER student_rosters_enforce_active_limit BEFORE INSERT OR UPDATE OF trainer_id, remaining_sessions ON public.student_rosters FOR EACH ROW EXECUTE FUNCTION enforce_trainer_active_student_limit();

CREATE TRIGGER student_rosters_touch BEFORE UPDATE ON public.student_rosters FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER students_touch_updated_at BEFORE UPDATE ON public.students FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER subscription_discounts_touch BEFORE UPDATE ON public.subscription_discounts FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER time_slots_touch_updated_at BEFORE UPDATE ON public.time_slots FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER trainer_profiles_touch_updated_at BEFORE UPDATE ON public.trainer_profiles FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER trainer_referral_codes_touch BEFORE UPDATE ON public.trainer_referral_codes FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER trainer_referrals_touch BEFORE UPDATE ON public.trainer_referrals FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER trainer_subscriptions_touch BEFORE UPDATE ON public.trainer_subscriptions FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER trainers_touch BEFORE UPDATE ON public.trainers FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER weekly_schedules_touch_updated_at BEFORE UPDATE ON public.weekly_schedules FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

revoke all on function public.assign_unregistered_roster(uuid,uuid,uuid,integer,integer) from public, anon, authenticated, service_role;

grant execute on function public.assign_unregistered_roster(uuid,uuid,uuid,integer,integer) to authenticated, service_role;

revoke all on function public.calculate_trainer_subscription_price(uuid,text,text) from public, anon, authenticated, service_role;

grant execute on function public.calculate_trainer_subscription_price(uuid,text,text) to public, anon, authenticated, service_role;

revoke all on function public.cancel_confirmed_assignment(uuid,uuid) from public, anon, authenticated, service_role;

grant execute on function public.cancel_confirmed_assignment(uuid,uuid) to authenticated, service_role;

revoke all on function public.cancel_unregistered_roster_assignment(uuid,uuid) from public, anon, authenticated, service_role;

grant execute on function public.cancel_unregistered_roster_assignment(uuid,uuid) to authenticated, service_role;

revoke all on function public.claim_trainer_referral_code(text,uuid) from public, anon, authenticated, service_role;

grant execute on function public.claim_trainer_referral_code(text,uuid) to public, anon, authenticated, service_role;

revoke all on function public.confirm_weekly_schedule(uuid,jsonb,boolean) from public, anon, authenticated, service_role;

grant execute on function public.confirm_weekly_schedule(uuid,jsonb,boolean) to authenticated, service_role;

revoke all on function public.create_trainer_referral_code_unchecked(uuid) from public, anon, authenticated, service_role;

grant execute on function public.create_trainer_referral_code_unchecked(uuid) to service_role;

revoke all on function public.current_trainer_active_student_limit(uuid) from public, anon, authenticated, service_role;

grant execute on function public.current_trainer_active_student_limit(uuid) to public, anon, authenticated, service_role;

revoke all on function public.current_user_owns_schedule(uuid) from public, anon, authenticated, service_role;

grant execute on function public.current_user_owns_schedule(uuid) to public, anon, authenticated, service_role;

revoke all on function public.current_user_owns_trainer(uuid) from public, anon, authenticated, service_role;

grant execute on function public.current_user_owns_trainer(uuid) to public, anon, authenticated, service_role;

revoke all on function public.email_exists(text) from public, anon, authenticated, service_role;

grant execute on function public.email_exists(text) to anon, authenticated, service_role;

revoke all on function public.enforce_trainer_active_student_limit() from public, anon, authenticated, service_role;

grant execute on function public.enforce_trainer_active_student_limit() to public, anon, authenticated, service_role;

revoke all on function public.ensure_trainer_referral_code(uuid) from public, anon, authenticated, service_role;

grant execute on function public.ensure_trainer_referral_code(uuid) to public, anon, authenticated, service_role;

revoke all on function public.evict_overlapping_sessions(uuid,uuid,date,timestamp with time zone,integer,uuid[]) from public, anon, authenticated, service_role;

grant execute on function public.evict_overlapping_sessions(uuid,uuid,date,timestamp with time zone,integer,uuid[]) to service_role;

revoke all on function public.generate_trainer_referral_code() from public, anon, authenticated, service_role;

grant execute on function public.generate_trainer_referral_code() to service_role;

revoke all on function public.get_booking_context(uuid) from public, anon, authenticated, service_role;

grant execute on function public.get_booking_context(uuid) to authenticated, service_role;

revoke all on function public.get_public_booking_schedule(text) from public, anon, authenticated, service_role;

grant execute on function public.get_public_booking_schedule(text) to public, anon, authenticated, service_role;

revoke all on function public.get_schedule_demand(uuid) from public, anon, authenticated, service_role;

grant execute on function public.get_schedule_demand(uuid) to authenticated, service_role;

revoke all on function public.get_week_points(uuid,date) from public, anon, authenticated, service_role;

grant execute on function public.get_week_points(uuid,date) to public, anon, authenticated, service_role;

revoke all on function public.handle_new_user() from public, anon, authenticated, service_role;

grant execute on function public.handle_new_user() to service_role;

revoke all on function public.is_admin() from public, anon, authenticated, service_role;

grant execute on function public.is_admin() to authenticated, service_role;

revoke all on function public.is_ot_member(integer,integer,text) from public, anon, authenticated, service_role;

grant execute on function public.is_ot_member(integer,integer,text) to public, anon, authenticated, service_role;

revoke all on function public.link_existing_student_on_roster_insert() from public, anon, authenticated, service_role;

grant execute on function public.link_existing_student_on_roster_insert() to public, anon, authenticated, service_role;

revoke all on function public.link_student_roster_on_signup() from public, anon, authenticated, service_role;

grant execute on function public.link_student_roster_on_signup() to service_role;

revoke all on function public.mark_onboarding_seen(uuid,text) from public, anon, authenticated, service_role;

grant execute on function public.mark_onboarding_seen(uuid,text) to authenticated, service_role;

revoke all on function public.mark_schedule_requested(uuid,uuid[]) from public, anon, authenticated, service_role;

grant execute on function public.mark_schedule_requested(uuid,uuid[]) to authenticated, service_role;

revoke all on function public.mask_referrer_name(text) from public, anon, authenticated, service_role;

grant execute on function public.mask_referrer_name(text) to public, anon, authenticated, service_role;

revoke all on function public.phone_account_info(text) from public, anon, authenticated, service_role;

grant execute on function public.phone_account_info(text) to anon, authenticated, service_role;

revoke all on function public.phone_exists(text) from public, anon, authenticated, service_role;

grant execute on function public.phone_exists(text) to anon, authenticated, service_role;

revoke all on function public.pt_session_range(timestamp with time zone,integer) from public, anon, authenticated, service_role;

grant execute on function public.pt_session_range(timestamp with time zone,integer) to public, anon, authenticated, service_role;

revoke all on function public.record_trainer_referral_unchecked(text,uuid) from public, anon, authenticated, service_role;

grant execute on function public.record_trainer_referral_unchecked(text,uuid) to service_role;

revoke all on function public.schedule_is_public(uuid) from public, anon, authenticated, service_role;

grant execute on function public.schedule_is_public(uuid) to public, anon, authenticated, service_role;

revoke all on function public.set_trainer_subscription_plan(uuid,text) from public, anon, authenticated, service_role;

grant execute on function public.set_trainer_subscription_plan(uuid,text) to public, anon, authenticated, service_role;

revoke all on function public.slot_starts_at(date,integer,integer,integer) from public, anon, authenticated, service_role;

grant execute on function public.slot_starts_at(date,integer,integer,integer) to public, anon, authenticated, service_role;

revoke all on function public.submit_booking_response(text,text,text,uuid[],boolean,text) from public, anon, authenticated, service_role;

grant execute on function public.submit_booking_response(text,text,text,uuid[],boolean,text) to public, anon, authenticated, service_role;

revoke all on function public.touch_updated_at() from public, anon, authenticated, service_role;

grant execute on function public.touch_updated_at() to public, anon, authenticated, service_role;

revoke all on function public.validate_referral_code(text,uuid) from public, anon, authenticated, service_role;

grant execute on function public.validate_referral_code(text,uuid) to public, anon, authenticated, service_role;

grant all on public."announcements" to anon, authenticated, service_role;

grant all on public."app_ads" to anon, authenticated, service_role;

grant all on public."booking_responses" to anon, authenticated, service_role;

grant all on public."gym_requests" to anon, authenticated, service_role;

grant all on public."gyms" to anon, authenticated, service_role;

grant all on public."phone_otps" to anon, authenticated, service_role;

grant all on public."points" to anon, authenticated, service_role;

grant all on public."profiles" to anon, authenticated, service_role;

grant all on public."pt_sessions" to anon, authenticated, service_role;

grant all on public."response_slot_preferences" to anon, authenticated, service_role;

grant all on public."schedule_activity_log" to anon, authenticated, service_role;

grant all on public."schedule_assignments" to anon, authenticated, service_role;

grant all on public."schedule_request_recipients" to anon, authenticated, service_role;

grant all on public."student_rosters" to anon, authenticated, service_role;

grant all on public."student_selections" to anon, authenticated, service_role;

grant all on public."students" to anon, authenticated, service_role;

grant all on public."subscription_discounts" to anon, authenticated, service_role;

grant all on public."subscription_plans" to anon, authenticated, service_role;

grant all on public."time_slots" to anon, authenticated, service_role;

grant all on public."trainer_billing_events" to anon, authenticated, service_role;

grant all on public."trainer_dashboard_responses" to anon, authenticated, service_role;

grant all on public."trainer_default_closed_slots" to anon, authenticated, service_role;

grant all on public."trainer_profiles" to anon, authenticated, service_role;

grant all on public."trainer_referral_codes" to anon, authenticated, service_role;

grant all on public."trainer_referrals" to anon, authenticated, service_role;

grant all on public."trainer_subscriptions" to anon, authenticated, service_role;

grant all on public."trainers" to anon, authenticated, service_role;

grant all on public."user_roles" to anon, authenticated, service_role;

grant all on public."weekly_schedules" to anon, authenticated, service_role;

insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true), ('ad-images', 'ad-images', true);

commit;

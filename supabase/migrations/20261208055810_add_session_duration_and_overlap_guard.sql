-- Minute-precise PT sessions.
--
-- Students keep picking whole hours (time_slots stays hourly). The real start
-- minute and length exist only on pt_sessions, set when the trainer confirms.
-- Invariant: a session starts inside the hour of the slot it was confirmed
-- for, so a confirmed selection and its session can always be matched up.
--
-- Existing RPC calls that send neither start_minute nor duration_minutes keep
-- working: they mean "on the hour, default length for this member".

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Same rule as deriveStatus() in src/routes/students.tsx.
create or replace function public.is_ot_member(p_remaining integer, p_total integer, p_memo text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_memo, '') like '%[OT]%'
    or (coalesce(p_remaining, 0) <= 0 and coalesce(p_total, 0) <= 0);
$$;

-- Slots are Korean wall-clock hours. The RPCs used to add the hour to a date
-- and let the (UTC) session time zone decide, storing 13:00 KST as 13:00 UTC.
create or replace function public.slot_starts_at(
  p_week_start date,
  p_day_of_week integer,
  p_hour integer,
  p_minute integer default 0
)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (
    p_week_start::timestamp
    + make_interval(days => p_day_of_week, hours => p_hour, mins => p_minute)
  ) at time zone 'Asia/Seoul';
$$;

-- timestamptz + interval is only STABLE because of day/month units; adding
-- minutes does not depend on the time zone, so IMMUTABLE is correct here and
-- is required for use in an index.
create or replace function public.pt_session_range(p_start timestamptz, p_minutes integer)
returns tstzrange
language sql
immutable
set search_path = ''
as $$
  select tstzrange(p_start, p_start + make_interval(mins => p_minutes), '[)');
$$;

-- ---------------------------------------------------------------------------
-- Schema
-- ---------------------------------------------------------------------------

alter table public.pt_sessions
  add column duration_minutes smallint not null default 50,
  add constraint pt_sessions_duration_minutes_check
    check (duration_minutes between 10 and 180 and duration_minutes % 10 = 0);

alter table public.schedule_activity_log
  add column minute smallint not null default 0,
  add column from_minute smallint not null default 0;

-- Shift sessions written with the UTC bug to the Korean time the trainer
-- actually confirmed. Only rows provably affected are touched: the stored UTC
-- time equals the wall-clock hour of that student's confirmed slot.
alter table public.pt_sessions disable trigger pt_sessions_touch;

update public.pt_sessions ps
set scheduled_at = ps.scheduled_at - interval '9 hours'
where exists (
  select 1
  from public.student_selections sel
  join public.time_slots ts on ts.id = sel.slot_id
  join public.weekly_schedules s on s.id = sel.schedule_id
  join public.trainer_profiles tp on tp.id = s.trainer_id
  join public.trainers t on t.user_id = tp.user_id
  where sel.status = 'confirmed'
    and sel.student_user_id = ps.student_user_id
    and t.id = ps.trainer_id
    and ps.scheduled_at
      = public.slot_starts_at(s.week_start, ts.day_of_week, ts.hour) + interval '9 hours'
);

alter table public.pt_sessions enable trigger pt_sessions_touch;

-- Final guarantee against double-booking a trainer. Deferrable (but checked
-- immediately, at end of statement) so one statement may swap two sessions.
alter table public.pt_sessions
  add constraint pt_sessions_no_trainer_overlap
  exclude using gist (
    trainer_id extensions.gist_uuid_ops with =,
    public.pt_session_range(scheduled_at, duration_minutes) with &&
  )
  where (status <> 'cancelled')
  deferrable initially immediate;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

-- Internal: frees [p_start, p_start + p_minutes) for the rosters in
-- p_keep_rosters by removing other members' scheduled sessions in that week,
-- together with their confirmed selection.
create or replace function public.evict_overlapping_sessions(
  p_trainer_id uuid,
  p_schedule_id uuid,
  p_week_start date,
  p_start timestamptz,
  p_minutes integer,
  p_keep_rosters uuid[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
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
$$;

revoke all on function public.evict_overlapping_sessions(uuid, uuid, date, timestamptz, integer, uuid[])
  from public, anon, authenticated;

-- p_assignments items: slot_id, student_user_id, student_name, method, and
-- optionally start_minute (0-50, step 10) and duration_minutes.
create or replace function public.confirm_weekly_schedule(
  p_schedule_id uuid,
  p_assignments jsonb,
  p_mark_week_confirmed boolean default true
)
returns void
language plpgsql
security definer
set search_path = public
as $$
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
$$;

revoke all on function public.confirm_weekly_schedule(uuid, jsonb, boolean) from public, anon;
grant execute on function public.confirm_weekly_schedule(uuid, jsonb, boolean) to authenticated;

-- Dropped rather than overloaded: PostgREST cannot choose between a 3-argument
-- function and one whose extra arguments have defaults.
drop function if exists public.assign_unregistered_roster(uuid, uuid, uuid);

create or replace function public.assign_unregistered_roster(
  p_schedule_id uuid,
  p_roster_id uuid,
  p_slot_id uuid,
  p_start_minute integer default 0,
  p_duration_minutes integer default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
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
$$;

revoke all on function public.assign_unregistered_roster(uuid, uuid, uuid, integer, integer) from public, anon;
grant execute on function public.assign_unregistered_roster(uuid, uuid, uuid, integer, integer) to authenticated;

create or replace function public.cancel_unregistered_roster_assignment(
  p_schedule_id uuid,
  p_roster_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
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
$$;

create or replace function public.cancel_confirmed_assignment(
  p_schedule_id uuid,
  p_student_user_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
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
$$;

-- OT members have no remaining sessions, so the remaining_sessions > 0 filter
-- silently dropped them from time-selection requests.
create or replace function public.mark_schedule_requested(
  p_schedule_id uuid,
  p_roster_ids uuid[] default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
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
    and (
      r.remaining_sessions > 0
      or public.is_ot_member(r.remaining_sessions, r.total_sessions, r.memo)
    )
    and (p_roster_ids is null or r.id = any(p_roster_ids))
  on conflict do nothing;
end;
$$;

select pg_notify('pgrst', 'reload schema');

-- Keep members' own picks when the trainer moves, cancels or overrides a
-- confirmed time, tell the trainer whose confirmation was undone, and stop
-- members from deleting a confirmed time.

-- 1. Remember whether a selection row is a time the member picked, or one the
--    trainer created by confirming a time the member never picked. Older manual
--    confirmations cannot be told apart, so they count as not picked: losing a
--    pick is safer than inventing one.
alter table public.student_selections
  add column if not exists student_picked boolean not null default true;

update public.student_selections
set student_picked = false
where status = 'confirmed' and assigned_method = 'manual';

-- 2. A trainer's override undoes someone else's confirmation; log it so the
--    schedule screen can say that member must be told again.
alter table public.schedule_activity_log drop constraint if exists schedule_activity_log_kind_check;
alter table public.schedule_activity_log add constraint schedule_activity_log_kind_check
  check (kind in ('confirm', 'manual', 'reschedule', 'request', 'cancel_confirmed', 'bumped'));

-- Internal: turns members' confirmed rows back into what they were. Rows the
-- member picked become picks again; rows only the trainer created disappear.
create or replace function public.release_confirmed_selections(
  p_schedule_id uuid,
  p_student_user_ids uuid[],
  p_keep_slot_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.student_selections
  where schedule_id = p_schedule_id
    and student_user_id = any (p_student_user_ids)
    and status = 'confirmed'
    and not student_picked
    and slot_id is distinct from p_keep_slot_id;

  update public.student_selections
  set status = 'selected'
  where schedule_id = p_schedule_id
    and student_user_id = any (p_student_user_ids)
    and status = 'confirmed'
    and student_picked
    and slot_id is distinct from p_keep_slot_id;
end;
$$;

revoke all on function public.release_confirmed_selections(uuid, uuid[], uuid)
  from public, anon, authenticated;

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
declare
  v_users uuid[];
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
    returning ps.student_user_id, ps.roster_id, ps.scheduled_at at time zone 'Asia/Seoul' as local_at
  ),
  logged as (
    insert into public.schedule_activity_log (schedule_id, trainer_id, kind, who, day, hour, minute)
    select
      p_schedule_id,
      p_trainer_id,
      'bumped',
      r.student_name,
      (array['월', '화', '수', '목', '금', '토', '일'])[extract(isodow from e.local_at)::int],
      extract(hour from e.local_at)::int,
      extract(minute from e.local_at)::smallint
    from evicted e
    join public.student_rosters r on r.id = e.roster_id
    returning 1
  )
  select coalesce(array_agg(distinct e.student_user_id) filter (where e.student_user_id is not null), '{}')
    into v_users
  from evicted e;

  perform public.release_confirmed_selections(p_schedule_id, v_users);
end;
$$;

revoke all on function public.evict_overlapping_sessions(uuid, uuid, date, timestamptz, integer, uuid[])
  from public, anon, authenticated;

-- Same contract as before. Changes: the week row is locked so a member's
-- submission and a confirmation never interleave, a moved member's previous
-- time becomes a pick again instead of vanishing, and a confirmed time the
-- member never picked is marked as such.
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

  perform 1 from public.weekly_schedules where id = p_schedule_id for update;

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

  -- A moved member's previous confirmed time goes back to being a pick.
  for v_row in
    select * from jsonb_to_recordset(v_rows) as i(slot_id uuid, student_user_id uuid)
  loop
    perform public.release_confirmed_selections(
      p_schedule_id, array[v_row.student_user_id], v_row.slot_id
    );
  end loop;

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
      and sel.status <> 'unavailable'
    returning sel.slot_id, sel.student_user_id
  )
  insert into public.student_selections (
    schedule_id, slot_id, student_user_id, student_name, status, assigned_method, student_picked
  )
  select p_schedule_id, i.slot_id, i.student_user_id, i.student_name, 'confirmed', i.method, false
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

  perform 1 from public.weekly_schedules where id = p_schedule_id for update;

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

  perform public.release_confirmed_selections(p_schedule_id, array[p_student_user_id]);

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

revoke all on function public.cancel_confirmed_assignment(uuid, uuid) from public, anon;
grant execute on function public.cancel_confirmed_assignment(uuid, uuid) to authenticated;

-- 3. Members cannot delete a confirmed time; only the trainer changes it.
drop policy if exists selections_delete_own on public.student_selections;
create policy selections_delete_own on public.student_selections
  for delete to authenticated
  using (auth.uid() = student_user_id and status <> 'confirmed');

-- 4. A member's response is saved in one step: the old response is replaced
--    only if the new one is stored, and never once a time is confirmed.
--    p_picks: [{ "slot_id": uuid, "minutes": [0, 10, ...] }, ...]
--    Returns 'ok', or 'confirmed' when the trainer has already confirmed a time.
create or replace function public.submit_my_selections(
  p_schedule_id uuid,
  p_picks jsonb,
  p_unavailable boolean default false
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_requested boolean;
  v_name text;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select s.request_sent_at is not null, r.student_name
    into v_requested, v_name
  from public.weekly_schedules s
  join public.trainer_profiles tp on tp.id = s.trainer_id
  join public.trainers t on t.user_id = tp.user_id
  join lateral (
    select sr.student_name
    from public.student_rosters sr
    where sr.trainer_id = t.id and sr.student_user_id = v_uid
    order by (sr.remaining_sessions > 0) desc, sr.created_at
    limit 1
  ) r on true
  where s.id = p_schedule_id
  for update of s;

  if v_name is null then
    raise exception 'not_a_member_of_this_trainer';
  end if;

  if v_requested and not exists (
    select 1 from public.schedule_request_recipients rr
    where rr.schedule_id = p_schedule_id and rr.student_user_id = v_uid
  ) then
    raise exception 'not_invited';
  end if;

  if exists (
    select 1 from public.student_selections
    where schedule_id = p_schedule_id and student_user_id = v_uid and status = 'confirmed'
  ) then
    return 'confirmed';
  end if;

  delete from public.student_selections
  where schedule_id = p_schedule_id and student_user_id = v_uid;

  if p_unavailable then
    insert into public.student_selections (schedule_id, student_user_id, student_name, status)
    values (p_schedule_id, v_uid, v_name, 'unavailable');
  else
    insert into public.student_selections (
      schedule_id, slot_id, student_user_id, student_name, status, available_minutes
    )
    select p_schedule_id, ts.id, v_uid, v_name, 'selected',
      array(select distinct m::smallint from jsonb_array_elements_text(p->'minutes') m order by 1)
    from jsonb_array_elements(coalesce(p_picks, '[]'::jsonb)) p
    join public.time_slots ts
      on ts.id = (p->>'slot_id')::uuid
      and ts.schedule_id = p_schedule_id
      and not ts.is_closed;
  end if;

  return 'ok';
end;
$$;

revoke all on function public.submit_my_selections(uuid, jsonb, boolean) from public, anon;
grant execute on function public.submit_my_selections(uuid, jsonb, boolean) to authenticated;

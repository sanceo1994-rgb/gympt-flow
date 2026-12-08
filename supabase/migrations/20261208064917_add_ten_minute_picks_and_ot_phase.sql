-- Booking happens in two rounds:
--   1. PT members pick times on a 10-minute grid and the trainer confirms them.
--   2. OT members are then invited and pick only from the time that is left.

-- Which 10-minute cells of the slot's hour the student can make. The default
-- (the whole hour) is what every existing row and older client means.
alter table public.student_selections
  add column available_minutes smallint[] not null default '{0,10,20,30,40,50}',
  add constraint student_selections_available_minutes_check check (
    cardinality(available_minutes) > 0
    and available_minutes <@ '{0,10,20,30,40,50}'::smallint[]
  );

-- What the booking page needs but a student may not read directly: whether
-- they are an OT member and, for OT members only, which times are taken. Never
-- returns who the other sessions belong to. Null for anyone not invited.
create or replace function public.get_booking_context(p_schedule_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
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
$$;

revoke all on function public.get_booking_context(uuid) from public, anon;
grant execute on function public.get_booking_context(uuid) to authenticated;

-- "Everyone" (no roster ids) means the first round, so PT members only. OT
-- members are invited explicitly by id once the PT schedule is settled.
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
    and case
      when public.is_ot_member(r.remaining_sessions, r.total_sessions, r.memo)
        then r.id = any(p_roster_ids)
      else r.remaining_sessions > 0 and (p_roster_ids is null or r.id = any(p_roster_ids))
    end
  on conflict do nothing;
end;
$$;

select pg_notify('pgrst', 'reload schema');

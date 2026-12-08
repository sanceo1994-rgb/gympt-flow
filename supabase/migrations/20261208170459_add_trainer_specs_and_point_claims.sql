-- Certificates, awards and specialties a trainer lists on their booking page.
-- `trainers.intro` now also holds light formatting (see src/lib/rich-text.ts).
alter table public.trainers
  add column specs text[] not null default '{}',
  add constraint trainers_specs_count_check check (cardinality(specs) <= 20);

-- The heatmap counts were matched by roster email only, so a member whose login
-- email differs from the roster saw every time as unpicked.
create or replace function public.get_schedule_demand(p_schedule_id uuid)
returns table (slot_id uuid, picks integer)
language sql
stable
security definer
set search_path = public
as $$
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
          and (
            r.student_user_id = auth.uid()
            or lower(r.student_email) = lower(coalesce(auth.email(), ''))
          )
      )
    )
  group by sel.slot_id;
$$;

-- Points are capped at one 10P reward per member and week.
create unique index points_one_reward_per_week on public.points (user_id, week_start);

-- Decides the reward from the saved picks instead of trusting the browser:
-- a time nobody else picked, or five hours or more in total. Returns the reason
-- when 10P were added, null otherwise. Weeks start on Monday in UTC, as in the
-- screens that read the points.
create or replace function public.claim_booking_points(p_schedule_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_reason text;
begin
  if v_user is null or not exists (
    select 1 from public.schedule_request_recipients r
    where r.schedule_id = p_schedule_id and r.student_user_id = v_user
  ) then
    return null;
  end if;

  with mine as (
    select sel.slot_id, cardinality(sel.available_minutes) * 10 as minutes
    from public.student_selections sel
    join public.time_slots slot on slot.id = sel.slot_id and slot.schedule_id = sel.schedule_id
    where sel.schedule_id = p_schedule_id
      and sel.student_user_id = v_user
      and sel.status <> 'unavailable'
      and not slot.is_closed
  )
  select case
    when exists (
      select 1 from mine
      where not exists (
        select 1 from public.student_selections other
        where other.slot_id = mine.slot_id
          and other.status <> 'unavailable'
          and other.student_user_id is distinct from v_user
      )
    ) then 'empty_slot'
    when (select sum(minutes) from mine) >= 300 then 'five_or_more'
  end
  into v_reason;

  if v_reason is null then
    return null;
  end if;

  insert into public.points (user_id, amount, reason, week_start)
  values (v_user, 10, v_reason, date_trunc('week', now() at time zone 'utc')::date)
  on conflict (user_id, week_start) do nothing;

  return case when found then v_reason end;
end;
$$;

revoke all on function public.claim_booking_points(uuid) from public, anon;
grant execute on function public.claim_booking_points(uuid) to authenticated;

-- The site deployed before this migration still inserts points from the browser,
-- so the policy stays until that build is replaced, but only lets through the one
-- weekly reward of a member who has sent picks. Drop it after the next deploy.
drop policy if exists "points_insert_own" on public.points;
create policy "points_insert_own" on public.points
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and amount = 10
    and reason in ('empty_slot', 'five_or_more')
    and week_start = date_trunc('week', now() at time zone 'utc')::date
    and exists (
      select 1 from public.student_selections sel
      where sel.student_user_id = auth.uid()
        and sel.slot_id is not null
        and sel.status <> 'unavailable'
    )
  );

select pg_notify('pgrst', 'reload schema');

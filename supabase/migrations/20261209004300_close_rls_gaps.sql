-- Closes the gaps found in the 2026-12-09 RLS audit.

-- 1. Legacy dashboard view: follow the caller's RLS, as prod already does.
alter view public.trainer_dashboard_responses set (security_invoker = true);
revoke all on public.trainer_dashboard_responses from public, anon, authenticated;
grant select on public.trainer_dashboard_responses to authenticated;

-- 2. The signup duplicate check only needs a hint, never the full address.
create or replace function public.phone_account_info(check_phone text)
returns table(email text, provider text)
language sql
security definer
set search_path to 'public'
as $$
  select
    case when position('@' in u.email) > 1 then
      case when length(split_part(u.email, '@', 1)) <= 2
        then left(u.email, 1) || '*' else left(u.email, 2) || '***' end
      || '@' ||
      case when length(split_part(split_part(u.email, '@', 2), '.', 1)) <= 2
        then left(split_part(u.email, '@', 2), 1) || '*'
        else left(split_part(u.email, '@', 2), 2) || '***' end
      || coalesce(substring(split_part(u.email, '@', 2) from '\..*$'), '')
    end,
    coalesce(u.raw_app_meta_data->>'provider', 'email')
  from auth.users u
  where regexp_replace(coalesce(check_phone, ''), '[^0-9]', '', 'g') <> ''
    and regexp_replace(coalesce(u.raw_user_meta_data->>'phone', ''), '[^0-9]', '', 'g')
      = regexp_replace(check_phone, '[^0-9]', '', 'g')
  order by u.created_at asc
  limit 1;
$$;

-- 3. Adding a phone number must not reveal that person's email to the trainer.
create or replace function public.link_existing_student_on_roster_insert()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  normalized_phone text := regexp_replace(coalesce(new.student_phone, ''), '[^0-9]', '', 'g');
begin
  if new.student_user_id is null and normalized_phone <> '' then
    select u.id into new.student_user_id
    from auth.users u
    where regexp_replace(coalesce(u.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g') = normalized_phone
    order by u.created_at asc
    limit 1;
  end if;
  return new;
end;
$$;

create or replace function public.link_student_roster_on_signup()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  metadata_phone text := regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g');
begin
  update public.student_rosters
  set student_user_id = new.id,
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
$$;

-- Only the linking triggers above decide which account a roster row belongs to.
-- Not security definer: current_user must be the API role. The name sorts before
-- before_student_roster_insert_link_user, so the phone match runs afterwards.
create function public.guard_roster_account_link()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.student_user_id := case when tg_op = 'UPDATE' then old.student_user_id end;
  end if;
  return new;
end;
$$;
create trigger a_guard_roster_account_link
  before insert or update on public.student_rosters
  for each row execute function public.guard_roster_account_link();

-- Trainers only need their members' photos, not the whole profile row.
drop policy profiles_select_own_students on public.profiles;
create function public.get_my_student_avatars()
returns table(id uuid, avatar_url text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select distinct p.id, p.avatar_url
  from public.student_rosters r
  join public.trainers t on t.id = r.trainer_id
  join public.profiles p on p.id = r.student_user_id
  where t.user_id = auth.uid();
$$;
revoke execute on function public.get_my_student_avatars() from public, anon;
grant execute on function public.get_my_student_avatars() to authenticated;

-- New roster rows have no email, so members are recognised by account as well.
alter policy slots_insert_student on public.time_slots
  with check (exists (
    select 1
    from public.weekly_schedules s
    join public.trainer_profiles tp on tp.id = s.trainer_id
    join public.trainers t on t.user_id = tp.user_id
    join public.student_rosters r on r.trainer_id = t.id
    where s.id = time_slots.schedule_id
      and (
        r.student_user_id = auth.uid()
        or lower(r.student_email) = lower(coalesce(auth.email(), ''))
      )
  ));

-- 4. Public rows without their private columns. New columns on these two tables
-- stay hidden from the app until they are granted here.
revoke select on public.trainer_profiles from public, anon, authenticated;
grant select (
  id, user_id, display_name, gym_name, branch_name, intro, instagram_url, avatar_url,
  created_at, updated_at, booking_start_hour, booking_end_hour
) on public.trainer_profiles to anon, authenticated;

create or replace function public.get_public_booking_schedule(_booking_token text)
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select jsonb_build_object(
    'schedule', to_jsonb(ws),
    'trainer', to_jsonb(tp) - 'phone',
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
$$;

revoke select on public.app_ads from public, anon, authenticated;
grant select (
  id, audience, placement, label, title, description, cta_label, cta_href, tone, action,
  priority, is_active, starts_at, ends_at, created_at, updated_at, image_url
) on public.app_ads to anon, authenticated;

create function public.admin_list_ads()
returns setof public.app_ads
language sql
stable
security definer
set search_path to 'public'
as $$
  select * from public.app_ads where public.is_admin() order by priority;
$$;
revoke execute on function public.admin_list_ads() from public, anon;
grant execute on function public.admin_list_ads() to authenticated;

-- 5. Only an admin sets the ranking. Not security definer, as above.
create function public.guard_trainer_featured_rank()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  if current_user in ('anon', 'authenticated')
    and new.featured_rank is distinct from (case when tg_op = 'UPDATE' then old.featured_rank end)
    and not public.is_admin()
  then
    raise exception 'featured_rank_is_admin_only' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger trainers_guard_featured_rank
  before insert or update on public.trainers
  for each row execute function public.guard_trainer_featured_rank();

-- 6. Members can read their roster row but not change it (remaining sessions).
drop policy student_rosters_update_trainer_or_student on public.student_rosters;
create policy student_rosters_update_trainer on public.student_rosters
  for update to authenticated
  using (exists (
    select 1 from public.trainers t
    where t.id = student_rosters.trainer_id and t.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from public.trainers t
    where t.id = student_rosters.trainer_id and t.user_id = auth.uid()
  ));

-- 7. Only confirm_weekly_schedule() confirms a time.
alter policy selections_insert_own on public.student_selections
  with check (
    auth.uid() = student_user_id
    and status <> 'confirmed'
    and (
      not exists (
        select 1 from public.weekly_schedules s
        where s.id = student_selections.schedule_id and s.request_sent_at is not null
      )
      or exists (
        select 1 from public.schedule_request_recipients r
        where r.schedule_id = student_selections.schedule_id and r.student_user_id = auth.uid()
      )
    )
  );

-- 8. Photos only. The app already refuses trainer and profile photos over 5 MB.
update storage.buckets
set file_size_limit = case id when 'avatars' then 5242880 else 10485760 end,
    allowed_mime_types = array[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif'
    ]
where id in ('avatars', 'ad-images');

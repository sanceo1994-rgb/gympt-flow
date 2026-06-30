-- 20260628154817 redefined handle_new_user() to fix avatar fallback but
-- accidentally dropped the role/trainer provisioning added in 20260618113000.
-- Restore the combined behavior and backfill users created while it was broken.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text := new.raw_user_meta_data->>'role';
  requested_gym_id uuid := null;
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
      updated_at = now();
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

insert into public.user_roles (user_id, role)
select u.id, (u.raw_user_meta_data->>'role')::public.app_role
from auth.users u
where u.raw_user_meta_data->>'role' in ('trainer', 'student')
on conflict (user_id, role) do nothing;

insert into public.trainers (
  user_id,
  name,
  gym,
  gym_id,
  intro,
  avatar_url,
  theme_from,
  theme_to
)
select
  u.id,
  coalesce(
    nullif(u.raw_user_meta_data->>'name', ''),
    nullif(u.raw_user_meta_data->>'full_name', ''),
    split_part(u.email, '@', 1)
  ),
  nullif(u.raw_user_meta_data->>'gym', ''),
  case
    when (u.raw_user_meta_data->>'gym_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then (u.raw_user_meta_data->>'gym_id')::uuid
    else null
  end,
  nullif(u.raw_user_meta_data->>'intro', ''),
  coalesce(
    nullif(u.raw_user_meta_data->>'avatar_url', ''),
    nullif(u.raw_user_meta_data->>'picture', '')
  ),
  coalesce(nullif(u.raw_user_meta_data->>'theme_from', ''), '#FF4E97'),
  coalesce(nullif(u.raw_user_meta_data->>'theme_to', ''), '#FF6FB1')
from auth.users u
where u.raw_user_meta_data->>'role' = 'trainer'
on conflict (user_id) do update set
  name = excluded.name,
  gym = excluded.gym,
  gym_id = excluded.gym_id,
  intro = excluded.intro,
  avatar_url = coalesce(excluded.avatar_url, public.trainers.avatar_url),
  theme_from = excluded.theme_from,
  theme_to = excluded.theme_to,
  updated_at = now();

select pg_notify('pgrst', 'reload schema');

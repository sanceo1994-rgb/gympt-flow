-- Minimal admin system: an email allowlist function (no separate roles
-- table needed for a single operator), a "헬스장 추가 요청" inbox, and a
-- manual featured-rank column for trainers (gyms already has
-- popularity_rank from 20260629130011, reused for the same purpose here).
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from auth.users u
    where u.id = auth.uid()
      and u.email in ('san.ceo1994@gmail.com')
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter table public.trainers
  add column if not exists featured_rank integer;

create unique index if not exists trainers_featured_rank_unique
  on public.trainers(featured_rank)
  where featured_rank is not null;

create table if not exists public.gym_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  requester_name text,
  requester_phone text,
  requester_email text,
  gym_name text not null,
  naver_map_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.gym_requests enable row level security;

drop trigger if exists gym_requests_touch on public.gym_requests;
create trigger gym_requests_touch before update on public.gym_requests
  for each row execute function public.touch_updated_at();

drop policy if exists "gym_requests_insert_authenticated" on public.gym_requests;
create policy "gym_requests_insert_authenticated" on public.gym_requests
  for insert to authenticated
  with check (user_id = auth.uid() or user_id is null);

drop policy if exists "gym_requests_select_own_or_admin" on public.gym_requests;
create policy "gym_requests_select_own_or_admin" on public.gym_requests
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "gym_requests_admin_write" on public.gym_requests;
create policy "gym_requests_admin_write" on public.gym_requests
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- gyms/app_ads only had public-read policies — give the admin write access.
drop policy if exists "gyms_admin_write" on public.gyms;
create policy "gyms_admin_write" on public.gyms
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "app_ads_admin_write" on public.app_ads;
create policy "app_ads_admin_write" on public.app_ads
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "app_ads_admin_select_all" on public.app_ads;
create policy "app_ads_admin_select_all" on public.app_ads
  for select to authenticated
  using (public.is_admin());

drop policy if exists "trainers_admin_write" on public.trainers;
create policy "trainers_admin_write" on public.trainers
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

select pg_notify('pgrst', 'reload schema');

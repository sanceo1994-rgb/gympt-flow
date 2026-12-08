create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.announcements
  add column if not exists updated_at timestamptz not null default now();

alter table public.announcements enable row level security;

with ranked as (
  select
    id,
    row_number() over (
      partition by trainer_id
      order by created_at desc, id
    ) as rn
  from public.announcements
)
delete from public.announcements
where id in (select id from ranked where rn > 1);

create unique index if not exists announcements_trainer_id_key
  on public.announcements(trainer_id);

drop policy if exists "announcements_select_all" on public.announcements;
create policy "announcements_select_all"
  on public.announcements
  for select
  using (true);

drop policy if exists "announcements_insert_own" on public.announcements;
create policy "announcements_insert_own"
  on public.announcements
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.trainers t
      where t.id = trainer_id
        and t.user_id = auth.uid()
    )
  );

drop policy if exists "announcements_update_own" on public.announcements;
create policy "announcements_update_own"
  on public.announcements
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.trainers t
      where t.id = trainer_id
        and t.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.trainers t
      where t.id = trainer_id
        and t.user_id = auth.uid()
    )
  );

drop policy if exists "announcements_delete_own" on public.announcements;
create policy "announcements_delete_own"
  on public.announcements
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.trainers t
      where t.id = trainer_id
        and t.user_id = auth.uid()
    )
  );

drop trigger if exists announcements_touch on public.announcements;
create trigger announcements_touch
  before update on public.announcements
  for each row execute function public.touch_updated_at();

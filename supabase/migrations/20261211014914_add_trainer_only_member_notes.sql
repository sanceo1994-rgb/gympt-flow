-- A note about each member that only their trainer can read. It helps tell
-- members with the same name apart. student_rosters.memo was readable by the
-- member themself, so the free text moves here and memo keeps only the
-- [PT]/[OT] tag that is_ot_member() reads.

create table if not exists public.member_notes (
  roster_id uuid primary key references public.student_rosters(id) on delete cascade,
  trainer_id uuid not null references public.trainers(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 200),
  updated_at timestamptz not null default now()
);

alter table public.member_notes enable row level security;

create policy member_notes_trainer_all on public.member_notes
  for all to authenticated
  using (exists (
    select 1 from public.trainers t
    where t.id = member_notes.trainer_id and t.user_id = auth.uid()
  ))
  with check (exists (
    select 1
    from public.trainers t
    join public.student_rosters r on r.trainer_id = t.id
    where t.id = member_notes.trainer_id
      and t.user_id = auth.uid()
      and r.id = member_notes.roster_id
  ));

revoke all on public.member_notes from anon;
grant select, insert, update, delete on public.member_notes to authenticated;

insert into public.member_notes (roster_id, trainer_id, note)
select r.id, r.trainer_id, left(btrim(regexp_replace(r.memo, '^\s*\[(OT|PT)\]\s*', '', 'i')), 200)
from public.student_rosters r
where btrim(regexp_replace(coalesce(r.memo, ''), '^\s*\[(OT|PT)\]\s*', '', 'i')) <> ''
on conflict (roster_id) do nothing;

update public.student_rosters
set memo = coalesce(upper(substring(memo from '^\s*(\[(?:OT|PT)\])')), '')
where memo is not null
  and btrim(regexp_replace(memo, '^\s*\[(OT|PT)\]\s*', '', 'i')) <> '';

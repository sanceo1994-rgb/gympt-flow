-- Links a trainer's free-text gym name to the gyms directory row, so the
-- trainer's "소속" can deep-link to its Naver Map page. Best-effort backfill
-- for existing trainers by exact name match; new signups set this directly
-- via the gym search picker.
alter table public.trainers
  add column if not exists gym_id uuid references public.gyms(id) on delete set null;

create index if not exists trainers_gym_id_idx on public.trainers(gym_id);

-- Only auto-link when the name is unambiguous (exactly one gym with that
-- name) — multiple branches sharing a name would make the match a guess.
update public.trainers t
set gym_id = g.id
from public.gyms g
where t.gym_id is null
  and t.gym is not null
  and g.name = t.gym
  and (select count(*) from public.gyms g2 where g2.name = t.gym) = 1;

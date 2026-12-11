create or replace function public.get_my_roster_member_names()
returns table(roster_id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, p.display_name
  from public.student_rosters r
  join public.trainers t on t.id = r.trainer_id
  join public.profiles p on p.id = r.student_user_id
  where t.user_id = auth.uid()
    and nullif(btrim(p.display_name), '') is not null;
$$;

revoke execute on function public.get_my_roster_member_names() from public, anon;
grant execute on function public.get_my_roster_member_names() to authenticated;

-- Public lookup for the invite page (/invite/<code>): who sent the invite.
-- Returns only what the trainer's public page already shows (name, gym,
-- photo), and only for an active code. Anyone with the link may call it.
create or replace function public.get_referral_invite(p_code text)
returns table (code text, trainer_name text, gym text, avatar_url text)
language sql
stable
security definer
set search_path = public
as $$
  select c.code, t.name, t.gym, t.avatar_url
  from public.trainer_referral_codes c
  join public.trainers t on t.id = c.trainer_id
  where upper(c.code) = upper(trim(coalesce(p_code, '')))
    and c.is_active
  limit 1;
$$;

revoke all on function public.get_referral_invite(text) from public;
grant execute on function public.get_referral_invite(text) to anon, authenticated;

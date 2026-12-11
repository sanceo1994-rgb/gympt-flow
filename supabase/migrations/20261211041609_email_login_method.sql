-- Tells the email login screen how an address signs in, so a member who joined
-- with Kakao is sent back to the Kakao button instead of a password prompt
-- (they have no password) or a second signup (which would create a second,
-- disconnected account).
--
-- 'password' : an account with this login email that has a password
-- 'kakao'    : a Kakao account whose login email or contact email
--              (profiles.email, typed during Kakao signup) is this address
-- null       : no account; the screen starts email signup
--
-- Reveals no more than email_exists already does, plus the sign-in method.

create or replace function public.email_login_method(check_email text)
returns text
language sql
stable
security definer
set search_path = public, auth
as $$
  with target as (select lower(trim(check_email)) as e),
  kakao_users as (
    select u.id, lower(u.email) as login_email
    from auth.users u
    where u.raw_user_meta_data ->> 'provider' = 'kakao'
       or coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'kakao'
  )
  select case
    when exists (
      select 1 from auth.users u, target t
      where lower(u.email) = t.e
        and coalesce(u.encrypted_password, '') <> ''
    ) then 'password'
    when exists (select 1 from kakao_users k, target t where k.login_email = t.e)
      or exists (
        select 1 from kakao_users k
        join public.profiles p on p.id = k.id, target t
        where lower(trim(p.email)) = t.e
      ) then 'kakao'
    when exists (select 1 from auth.users u, target t where lower(u.email) = t.e)
      then 'password'
    else null
  end;
$$;

revoke all on function public.email_login_method(text) from public;
grant execute on function public.email_login_method(text) to anon, authenticated;

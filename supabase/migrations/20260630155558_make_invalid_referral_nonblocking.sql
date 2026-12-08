create or replace function public.record_trainer_referral_unchecked(p_code text, p_referred_user_id uuid)
returns public.trainer_referrals
language plpgsql
security definer
set search_path = public
as $$
declare
  normalized_code text := upper(trim(coalesce(p_code, '')));
  code_row public.trainer_referral_codes%rowtype;
  referred_trainer public.trainers%rowtype;
  referral_row public.trainer_referrals%rowtype;
begin
  if p_referred_user_id is null or normalized_code = '' then
    return null;
  end if;

  select * into code_row
  from public.trainer_referral_codes
  where upper(code) = normalized_code
    and is_active = true;

  if not found then
    return null;
  end if;

  select * into referred_trainer
  from public.trainers
  where user_id = p_referred_user_id;

  if found and referred_trainer.id = code_row.trainer_id then
    return null;
  end if;

  insert into public.trainer_referrals (
    referral_code_id,
    referrer_trainer_id,
    referred_user_id,
    referred_trainer_id,
    status
  )
  values (
    code_row.id,
    code_row.trainer_id,
    p_referred_user_id,
    case when found then referred_trainer.id else null end,
    case when found then 'signed_up' else 'pending_signup' end
  )
  on conflict (referred_user_id) do update set
    referred_trainer_id = coalesce(excluded.referred_trainer_id, public.trainer_referrals.referred_trainer_id),
    status = case
      when public.trainer_referrals.status = 'pending_signup' and excluded.referred_trainer_id is not null
        then 'signed_up'
      else public.trainer_referrals.status
    end,
    updated_at = now()
  returning * into referral_row;

  return referral_row;
end;
$$;

revoke execute on function public.record_trainer_referral_unchecked(text, uuid) from public, anon, authenticated;

select pg_notify('pgrst', 'reload schema');

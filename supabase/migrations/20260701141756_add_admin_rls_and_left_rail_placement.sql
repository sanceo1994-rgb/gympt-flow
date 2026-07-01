-- Admin can read all user_roles (for student count in metrics)
drop policy if exists "user_roles_admin_select" on public.user_roles;
create policy "user_roles_admin_select" on public.user_roles
  for select to authenticated
  using (public.is_admin());

-- Admin can read all student_rosters (for per-trainer student counts)
drop policy if exists "student_rosters_admin_select" on public.student_rosters;
create policy "student_rosters_admin_select" on public.student_rosters
  for select to authenticated
  using (public.is_admin());

-- Admin can read all trainer_referrals
drop policy if exists "trainer_referrals_admin_select" on public.trainer_referrals;
create policy "trainer_referrals_admin_select" on public.trainer_referrals
  for select to authenticated
  using (public.is_admin());

-- Admin can read all trainer_subscriptions (for paid metrics)
drop policy if exists "trainer_subscriptions_admin_select" on public.trainer_subscriptions;
create policy "trainer_subscriptions_admin_select" on public.trainer_subscriptions
  for select to authenticated
  using (public.is_admin());

-- Admin can read all trainer_billing_events
drop policy if exists "trainer_billing_events_admin_select" on public.trainer_billing_events;
create policy "trainer_billing_events_admin_select" on public.trainer_billing_events
  for select to authenticated
  using (public.is_admin());

select pg_notify('pgrst', 'reload schema');

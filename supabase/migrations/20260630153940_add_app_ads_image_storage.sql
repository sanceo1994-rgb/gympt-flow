alter table public.app_ads
  add column if not exists image_url text;

insert into storage.buckets (id, name, public)
values ('ad-images', 'ad-images', true)
on conflict (id) do nothing;

drop policy if exists "ad_images_public_read" on storage.objects;
create policy "ad_images_public_read" on storage.objects
  for select to public
  using (bucket_id = 'ad-images');

drop policy if exists "ad_images_admin_write" on storage.objects;
create policy "ad_images_admin_write" on storage.objects
  for all to authenticated
  using (bucket_id = 'ad-images' and public.is_admin())
  with check (bucket_id = 'ad-images' and public.is_admin());

select pg_notify('pgrst', 'reload schema');

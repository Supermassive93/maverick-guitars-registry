-- Member photos are uploaded to a PRIVATE bucket and only copied to the public one when an admin approves the guitar.
-- Policies make the database the lock (not just the upload route). ROLLBACK: drop the policies below; delete from storage.buckets where id='pending-images';
-- alter table guitars drop column primary_thumb_url; alter table guitar_photos drop column thumb_url;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pending-images', 'pending-images', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy "pending images: member adds to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'pending-images' and (storage.foldername(name))[1] = (select auth.uid())::text
              and public.account_allows('upload') and public.site_flag('submissions_open'));
create policy "pending images: member reads own folder" on storage.objects for select to authenticated
  using (bucket_id = 'pending-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "pending images: member deletes own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'pending-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "pending images: super admin all" on storage.objects for all to authenticated
  using (bucket_id = 'pending-images' and public.is_super_admin()) with check (bucket_id = 'pending-images' and public.is_super_admin());
create policy "site images: super admin writes" on storage.objects for all to authenticated
  using (bucket_id = 'site-images' and public.is_super_admin()) with check (bucket_id = 'site-images' and public.is_super_admin());

alter table public.guitars add column if not exists primary_thumb_url text;
alter table public.guitar_photos add column if not exists thumb_url text;
grant select (primary_thumb_url) on public.guitars to anon, authenticated;

-- Public bucket for site-owned images (archive scans, thumbnails). Public READ only through object URLs; no insert/update/delete
-- policies exist, so only the service role (server scripts) can write. ROLLBACK: delete from storage.buckets where id='site-images'; alter table public.source_material_images drop column thumb_url;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-images', 'site-images', true, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

alter table public.source_material_images add column if not exists thumb_url text;
comment on column public.source_material_images.thumb_url is 'Reduced-resolution tile image (960px wide, never upscaled). Tiles use this; image_url is the full image shown on click.';

-- Archive screenshots include a few PNGs; keep originals byte-for-byte. Keep the old ImgBB address for rollback.
-- ROLLBACK: update storage.buckets set allowed_mime_types=array['image/jpeg'] where id='site-images'; alter table public.source_material_images drop column image_url_legacy;
update storage.buckets set allowed_mime_types = array['image/jpeg','image/png'] where id = 'site-images';
alter table public.source_material_images add column if not exists image_url_legacy text;

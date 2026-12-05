-- Make the admin site switches real: the DATABASE enforces them, the pages only mirror them.
-- Also: public guitar inserts closed (form unfinished; re-open via a server route later) and Pending guitars hidden.
--
-- ROLLBACK (old rules):
--   create policy "Anyone can submit a guitar" on guitars for insert to public with check (status = 'Pending');
--   create policy "guitar_photos insert on pending guitar" on guitar_photos for insert to public with check (exists (select 1 from guitars g where g.id = guitar_photos.guitar_id and g.status = 'Pending'));
--   (same shape for guitar_field_flags, guitar_parts, spec_suggestions, each on its own guitar_id)
--   create policy "aftermarket_parts submit" on aftermarket_parts for insert to public with check (status = 'unverified');
--   create policy "Anyone can submit a contribution" on contributions for insert to public with check (true);
--   drop policy "Public read approved and prepopulated guitars" on guitars;
--   create policy "Public read approved pending and prepopulated guitars" on guitars for select to public using (status = any (array['Approved','Pending','Pre-populated']));
--   drop policy "Published articles readable when community open" on articles;
--   create policy "Published articles are publicly readable" on articles for select to public using (is_published = true);

-- One place that reads the switches. Fails CLOSED if the row is missing. SECURITY INVOKER: site_settings is publicly readable.
create or replace function public.site_flag(flag text)
returns boolean
language sql
stable
set search_path to 'public'
as $$
  select coalesce((
    select case flag
      when 'submissions_open'   then submissions_open
      when 'registration_open'  then registration_open
      when 'contributions_open' then contributions_open
      when 'support_open'       then support_open
      when 'community_open'     then community_open
      else false
    end
    from site_settings limit 1
  ), false);
$$;

-- Guitar submissions: admin-only at the database until the server submission route exists
drop policy if exists "Anyone can submit a guitar" on public.guitars;
create policy "Super admin inserts guitars" on public.guitars for insert to public with check (public.is_super_admin());

drop policy if exists "guitar_photos insert on pending guitar" on public.guitar_photos;
drop policy if exists "guitar_field_flags insert on pending guitar" on public.guitar_field_flags;
drop policy if exists "guitar_parts insert on pending guitar" on public.guitar_parts;
drop policy if exists "spec_suggestions insert on pending guitar" on public.spec_suggestions;
drop policy if exists "aftermarket_parts submit" on public.aftermarket_parts;

-- Contributions: obey the contributions switch (admin always allowed)
drop policy if exists "Anyone can submit a contribution" on public.contributions;
create policy "Contributions insert when open" on public.contributions for insert to public
  with check (public.is_super_admin() or public.site_flag('contributions_open'));

-- Articles: only readable publicly while the community switch is on
drop policy if exists "Published articles are publicly readable" on public.articles;
create policy "Published articles readable when community open" on public.articles for select to public
  using (is_published = true and (public.site_flag('community_open') or public.is_super_admin()));

-- Pending guitars are NOT public: only admin, or the owner (existing own-guitars rule), see them
drop policy if exists "Public read approved pending and prepopulated guitars" on public.guitars;
create policy "Public read approved and prepopulated guitars" on public.guitars for select to public
  using (status = any (array['Approved'::text, 'Pre-populated'::text]));

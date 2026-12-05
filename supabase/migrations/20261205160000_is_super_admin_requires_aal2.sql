-- Admin powers now require BOTH the super_admin role AND a session that passed 2FA (aal2).
-- Rollback (restores role-only check):
--   create or replace function public.is_super_admin() returns boolean language sql stable security definer
--   set search_path to 'public' as $$ select exists (select 1 from profiles where id = auth.uid() and role = 'super_admin'); $$;
create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and exists (select 1 from profiles where id = auth.uid() and role = 'super_admin');
$$;

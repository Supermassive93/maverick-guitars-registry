-- New admin switch: publish /privacy and /terms (default OFF = hidden from the public; super admin can preview).
-- ROLLBACK: alter table public.site_settings drop column legal_open;  (and restore site_flag without the 'legal_open' case)
alter table public.site_settings add column if not exists legal_open boolean not null default false;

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
      when 'legal_open'         then legal_open
      else false
    end
    from site_settings limit 1
  ), false);
$$;

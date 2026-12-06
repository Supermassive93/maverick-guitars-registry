-- New admin switch for the Help page (default OFF). ROLLBACK: alter table public.site_settings drop column help_open;
-- (and restore site_flag without the 'help_open' case)
alter table public.site_settings add column if not exists help_open boolean not null default false;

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
      when 'contact_open'       then contact_open
      when 'about_open'         then about_open
      when 'help_open'          then help_open
      else false
    end
    from site_settings limit 1
  ), false);
$$;

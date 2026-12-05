-- Data minimisation, step A (additive). Policy: never store a submitter's email on a guitar
-- (accounts are required to submit; the email lives only in Supabase Auth).
-- ROLLBACK: drop trigger guitars_never_store_email on public.guitars; drop function public.guitars_never_store_email();
--           drop function public.admin_guitar_private(uuid[]);   (cleared emails cannot be restored)

update public.guitars set submitter_email = null where submitter_email is not null;

create or replace function public.guitars_never_store_email()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  new.submitter_email := null;
  return new;
end;
$$;

drop trigger if exists guitars_never_store_email on public.guitars;
create trigger guitars_never_store_email
  before insert or update on public.guitars
  for each row execute function public.guitars_never_store_email();

-- Admin-only read of private fields; returns nothing unless the caller is a super admin on a 2FA session
create or replace function public.admin_guitar_private(guitar_ids uuid[])
returns table (id uuid, admin_notes text)
language sql
stable
security definer
set search_path to 'public'
as $$
  select g.id, g.admin_notes from public.guitars g
  where g.id = any(guitar_ids) and public.is_super_admin();
$$;

revoke execute on function public.admin_guitar_private(uuid[]) from public, anon;
grant execute on function public.admin_guitar_private(uuid[]) to authenticated;

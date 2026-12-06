-- Account controls step 1 (applied 2026-12-06 as version 20261206100939): schema only.
-- Rollback: drop the new tables/function/columns; restore grant update on public.profiles to authenticated.

-- 1. Account status and per-function locks on profiles ------------------------------------
alter table public.profiles
  add column account_status text not null default 'active'
    check (account_status in ('active','suspended','banned')),
  add column can_submit     boolean not null default true,
  add column can_contribute boolean not null default true,
  add column can_upload     boolean not null default true,
  add column is_system      boolean not null default false,
  add column deletion_scheduled_for timestamptz,
  add column deletion_initiated_by  text check (deletion_initiated_by in ('self','admin'));

-- Members must NOT be able to edit these themselves. The old policy allowed UPDATE on every column
-- (role was only protected by a trigger). Switch to an explicit column allow-list.
revoke update on public.profiles from anon, authenticated;
revoke insert on public.profiles from anon, authenticated;     -- profiles are created by the sign-up trigger only
grant  update (username) on public.profiles to authenticated;   -- CHECK the app only ever updates username

-- 2. Audit tags on content that outlives an account ---------------------------------------
alter table public.guitars
  add column detached_reason text check (detached_reason in ('gdpr_erasure','admin_enforced')),
  add column detached_at timestamptz;
alter table public.aftermarket_parts
  add column detached_reason text check (detached_reason in ('gdpr_erasure','admin_enforced')),
  add column detached_at timestamptz;
-- (contributions has no user_id yet: handled in the contributions-via-profile work)
-- guitars.detached_* are NOT in GUITAR_PUBLIC_COLUMNS until deliberately granted.

-- 3. Erasure sentinel: a locked account that owns erased content ---------------------------
-- No password, banned forever, never signs in. Fixed id so code can reference it.
insert into auth.users (instance_id, id, aud, role, email, banned_until, created_at, updated_at)
values ('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-00000000dead',
        'authenticated','authenticated','gdpr-erasure@system.invalid','infinity', now(), now())
on conflict (id) do nothing;
insert into public.profiles (id, username, role, is_system, account_status, can_submit, can_contribute, can_upload)
values ('00000000-0000-0000-0000-00000000dead','gdpr-erasure','user',true,'banned',false,false,false)
-- MUST be an upsert: the handle_new_user() trigger already created a default (active, unlocked) profile
-- the moment the auth row was inserted; "do nothing" would leave the sentinel unlocked.
on conflict (id) do update set username='gdpr-erasure', role='user', is_system=true,
  account_status='banned', can_submit=false, can_contribute=false, can_upload=false;

-- 4. Admin action log ----------------------------------------------------------------------
create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  admin_id uuid references auth.users(id) on delete set null,
  action text not null check (action in
    ('suspend','unsuspend','ban','unban','set_restrictions','schedule_deletion','cancel_deletion','purge_now')),
  target_user_id uuid,               -- deliberately no FK; replaced by the sentinel id on erasure
  reason_code text not null check (reason_code in
    ('user_requested_gdpr','enforced_after_ban','enforced_rules_violation','other')),
  note text not null check (length(btrim(note)) > 0),   -- mandatory free text
  note_redacted_at timestamptz
);
alter table public.admin_actions enable row level security;
create policy "super admin reads admin_actions" on public.admin_actions for select using (public.is_super_admin());
create policy "super admin writes admin_actions" on public.admin_actions for insert with check (public.is_super_admin());
-- no update/delete policy: the log is append-only (redaction happens inside the erasure function)

-- 5. Reserved usernames (keyed hash computed by the server; the key never lives in the DB) --
create table public.reserved_usernames (
  name_hash text primary key,
  reserved_at timestamptz not null default now()
);
alter table public.reserved_usernames enable row level security;   -- no policies: service role / definer functions only

-- 6. Anonymous deletion-reason counters (not linked to any user) ---------------------------
create table public.deletion_reason_counts (
  reason text primary key check (reason in ('sold_guitar','privacy_request','not_using','other','no_answer')),
  total integer not null default 0
);
alter table public.deletion_reason_counts enable row level security;

-- 7. Enforcement helper, same pattern as site_flag(). Fails closed; sentinel/banned = false -----
create or replace function public.account_allows(fn text)
returns boolean language sql stable security invoker set search_path = public as $$
  select coalesce((
    select p.account_status <> 'banned'
       and case fn when 'submit' then p.can_submit and p.account_status = 'active'
                   when 'contribute' then p.can_contribute and p.account_status = 'active'
                   when 'upload' then p.can_upload and p.account_status = 'active'
                   else false end
    from profiles p where p.id = auth.uid()
  ), false);
$$;
-- Step 2 wires this into RLS (e.g. contributions insert) and the server routes. guitars insert is admin-only today.

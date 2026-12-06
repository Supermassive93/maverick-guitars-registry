-- Account deletion (step 3a): request/confirm/cancel (members), schedule/cancel/purge (super admin), and the
-- internal erase routine. See docs-private notes. Nothing here is scheduled yet (cron is a later migration).
-- Rollback: drop the functions and public.deletion_requests.
--
-- Design: the 7-day clock lives in profiles.deletion_scheduled_for. A member's request is two-step (request ->
-- emailed single-use token -> confirm). The reserved-username hash is a keyed HMAC computed by the web app
-- (the key never lives in the database) and handed in when a deletion is requested/scheduled.
-- erase_account() is internal: reassign content to the erasure sentinel + tag it, redact audit-log notes,
-- reserve the username hash, count the (anonymous) reason, then delete the auth user (cascades the profile).

create table public.deletion_requests (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  token_hash text,
  token_expires_at timestamptz,
  username_hash text,
  reason text check (reason in ('sold_guitar','privacy_request','not_using','other','no_answer')),
  initiated_by text not null check (initiated_by in ('self','admin')),
  created_at timestamptz not null default now()
);
alter table public.deletion_requests enable row level security;   -- no policies: definer functions only
revoke all on public.deletion_requests from anon, authenticated;

-- ---------- internal ----------------------------------------------------------------------------
create or replace function public.erase_account(p_target uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
declare
  sentinel constant uuid := '00000000-0000-0000-0000-00000000dead';
  r deletion_requests%rowtype;
  tag text;
begin
  select * into r from deletion_requests where user_id = p_target;
  if not found or r.username_hash is null then raise exception 'no username hash recorded; refusing to erase'; end if;
  if exists (select 1 from profiles where id = p_target and (is_system or role = 'super_admin')) then
    raise exception 'this account cannot be erased';
  end if;
  tag := case when r.initiated_by = 'self' then 'gdpr_erasure' else 'admin_enforced' end;

  insert into reserved_usernames (name_hash) values (r.username_hash) on conflict do nothing;

  if r.initiated_by = 'self' then
    insert into deletion_reason_counts (reason, total) values (coalesce(r.reason, 'no_answer'), 1)
    on conflict (reason) do update set total = deletion_reason_counts.total + 1;
  end if;

  update guitars set user_id = sentinel, registered_by = 'Anonymous (account erased)',
                     detached_reason = tag, detached_at = now()
   where user_id = p_target;
  update aftermarket_parts set created_by = sentinel, detached_reason = tag, detached_at = now()
   where created_by = p_target;

  -- audit log: keep who/what/when/reason code, drop the free text, unlink from the person
  update admin_actions set note = '[redacted]', note_redacted_at = now(), target_user_id = sentinel
   where target_user_id = p_target;

  delete from auth.users where id = p_target;   -- cascades profile, deletion_requests, sessions, 2FA factors
end $$;
revoke all on function public.erase_account(uuid) from public, anon, authenticated;

create or replace function public.run_due_deletions()
returns integer language plpgsql security definer set search_path = public, auth as $$
declare t uuid; n integer := 0;
begin
  for t in select id from profiles where deletion_scheduled_for is not null and deletion_scheduled_for <= now() loop
    begin
      perform erase_account(t);
      n := n + 1;
    exception when others then
      raise warning 'deletion of % failed: %', t, sqlerrm;   -- leave it scheduled; retried next run
    end;
  end loop;
  return n;
end $$;
revoke all on function public.run_due_deletions() from public, anon, authenticated;

-- ---------- member self-service ------------------------------------------------------------------
-- Step 1: returns a one-time token the server emails to the member. Not scheduled until confirmed.
create or replace function public.request_account_deletion(p_username_hash text, p_reason text default null)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare me profiles%rowtype; tok text;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into me from profiles where id = auth.uid();
  if not found or me.is_system or me.role = 'super_admin' then raise exception 'this account cannot be deleted here'; end if;
  if me.account_status = 'banned' then raise exception 'please contact us to request deletion'; end if;
  if me.deletion_scheduled_for is not null then raise exception 'a deletion is already scheduled'; end if;
  if p_username_hash is null or length(p_username_hash) < 32 then raise exception 'missing username hash'; end if;
  if p_reason is not null and p_reason not in ('sold_guitar','privacy_request','not_using','other','no_answer') then
    raise exception 'invalid reason';
  end if;

  tok := encode(gen_random_bytes(32), 'hex');
  insert into deletion_requests (user_id, token_hash, token_expires_at, username_hash, reason, initiated_by)
  values (auth.uid(), encode(digest(tok, 'sha256'), 'hex'), now() + interval '24 hours', p_username_hash, p_reason, 'self')
  on conflict (user_id) do update set token_hash = excluded.token_hash, token_expires_at = excluded.token_expires_at,
    username_hash = excluded.username_hash, reason = excluded.reason, initiated_by = 'self', created_at = now();
  return tok;
end $$;

-- Step 2: the member (signed in) presents the emailed token; this starts the 7-day grace period.
create or replace function public.confirm_account_deletion(p_token text)
returns timestamptz language plpgsql security definer set search_path = public, extensions as $$
declare r deletion_requests%rowtype; due timestamptz;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into r from deletion_requests where user_id = auth.uid() and initiated_by = 'self';
  if not found or r.token_hash is null or r.token_expires_at < now()
     or r.token_hash <> encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') then
    raise exception 'this confirmation link is invalid or has expired';
  end if;
  if exists (select 1 from profiles where id = auth.uid() and account_status = 'banned') then
    raise exception 'please contact us to request deletion';
  end if;
  due := now() + interval '7 days';
  update profiles set deletion_scheduled_for = due, deletion_initiated_by = 'self' where id = auth.uid();
  update deletion_requests set token_hash = null, token_expires_at = null where user_id = auth.uid();
  return due;
end $$;

-- Members can cancel their OWN self-initiated deletion (admin-initiated ones are appealed via contact).
create or replace function public.cancel_account_deletion()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if exists (select 1 from profiles where id = auth.uid() and deletion_initiated_by = 'admin') then
    raise exception 'this deletion was started by an administrator; please contact us to appeal';
  end if;
  update profiles set deletion_scheduled_for = null, deletion_initiated_by = null where id = auth.uid();
  delete from deletion_requests where user_id = auth.uid();
end $$;

-- ---------- super admin ------------------------------------------------------------------------
-- Starts the same 7-day window for a member; returns the member's email so the server can send the notice.
create or replace function public.admin_schedule_deletion(p_target uuid, p_username_hash text, p_reason text, p_note text)
returns text language plpgsql security definer set search_path = public, auth as $$
declare tgt profiles%rowtype; mail text;
begin
  if not public.is_super_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_note is null or btrim(p_note) = '' then raise exception 'a note is required'; end if;
  if p_target = auth.uid() then raise exception 'you cannot change your own account'; end if;
  if p_username_hash is null or length(p_username_hash) < 32 then raise exception 'missing username hash'; end if;
  select * into tgt from profiles where id = p_target;
  if not found then raise exception 'account not found'; end if;
  if tgt.is_system or tgt.role = 'super_admin' then raise exception 'this account cannot be moderated'; end if;
  if tgt.deletion_scheduled_for is not null then raise exception 'a deletion is already scheduled'; end if;

  update profiles set deletion_scheduled_for = now() + interval '7 days', deletion_initiated_by = 'admin' where id = p_target;
  insert into deletion_requests (user_id, username_hash, reason, initiated_by)
  values (p_target, p_username_hash, null, 'admin')
  on conflict (user_id) do update set token_hash = null, token_expires_at = null,
    username_hash = excluded.username_hash, reason = null, initiated_by = 'admin', created_at = now();
  insert into admin_actions (admin_id, action, target_user_id, reason_code, note)
  values (auth.uid(), 'schedule_deletion', p_target, p_reason, p_note);
  select email::text into mail from auth.users where id = p_target;
  return mail;
end $$;

create or replace function public.admin_cancel_deletion(p_target uuid, p_reason text, p_note text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_note is null or btrim(p_note) = '' then raise exception 'a note is required'; end if;
  if not exists (select 1 from profiles where id = p_target and deletion_scheduled_for is not null) then
    raise exception 'no deletion is scheduled for this account';
  end if;
  update profiles set deletion_scheduled_for = null, deletion_initiated_by = null where id = p_target;
  delete from deletion_requests where user_id = p_target;
  insert into admin_actions (admin_id, action, target_user_id, reason_code, note)
  values (auth.uid(), 'cancel_deletion', p_target, p_reason, p_note);
end $$;

-- Immediate purge: no notice, no grace. Needs a super admin whose session passed a TOTP check in the last
-- two minutes (a fresh code for every purge), a reason and a note.
create or replace function public.admin_purge_now(p_target uuid, p_username_hash text, p_reason text, p_note text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare tgt profiles%rowtype;
begin
  if not public.is_super_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) a
    where a ->> 'method' = 'totp' and (a ->> 'timestamp')::bigint > extract(epoch from now())::bigint - 120
  ) then raise exception 'a fresh two-factor code is required for an immediate purge'; end if;
  if p_note is null or btrim(p_note) = '' then raise exception 'a note is required'; end if;
  if p_target = auth.uid() then raise exception 'you cannot change your own account'; end if;
  if p_username_hash is null or length(p_username_hash) < 32 then raise exception 'missing username hash'; end if;
  select * into tgt from profiles where id = p_target;
  if not found then raise exception 'account not found'; end if;
  if tgt.is_system or tgt.role = 'super_admin' then raise exception 'this account cannot be moderated'; end if;

  insert into deletion_requests (user_id, username_hash, reason, initiated_by)
  values (p_target, p_username_hash, null, 'admin')
  on conflict (user_id) do update set username_hash = excluded.username_hash, initiated_by = 'admin', reason = null;
  insert into admin_actions (admin_id, action, target_user_id, reason_code, note)
  values (auth.uid(), 'purge_now', p_target, p_reason, p_note);
  perform erase_account(p_target);
end $$;

revoke execute on function public.request_account_deletion(text, text) from public, anon;
revoke execute on function public.confirm_account_deletion(text) from public, anon;
revoke execute on function public.cancel_account_deletion() from public, anon;
revoke execute on function public.admin_schedule_deletion(uuid, text, text, text) from public, anon;
revoke execute on function public.admin_cancel_deletion(uuid, text, text) from public, anon;
revoke execute on function public.admin_purge_now(uuid, text, text, text) from public, anon;
grant execute on function public.request_account_deletion(text, text) to authenticated;
grant execute on function public.confirm_account_deletion(text) to authenticated;
grant execute on function public.cancel_account_deletion() to authenticated;
grant execute on function public.admin_schedule_deletion(uuid, text, text, text) to authenticated;
grant execute on function public.admin_cancel_deletion(uuid, text, text) to authenticated;
grant execute on function public.admin_purge_now(uuid, text, text, text) to authenticated;

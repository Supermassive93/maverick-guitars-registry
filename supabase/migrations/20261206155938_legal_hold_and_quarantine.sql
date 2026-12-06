-- LEGAL HOLD / QUARANTINE (abuse runbook). While a hold exists: the account cannot be erased by anything (self, admin, purge, scheduled job,
-- or a cascade), a held guitar cannot be approved, rejected or deleted, and a banned/held member cannot delete their own pending photos.
-- Holds live in their own table that nobody can read directly (no grants, no policies); only the super-admin functions below touch it.
-- ROLLBACK: drop the new functions/trigger/policy changes, then drop table legal_holds; restore the previous versions of the functions in 20261206102637 and 20261206101158.
create table public.legal_holds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete restrict,
  guitar_id uuid references public.guitars(id) on delete restrict,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  check (user_id is not null or guitar_id is not null),
  unique (user_id),
  unique (guitar_id)
);
alter table public.legal_holds enable row level security;
revoke all on public.legal_holds from anon, authenticated;

alter table public.admin_actions drop constraint admin_actions_action_check;
alter table public.admin_actions add constraint admin_actions_action_check check (action = any (array[
  'suspend','unsuspend','ban','unban','set_restrictions','schedule_deletion','cancel_deletion','purge_now','legal_hold_on','legal_hold_off']));

create or replace function public.has_legal_hold(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$ select exists(select 1 from legal_holds where user_id = p_user) $$;
create or replace function public.guitar_on_hold(p_guitar uuid) returns boolean
language sql stable security definer set search_path = public as $$ select exists(select 1 from legal_holds where guitar_id = p_guitar) $$;
revoke execute on function public.has_legal_hold(uuid), public.guitar_on_hold(uuid) from public, anon, authenticated;

create or replace function public.my_pending_files_frozen() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select account_status = 'banned' from profiles where id = auth.uid()), true) or exists(select 1 from legal_holds where user_id = auth.uid())
$$;
revoke execute on function public.my_pending_files_frozen() from public, anon;
grant execute on function public.my_pending_files_frozen() to authenticated;

drop policy "pending images: member deletes own folder" on storage.objects;
create policy "pending images: member deletes own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'pending-images' and (storage.foldername(name))[1] = (select auth.uid())::text and not public.my_pending_files_frozen());

create or replace function public.block_status_change_on_hold() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and exists (select 1 from legal_holds where guitar_id = old.id) then
    raise exception 'this submission is under a legal hold: release the hold before approving or rejecting it';
  end if;
  return new;
end $$;
revoke execute on function public.block_status_change_on_hold() from public, anon, authenticated;
create trigger guitars_block_status_on_hold before update on public.guitars for each row execute function public.block_status_change_on_hold();

create or replace function public.erase_account(p_target uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
declare
  sentinel constant uuid := '00000000-0000-0000-0000-00000000dead';
  r deletion_requests%rowtype;
  tag text;
begin
  if exists (select 1 from legal_holds where user_id = p_target) then raise exception 'this account is under a legal hold and cannot be erased'; end if;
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

  update admin_actions set note = '[redacted]', note_redacted_at = now(), target_user_id = sentinel
   where target_user_id = p_target;

  delete from auth.users where id = p_target;
end $$;

create or replace function public.run_due_deletions() returns integer
language plpgsql security definer set search_path = public, auth as $$
declare t uuid; n integer := 0;
begin
  for t in select id from profiles where deletion_scheduled_for is not null and deletion_scheduled_for <= now()
                                       and not exists (select 1 from legal_holds h where h.user_id = profiles.id) loop
    begin
      perform erase_account(t);
      n := n + 1;
    exception when others then
      raise warning 'deletion of % failed: %', t, sqlerrm;
    end;
  end loop;
  return n;
end $$;

create or replace function public.request_account_deletion(p_username_hash text, p_reason text default null) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare me profiles%rowtype; tok text;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into me from profiles where id = auth.uid();
  if not found or me.is_system or me.role = 'super_admin' then raise exception 'this account cannot be deleted here'; end if;
  if me.account_status = 'banned' then raise exception 'please contact us to request deletion'; end if;
  if exists (select 1 from legal_holds where user_id = auth.uid()) then raise exception 'please contact us to request deletion'; end if;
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

create or replace function public.confirm_account_deletion(p_token text) returns timestamptz
language plpgsql security definer set search_path = public, extensions as $$
declare r deletion_requests%rowtype; due timestamptz;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  select * into r from deletion_requests where user_id = auth.uid() and initiated_by = 'self';
  if not found or r.token_hash is null or r.token_expires_at < now()
     or r.token_hash <> encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') then
    raise exception 'this confirmation link is invalid or has expired';
  end if;
  if exists (select 1 from profiles where id = auth.uid() and account_status = 'banned')
     or exists (select 1 from legal_holds where user_id = auth.uid()) then
    raise exception 'please contact us to request deletion';
  end if;
  due := now() + interval '7 days';
  update profiles set deletion_scheduled_for = due, deletion_initiated_by = 'self' where id = auth.uid();
  update deletion_requests set token_hash = null, token_expires_at = null where user_id = auth.uid();
  return due;
end $$;

create or replace function public.admin_schedule_deletion(p_target uuid, p_username_hash text, p_reason text, p_note text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare tgt profiles%rowtype; mail text;
begin
  if not public.is_super_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_note is null or btrim(p_note) = '' then raise exception 'a note is required'; end if;
  if p_target = auth.uid() then raise exception 'you cannot change your own account'; end if;
  if p_username_hash is null or length(p_username_hash) < 32 then raise exception 'missing username hash'; end if;
  select * into tgt from profiles where id = p_target;
  if not found then raise exception 'account not found'; end if;
  if tgt.is_system or tgt.role = 'super_admin' then raise exception 'this account cannot be moderated'; end if;
  if exists (select 1 from legal_holds where user_id = p_target) then raise exception 'this account is under a legal hold; release the hold first'; end if;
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

create or replace function public.admin_purge_now(p_target uuid, p_username_hash text, p_reason text, p_note text) returns void
language plpgsql security definer set search_path = public, auth as $$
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
  if exists (select 1 from legal_holds where user_id = p_target) then raise exception 'this account is under a legal hold; release the hold first'; end if;

  insert into deletion_requests (user_id, username_hash, reason, initiated_by)
  values (p_target, p_username_hash, null, 'admin')
  on conflict (user_id) do update set username_hash = excluded.username_hash, initiated_by = 'admin', reason = null;
  insert into admin_actions (admin_id, action, target_user_id, reason_code, note)
  values (auth.uid(), 'purge_now', p_target, p_reason, p_note);
  perform erase_account(p_target);
end $$;

create or replace function public.admin_quarantine(p_target uuid, p_guitar uuid, p_note text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare cur text; tgt_role text; tgt_sys boolean;
begin
  if not public.is_super_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_note is null or btrim(p_note) = '' then raise exception 'a note is required'; end if;
  if p_target is null and p_guitar is null then raise exception 'nothing to quarantine'; end if;
  if p_guitar is not null and not exists (select 1 from guitars where id = p_guitar) then raise exception 'guitar not found'; end if;
  if p_target is not null then
    if p_target = auth.uid() then raise exception 'you cannot change your own account'; end if;
    select account_status, role, is_system into cur, tgt_role, tgt_sys from profiles where id = p_target;
    if not found then raise exception 'account not found'; end if;
    if tgt_sys or tgt_role = 'super_admin' then raise exception 'this account cannot be moderated'; end if;
    if cur <> 'banned' then
      update profiles set account_status = 'banned' where id = p_target;
      update auth.users set banned_until = 'infinity' where id = p_target;
      delete from auth.sessions where user_id = p_target;
      insert into admin_actions (admin_id, action, target_user_id, reason_code, note)
      values (auth.uid(), 'ban', p_target, 'illegal_content', p_note);
    end if;
    update profiles set deletion_scheduled_for = null, deletion_initiated_by = null where id = p_target;
    delete from deletion_requests where user_id = p_target;
    insert into legal_holds (user_id, created_by) values (p_target, auth.uid()) on conflict (user_id) do nothing;
    insert into admin_actions (admin_id, action, target_user_id, reason_code, note)
    values (auth.uid(), 'legal_hold_on', p_target, 'illegal_content', p_note);
  end if;
  if p_guitar is not null then
    insert into legal_holds (guitar_id, created_by) values (p_guitar, auth.uid()) on conflict (guitar_id) do nothing;
    if p_target is null then
      insert into admin_actions (admin_id, action, target_user_id, reason_code, note)
      values (auth.uid(), 'legal_hold_on', null, 'illegal_content', p_note);
    end if;
  end if;
end $$;

create or replace function public.admin_release_hold(p_target uuid, p_guitar uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_note is null or btrim(p_note) = '' then raise exception 'a note is required'; end if;
  if p_target is not null then delete from legal_holds where user_id = p_target; end if;
  if p_guitar is not null then delete from legal_holds where guitar_id = p_guitar; end if;
  insert into admin_actions (admin_id, action, target_user_id, reason_code, note)
  values (auth.uid(), 'legal_hold_off', p_target, 'other', p_note);
end $$;

create or replace function public.admin_list_holds() returns table(user_id uuid, guitar_id uuid, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  return query select h.user_id, h.guitar_id, h.created_at from legal_holds h order by h.created_at desc;
end $$;

revoke execute on function public.admin_quarantine(uuid, uuid, text), public.admin_release_hold(uuid, uuid, text), public.admin_list_holds() from public, anon;
grant execute on function public.admin_quarantine(uuid, uuid, text), public.admin_release_hold(uuid, uuid, text), public.admin_list_holds() to authenticated;

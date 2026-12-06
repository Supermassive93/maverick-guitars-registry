-- Account controls step 2: admin-only functions to list accounts, suspend/ban/unban, and set per-function locks.
-- Every function checks is_super_admin() (super_admin role AND a 2FA/aal2 session) inside, writes an
-- admin_actions row (mandatory reason + note) in the same transaction, and refuses to act on yourself,
-- another super admin, or the system (erasure) account. Members cannot execute these meaningfully.
-- Rollback: drop the four functions; restore the previous admin_actions_reason_code_check.

alter table public.admin_actions drop constraint admin_actions_reason_code_check;
alter table public.admin_actions add constraint admin_actions_reason_code_check check (reason_code in (
  'user_requested_gdpr','enforced_after_ban','enforced_rules_violation',
  'rules_violation','spam_or_abuse','illegal_content','impersonation','appeal_upheld','other'));

create or replace function public.admin_list_accounts(p_search text default null)
returns table (id uuid, username text, email text, role text, account_status text,
               can_submit boolean, can_contribute boolean, can_upload boolean,
               deletion_scheduled_for timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.is_super_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  return query
    select p.id, p.username, u.email::text, p.role, p.account_status, p.can_submit, p.can_contribute, p.can_upload,
           p.deletion_scheduled_for, p.created_at
    from profiles p join auth.users u on u.id = p.id
    where not p.is_system
      and (p_search is null or btrim(p_search) = ''
           or p.username ilike '%' || btrim(p_search) || '%' or u.email ilike '%' || btrim(p_search) || '%')
    order by p.created_at desc limit 200;
end $$;

create or replace function public.admin_set_account_status(p_target uuid, p_status text, p_reason text, p_note text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare cur text; tgt_role text; tgt_sys boolean; act text;
begin
  if not public.is_super_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_status not in ('active','suspended','banned') then raise exception 'invalid status'; end if;
  if p_note is null or btrim(p_note) = '' then raise exception 'a note is required'; end if;
  if p_target = auth.uid() then raise exception 'you cannot change your own account'; end if;
  select account_status, role, is_system into cur, tgt_role, tgt_sys from profiles where id = p_target;
  if not found then raise exception 'account not found'; end if;
  if tgt_sys or tgt_role = 'super_admin' then raise exception 'this account cannot be moderated'; end if;
  if cur = p_status then raise exception 'account is already %', p_status; end if;

  act := case when p_status = 'banned' then 'ban'
              when cur = 'banned' then 'unban'
              when p_status = 'suspended' then 'suspend'
              else 'unsuspend' end;

  update profiles set account_status = p_status where id = p_target;
  if p_status = 'banned' then
    -- ban = cannot sign in; end every existing session now
    update auth.users set banned_until = 'infinity' where id = p_target;
    delete from auth.sessions where user_id = p_target;
  elsif cur = 'banned' then
    update auth.users set banned_until = null where id = p_target;
  end if;
  insert into admin_actions (admin_id, action, target_user_id, reason_code, note)
  values (auth.uid(), act, p_target, p_reason, p_note);
end $$;

create or replace function public.admin_set_restrictions(p_target uuid, p_can_submit boolean, p_can_contribute boolean,
                                                         p_can_upload boolean, p_reason text, p_note text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare tgt_role text; tgt_sys boolean;
begin
  if not public.is_super_admin() then raise exception 'not authorised' using errcode = '42501'; end if;
  if p_note is null or btrim(p_note) = '' then raise exception 'a note is required'; end if;
  if p_target = auth.uid() then raise exception 'you cannot change your own account'; end if;
  select role, is_system into tgt_role, tgt_sys from profiles where id = p_target;
  if not found then raise exception 'account not found'; end if;
  if tgt_sys or tgt_role = 'super_admin' then raise exception 'this account cannot be moderated'; end if;
  update profiles set can_submit = p_can_submit, can_contribute = p_can_contribute, can_upload = p_can_upload
   where id = p_target;
  insert into admin_actions (admin_id, action, target_user_id, reason_code, note)
  values (auth.uid(), 'set_restrictions', p_target, p_reason, p_note);
end $$;

-- Only signed-in users can call these (and each re-checks super admin + 2FA); never anon.
revoke execute on function public.admin_list_accounts(text) from public, anon;
revoke execute on function public.admin_set_account_status(uuid, text, text, text) from public, anon;
revoke execute on function public.admin_set_restrictions(uuid, boolean, boolean, boolean, text, text) from public, anon;
grant  execute on function public.admin_list_accounts(text) to authenticated;
grant  execute on function public.admin_set_account_status(uuid, text, text, text) to authenticated;
grant  execute on function public.admin_set_restrictions(uuid, boolean, boolean, boolean, text, text) to authenticated;

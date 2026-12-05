-- Public API hygiene for database functions.
--  * Maintenance functions: visitors (anon) may not call them. Logged-in roles keep EXECUTE because the
--    approval trigger (SECURITY INVOKER) calls populate_serial_range as the approving admin; their writes are
--    still blocked by RLS for anyone who is not a 2FA super admin.
--  * Trigger functions: nobody needs EXECUTE (triggers keep firing; Postgres checks EXECUTE only at CREATE TRIGGER).
--  * Pin search_path on functions that left it mutable.
-- Left alone on purpose: is_super_admin, site_flag (used by RLS), admin_guitar_private (authenticated, self-guarded).
-- ROLLBACK: grant execute on <function> to anon, authenticated;  (alter function ... reset search_path;)
revoke execute on function public.detect_generation_conflicts(uuid), public.populate_serial_range(uuid,text,text,integer), public.populate_serial_range(text,text,text,integer), public.refresh_serial_range_indicators() from public, anon;

revoke execute on function public.auto_set_generation_and_source(), public.guitars_never_store_email(), public.handle_new_user(), public.prevent_role_escalation(), public.rls_auto_enable(), public.set_serial_number_only(), public.trigger_flag_generation_conflicts(), public.trigger_populate_on_approval(), public.update_last_updated(), public.update_serial_range_indicators(), public.update_updated_at_column() from public, anon, authenticated;

alter function public.update_last_updated() set search_path = public;
alter function public.refresh_serial_range_indicators() set search_path = public;
alter function public.populate_serial_range(uuid,text,text,integer) set search_path = public;
alter function public.populate_serial_range(text,text,text,integer) set search_path = public;
alter function public.trigger_populate_on_approval() set search_path = public;
alter function public.detect_generation_conflicts(uuid) set search_path = public;
alter function public.trigger_flag_generation_conflicts() set search_path = public;
alter function public.auto_set_generation_and_source() set search_path = public;
alter function public.update_updated_at_column() set search_path = public;
alter function public.set_serial_number_only() set search_path = public;

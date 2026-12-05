-- Supabase "Before user created" auth hook: refuse new sign-ups while the registrations switch is off.
-- Inert until connected in Dashboard -> Authentication -> Hooks. Rollback: disconnect the hook, then
--   drop function public.hook_block_signup_when_closed(jsonb);
create or replace function public.hook_block_signup_when_closed(event jsonb)
returns jsonb
language plpgsql
stable
set search_path to 'public'
as $$
begin
  if public.site_flag('registration_open') then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object('message', 'New registrations are currently closed.', 'http_code', 403)
  );
end;
$$;

-- Only Supabase's auth service may run it (it must NOT be callable from the public API)
revoke execute on function public.hook_block_signup_when_closed(jsonb) from public, anon, authenticated;
grant execute on function public.hook_block_signup_when_closed(jsonb) to supabase_auth_admin;

-- The auth service reads the switch through site_flag(), so it needs to read site_settings
grant usage on schema public to supabase_auth_admin;
grant select on public.site_settings to supabase_auth_admin;

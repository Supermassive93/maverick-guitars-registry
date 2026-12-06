-- Usernames can only be set through the server (username_service role), never directly by members, so format,
-- uniqueness and the reserved-name list (keyed hashes of deleted members' names) are always enforced.
-- Rollback: grant update (username) on public.profiles to authenticated; drop the two functions.
create or replace function public.is_username_reserved(p_hash text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from reserved_usernames where name_hash = p_hash);
$$;
create or replace function public.set_username_checked(p_user uuid, p_username text) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_username is null or p_username !~ '^[a-z0-9_-]{3,20}$' then return false; end if;
  if exists (select 1 from profiles where lower(username) = lower(p_username) and id <> p_user) then return false; end if;
  update profiles set username = p_username where id = p_user and not is_system;
  return found;
exception when unique_violation then return false;
end $$;
revoke execute on function public.is_username_reserved(text) from public, anon, authenticated;
revoke execute on function public.set_username_checked(uuid, text) from public, anon, authenticated;
grant execute on function public.is_username_reserved(text) to username_service;
grant execute on function public.set_username_checked(uuid, text) to username_service;
revoke update (username) on public.profiles from authenticated;

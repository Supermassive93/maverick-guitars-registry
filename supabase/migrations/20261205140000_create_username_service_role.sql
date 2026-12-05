-- Restricted role used ONLY by the Next.js server to resolve usernames.
-- It can execute exactly two functions and has no table privileges.
-- Created NOLOGIN: the owner enables login and sets the password manually
-- (ALTER ROLE username_service WITH LOGIN PASSWORD '...') so the secret never enters source control.
create role username_service nologin noinherit connection limit 5;

grant usage on schema public to username_service;
grant execute on function public.get_email_from_username(text) to username_service;
grant execute on function public.is_username_available(text) to username_service;

alter role username_service set statement_timeout = '3s';

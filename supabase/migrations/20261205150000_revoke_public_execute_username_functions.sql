-- Username functions are now callable only by the server (username_service) and service_role, never from the browser.
revoke execute on function public.get_email_from_username(text) from public, anon, authenticated;
revoke execute on function public.is_username_available(text) from public, anon, authenticated;

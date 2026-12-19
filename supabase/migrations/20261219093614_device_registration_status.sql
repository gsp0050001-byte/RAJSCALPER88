-- Return only the caller's own registration status.
create function public.device_registered(device text) returns boolean
language sql stable security definer set search_path='' as $$
 select public.active_member() and exists(select 1 from public.push_tokens t
   where t.user_id=auth.uid() and t.token=device)
$$;
revoke all on function public.device_registered(text) from public,anon;
grant execute on function public.device_registered(text) to authenticated;

-- Set dispatch_url in Vault to this project's HTTPS dispatch endpoint first.
create extension if not exists pg_net;
do $setup$
begin
 if not exists(select from vault.secrets where name='dispatch_secret') then
   perform vault.create_secret(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),'dispatch_secret');
 end if;

end $setup$;

create or replace function public.dispatch_authorized(candidate text) returns boolean
language sql stable security definer set search_path='' as $auth$
 select exists(select from vault.decrypted_secrets where name='dispatch_secret' and length(candidate)=64 and decrypted_secret=candidate)
$auth$;
revoke all on function public.dispatch_authorized(text) from public,anon,authenticated;
grant execute on function public.dispatch_authorized(text) to service_role;

create or replace function public.queue_dispatch(probe boolean default false) returns bigint
language plpgsql security definer set search_path='' as $queue$
declare request_id bigint;
begin
 if not probe and not exists(
   select from public.delivery_jobs d join public.notifications n on n.id=d.notification_id
   join public.push_tokens t on t.user_id=n.user_id join public.profiles p on p.id=n.user_id
   where d.sent is null and d.available<=now() and d.attempts<5 and d.created_at>now()-interval '1 day'
   and p.enabled and p.alerts
 ) then return null; end if;
 select net.http_post(
 url:=(select decrypted_secret from vault.decrypted_secrets where name='dispatch_url'),
 headers:=jsonb_build_object('Content-Type','application/json','x-dispatch-secret',
 (select decrypted_secret from vault.decrypted_secrets where name='dispatch_secret'),'x-dispatch-probe',case when probe then '1' else '0' end),
 body:='{}'::jsonb,timeout_milliseconds:=55000
 ) into request_id;
 return request_id;
end $queue$;
revoke all on function public.queue_dispatch(boolean) from public,anon,authenticated,service_role;
do $enable$
begin
 if exists(select from vault.decrypted_secrets where name='dispatch_url' and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/dispatch$') then
 perform cron.schedule('push-delivery','* * * * *','select public.queue_dispatch(false)');
 end if;
end $enable$;

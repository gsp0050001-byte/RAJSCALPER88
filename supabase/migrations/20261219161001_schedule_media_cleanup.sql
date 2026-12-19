do $$ begin
 if not exists(select from vault.secrets where name='media_cleanup_secret') then
 perform vault.create_secret(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),'media_cleanup_secret');
 end if;
end $$;
create function public.media_cleanup_authorized(candidate text) returns boolean
language sql security definer stable set search_path='' as $$
 select exists(select from vault.decrypted_secrets where name='media_cleanup_secret' and length(candidate)=64 and decrypted_secret=candidate)
$$;
revoke all on function public.media_cleanup_authorized(text) from public,anon,authenticated;
grant execute on function public.media_cleanup_authorized(text) to service_role;
create function media_internal.enqueue() returns bigint language plpgsql security definer set search_path='' as $$
declare endpoint text;
begin
 select replace(decrypted_secret,'/functions/v1/dispatch','/functions/v1/media-cleanup') into endpoint
 from vault.decrypted_secrets where name='dispatch_url' and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/dispatch$';
 if endpoint is null then raise exception 'Missing project endpoint';end if;
 return net.http_post(url:=endpoint,headers:=jsonb_build_object('Content-Type','application/json','x-media-secret',
 (select decrypted_secret from vault.decrypted_secrets where name='media_cleanup_secret')),body:='{}'::jsonb,timeout_milliseconds:=55000);
end $$;
revoke all on function media_internal.enqueue() from public,anon,authenticated,service_role;
select cron.schedule('media-cleanup','17 * * * *','select media_internal.enqueue()');

-- Run once after enabling Supabase Cron, Vault and pg_net.
-- Set Vault entries dispatch_url and dispatch_secret before scheduling.
select cron.schedule('membership-notices','5 * * * *','select public.reminders()');
select cron.schedule('push-delivery','* * * * *',$job$
 select net.http_post(
 url:=(select decrypted_secret from vault.decrypted_secrets where name='dispatch_url'),
 headers:=jsonb_build_object('Content-Type','application/json','x-dispatch-secret',
 (select decrypted_secret from vault.decrypted_secrets where name='dispatch_secret')),
 body:='{}'::jsonb
 );
$job$;

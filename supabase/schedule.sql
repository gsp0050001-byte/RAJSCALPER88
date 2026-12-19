-- Run after the migrations and after setting dispatch_url in Vault.
do $enable$
begin
 if not exists(select from vault.decrypted_secrets where name='dispatch_url' and decrypted_secret ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/dispatch$') then
   raise exception 'Configure dispatch_url first';
 end if;
 perform cron.schedule('push-delivery','* * * * *','select public.queue_dispatch(false)');
end $enable$;

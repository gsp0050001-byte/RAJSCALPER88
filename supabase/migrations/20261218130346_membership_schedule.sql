do $schedule$
begin
  if exists (select 1 from pg_available_extensions where name='pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('membership-notices','5 * * * *','select public.reminders()');
  end if;
end
$schedule$;

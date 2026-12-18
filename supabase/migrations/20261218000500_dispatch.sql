create function register_device(device text,remove boolean default false) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not active_member() or device !~ '^(ExponentPushToken|ExpoPushToken)\[[a-zA-Z0-9_-]+\]$' then raise exception 'Invalid device'; end if;
 if remove then delete from push_tokens where user_id=auth.uid() and token=device;
 else insert into push_tokens(user_id,token) values(auth.uid(),device) on conflict(token) do update set user_id=excluded.user_id; end if;
end $$;
alter table delivery_jobs add column available timestamptz default now() not null;
create index pending_jobs on delivery_jobs(available) where sent is null;
create table delivery_receipts(
 id uuid primary key default gen_random_uuid(),job uuid not null references delivery_jobs,
 device uuid not null references push_tokens on delete cascade,
 ticket text unique not null,created_at timestamptz not null default now(),checked_at timestamptz,
 outcome text,unique(job,device));
alter table delivery_receipts enable row level security;
revoke all on delivery_receipts from public,anon,authenticated;
create function claim_jobs() returns table(job uuid,token text,body text,device uuid) language sql security definer set search_path=public,pg_temp as $$
 with batch as (
 select d.id from delivery_jobs d join notifications n on d.notification_id=n.id
 join profiles u on n.user_id=u.id left join posts p on n.post_id=p.id
 where d.attempts<5 and d.sent is null and d.available<=now() and d.created_at>now()-interval '1 day'
 and u.alerts and u.enabled and exists(select from push_tokens where user_id=u.id)
 and (n.post_id is null or (not p.deleted and (p.everyone or exists(select from post_groups pg where pg.post_id=p.id and eligible(u.id,pg.group_id)))))
 order by d.available limit 50 for update of d skip locked
 ), claimed as (update delivery_jobs d set attempts=attempts+1,available=now()+interval '5 minutes' from batch b where b.id=d.id returning d.id,d.notification_id)
 select c.id,t.token,n.message,t.id from claimed c join notifications n on c.notification_id=n.id join push_tokens t on t.user_id=n.user_id
 where not exists(select from delivery_receipts r where r.job=c.id and r.device=t.id)
$$;
revoke all on function claim_jobs() from public,anon,authenticated;
do $$begin
 if exists(select from pg_roles where rolname='service_role') then
 grant select,insert,update on delivery_receipts to service_role;
 grant execute on function claim_jobs() to service_role;
 grant update,select on delivery_jobs to service_role;
 grant delete,select on push_tokens to service_role;
 end if;
 if exists(select from pg_publication where pubname='supabase_realtime') then
 alter publication supabase_realtime add table notifications;
 end if;
end $$;

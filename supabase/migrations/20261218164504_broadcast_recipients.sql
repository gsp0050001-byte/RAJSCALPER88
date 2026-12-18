-- Only the server functions can read the recipient list.
create table public.post_recipients(
 post_id uuid references public.posts on delete cascade,
 user_id uuid references public.profiles on delete cascade,
 primary key(post_id,user_id)
);
alter table public.post_recipients enable row level security;
revoke all on public.post_recipients from public,anon,authenticated;
create index recipient_feed on public.post_recipients(user_id,post_id);
create or replace function visible_post(p uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select active_member() and exists(select from posts where id=p and not deleted and (everyone or is_admin() or exists(select from post_recipients pr where pr.post_id=p and pr.user_id=auth.uid()) or exists(select from post_groups where post_id=p and joined(group_id))))
$$;
create or replace function alert_members(pid uuid,msg text) returns void language sql security definer set search_path=public,pg_temp as $$
 insert into notifications(user_id,message,post_id)
 select u.id,msg,p.id from posts p cross join profiles u where p.id=pid and not p.deleted and u.enabled
 and (p.everyone or exists(select from post_recipients pr where pr.post_id=p.id and pr.user_id=u.id) or exists(select from post_groups pg where pg.post_id=p.id and eligible(u.id,pg.group_id)))
$$;
create or replace function claim_jobs() returns table(job uuid,token text,body text,device uuid) language sql security definer set search_path=public,pg_temp as $$
 with batch as (
 select d.id from delivery_jobs d join notifications n on d.notification_id=n.id
 join profiles u on n.user_id=u.id left join posts p on n.post_id=p.id
 where d.attempts<5 and d.sent is null and d.available<=now() and d.created_at>now()-interval '1 day'
 and u.alerts and u.enabled and exists(select from push_tokens where user_id=u.id)
 and (n.post_id is null or (not p.deleted and (p.everyone or exists(select from post_recipients pr where pr.post_id=p.id and pr.user_id=u.id) or exists(select from post_groups pg where pg.post_id=p.id and eligible(u.id,pg.group_id)))))
 order by d.available limit 50 for update of d skip locked
 ), claimed as (update delivery_jobs d set attempts=attempts+1,available=now()+interval '5 minutes' from batch b where b.id=d.id returning d.id,d.notification_id)
 select c.id,t.token,n.message,t.id from claimed c join notifications n on c.notification_id=n.id join push_tokens t on t.user_id=n.user_id
 where not exists(select from delivery_receipts r where r.job=c.id and r.device=t.id)
$$;
create or replace function send_broadcast(audience text,contacts uuid[],details jsonb,targets uuid[],chart text,trade boolean) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare pid uuid;
begin
 if not is_admin() then raise exception 'Forbidden'; end if;
 if audience is null or audience not in ('Everyone','Groups','Members') or targets is null or contacts is null then raise exception 'Choose an audience'; end if;
 if (audience='Groups') <> (cardinality(targets)>0) or (audience='Members') <> (cardinality(contacts)>0) then raise exception 'Check recipients'; end if;
 if cardinality(targets) <> (select count(*) from groups where enabled and id=any(targets)) then raise exception 'Group unavailable'; end if;
 if cardinality(contacts) <> (select count(*) from profiles u join roles r on u.id=r.user_id where u.enabled and r.role='USER' and u.id=any(contacts)) then raise exception 'Member unavailable'; end if;
 if not trade and coalesce(details->>'body','') !~ '[^[:space:]]' then raise exception 'Enter a message'; end if;
 if chart<>'' and (split_part(chart,'/',1)<>auth.uid()::text or not exists(select from storage.objects where bucket_id='charts' and name=chart)) then raise exception 'Chart unavailable'; end if;
 insert into posts(title,body,everyone,comments_enabled,reactions_enabled) values(details->>'title',coalesce(details->>'body',''),audience='Everyone',coalesce((details->>'comments')::boolean,true),coalesce((details->>'reactions')::boolean,true)) returning id into pid;
 insert into post_recipients(post_id,user_id) select pid,unnest(contacts);
 insert into post_groups(post_id,group_id) select pid,unnest(targets);
 if chart<>'' then insert into post_images(post_id,path) values(pid,chart); end if;
 if trade then
 insert into signals(post_id,symbol,market,side,entry,entry_high,target1,target2,sl,timeframe)
 values(pid,details->>'symbol',details->>'market',details->>'side',(details->>'entry')::numeric,nullif(details->>'entry_high','')::numeric,(details->>'target1')::numeric,(details->>'target2')::numeric,(details->>'sl')::numeric,details->>'timeframe');
 end if;
 if coalesce((details->>'notify')::boolean,true) then
  perform alert_members(pid,case when trade then 'New trading signal' else 'New broadcast' end);
 end if;
 return pid;
end $$;
revoke all on function public.send_broadcast(text,uuid[],jsonb,uuid[],text,boolean) from public,anon;
grant execute on function public.send_broadcast(text,uuid[],jsonb,uuid[],text,boolean) to authenticated;

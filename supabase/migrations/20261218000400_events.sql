create function publish_post(details jsonb,targets uuid[],chart text,trade boolean) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare pid uuid;
begin
 if not is_admin() then raise exception 'Forbidden'; end if;
 insert into posts(title,body,everyone,comments_enabled,reactions_enabled) values(details->>'title',coalesce(details->>'body',''),cardinality(targets)=0,coalesce((details->>'comments')::boolean,true),coalesce((details->>'reactions')::boolean,true)) returning id into pid;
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
create function eligible(member uuid,g uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from groups where id=g and enabled)
 and not exists(select from group_members where user_id=member and group_id=g and not allowed)
 and exists(select from plan_groups pg join plans p on p.id=pg.plan_id where pg.group_id=g and
 (p.free or exists(select from subscriptions s join plan_options o on o.id=s.option_id where o.plan_id=p.id and s.user_id=member
 and s.starts<=now() and s.ended is null and (s.expires is null or s.expires>now()))))
$$;
revoke all on function eligible(uuid,uuid) from public,anon,authenticated;
create or replace function joined(g uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select active_member() and eligible(auth.uid(),g)
$$;
create function alert_members(pid uuid,msg text) returns void language sql security definer set search_path=public,pg_temp as $$
 insert into notifications(user_id,message,post_id)
 select u.id,msg,p.id from posts p cross join profiles u where p.id=pid and not p.deleted and u.enabled
 and (p.everyone or exists(select from post_groups pg where pg.post_id=p.id and eligible(u.id,pg.group_id)))
$$;
revoke all on function alert_members(uuid,text) from public,anon,authenticated;
create function alert_status() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if old.status<>new.status then perform alert_members(new.post_id,'Signal update · '||new.status); end if;
 return new;
end $$;
create trigger signal_changed after update on signals for each row execute function alert_status();
create function enqueue_alert() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into delivery_jobs(notification_id) values(new.id);
 return new;
end $$;
create trigger queue_push after insert on notifications for each row execute function enqueue_alert();
create function reminders() returns void language sql security definer set search_path=public,pg_temp as $$
 insert into notifications(user_id,message,dedupe)
 select s.user_id,case when s.expires<=now() then 'Plan expired · renew to restore access' else 'Plan expiring soon · review renewal options' end,
 s.id::text||case when s.expires<=now() then '-expired' when s.expires<now()+interval '1 day' then '-1' else '-3' end
 from subscriptions s where s.ended is null and s.expires between now()-interval '1 day' and now()+interval '3 days'
 and not exists(select from subscriptions next where next.user_id=s.user_id and next.starts=s.expires and next.ended is null)
 on conflict(dedupe) do nothing
$$;
revoke all on function reminders() from public,anon,authenticated;
create function member_list(g uuid) returns table(name text) language sql stable security definer set search_path=public,pg_temp as $$
 select p.name from profiles p where (is_admin() or joined(g)) and p.enabled and eligible(p.id,g) order by p.name
$$;
create function dashboard() returns table(metrics jsonb) language sql stable security definer set search_path=public,pg_temp as $$
 with members as (select p.* from profiles p join roles r on p.id=r.user_id where r.role='USER'),
 current_terms as (select s.*,p.name from subscriptions s join plan_options o on o.id=s.option_id join plans p on p.id=o.plan_id join members m on m.id=s.user_id where m.enabled and s.starts<=now() and (s.expires>now() or s.expires is null) and s.ended is null),
 revenue as (select amount,reviewed_at at time zone 'Asia/Kolkata' as stamp from payment_requests where status='APPROVED')
 select jsonb_build_object(
 'Members',(select count(*) from members),
 'Enabled',(select count(*) from members where enabled),
 'VIP',(select count(*) from current_terms where name in ('VIP','VIP Lifetime')),
 'Gold',(select count(*) from current_terms where name='Gold'),
 'Expiring in 3 days',(select count(*) from current_terms where expires<=now()+interval '3 days'),
 'Expired',(select count(distinct user_id) from subscriptions where expires<=now() and ended is null and user_id not in(select user_id from current_terms)),
 'Today',coalesce((select sum(amount) from revenue where stamp::date=(now() at time zone 'Asia/Kolkata')::date),0),
 'Month',coalesce((select sum(amount) from revenue where stamp>=date_trunc('month',now() at time zone 'Asia/Kolkata')),0),
 'Pending',(select count(*) from payment_requests where status='PENDING'),
 'Signals',(select count(*) from signals join posts on posts.id=post_id where not deleted)) where is_admin()
$$;
create function audit_edit() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if is_admin() then insert into admin_activity_logs(actor,action,subject) values(auth.uid(),tg_op||' '||tg_table_name,coalesce(new.id,old.id)); end if;
 return null;
end $$;
do $$declare t text;begin
 foreach t in array array['posts','signals','groups','group_members','plan_groups','plan_options','plans','app_settings','comments'] loop
 execute format('create trigger audit after insert or update or delete on %I for each row execute function audit_edit()',t);
 end loop;
end $$;

-- Keep legacy links as a frozen record of bundle entitlements.
alter table public.groups add column image_path text;
create or replace function public.prepare_group() returns trigger language plpgsql set search_path='' as $$
begin
  new.name := btrim(new.name);
  if tg_op='INSERT' then
    new.revision := 1;
  else
    if new.id<>old.id then raise exception 'Group ID cannot change'; end if;
    new.revision := old.revision+1;
  end if;
  return new;
end $$;

revoke update,insert,delete on public.groups from authenticated;
grant insert(name,description,image_path,visible,enabled), update(name,description,image_path,visible,enabled) on public.groups to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('group-images','group-images',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy group_upload on storage.objects for insert to authenticated with check(bucket_id='group-images' and public.is_admin());
create policy group_view on storage.objects for select to authenticated using(bucket_id='group-images' and (public.is_admin() or exists(select from public.groups where image_path=objects.name)));

alter table public.plans drop constraint plans_name_key, add column group_id uuid references public.groups, add column revision bigint not null default 1;
create unique index plan_names on public.plans(group_id,lower(btrim(name))) where group_id is not null;
alter table public.plan_options add column group_id uuid references public.groups, add column validity_days integer check(validity_days between 1 and 36500),add column period text,add column title text;
create unique index current_offer on public.plan_options(plan_id) where enabled and group_id is not null;
create index offer_group on public.plan_options(group_id);
update public.plan_options o set title=p.name from public.plans p where p.id=o.plan_id;
revoke insert,update,delete on public.plans,public.plan_options,public.plan_groups from authenticated;
revoke update(enabled) on public.plan_options from authenticated;
revoke all on function public.change_plan(uuid,uuid) from authenticated,anon,public;
create trigger refresh_catalog after insert or update on public.plans for each row execute function public.refresh_group_catalog();
create trigger refresh_catalog after insert or update on public.plan_options for each row execute function public.refresh_group_catalog();

create function public.group_directory() returns table(id uuid,name text,enabled boolean,visible boolean,description text,image_path text,revision bigint,member boolean,member_count bigint,is_free boolean)
language sql stable security definer set search_path=public,pg_temp as $$
 select g.id,g.name,g.enabled,g.visible,g.description,g.image_path,g.revision,joined(g.id),
 case when is_admin() then (select count(*) from member_list(g.id)) end,
 exists(select from plan_groups pg join plans p on pg.plan_id=p.id where pg.group_id=g.id and p.free)
 from groups g where is_admin() or (active_member() and g.enabled and (g.visible or joined(g.id)))
$$;
revoke all on function public.group_directory() from public,anon;
grant execute on function public.group_directory() to authenticated;

create function public.save_plan(pid uuid,expected bigint,gid uuid,label text,details text,kind text,days integer,original bigint,offer bigint,active boolean)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not is_admin() then raise exception 'Forbidden'; end if;
 if nullif(trim(label),'') is null or length(trim(label))>100 or length(details)>2000 or days is null or days not between 1 and 36500
 or kind is null or kind not in ('Monthly','Quarterly','Half-Yearly','Yearly','Custom')
 or original is null or original not between 1 and 99999999999 or offer not between 1 and original then raise exception 'Invalid price, duration or plan details'; end if;
 if not exists(select from groups where id=gid) or exists(select from plan_groups pg join plans p on pg.plan_id=p.id where pg.group_id=gid and p.free) then raise exception 'Choose a private group'; end if;
 if pid is null then
 insert into plans(group_id,name,benefits,enabled) values(gid,trim(label),trim(details),active) returning id into pid;
 else
 update plans set group_id=gid,name=trim(label),benefits=trim(details),enabled=active,revision=revision+1 where id=pid and not free and revision=expected;
 if not found then raise exception 'Plan changed. Reopen the editor.'; end if;
 update plan_options set enabled=false where plan_id=pid and enabled;
 end if;
 insert into plan_options(plan_id,group_id,title,period,validity_days,months,price,discount)
 values(pid,gid,trim(label),kind,days,0,original,original-coalesce(offer,original));
 return pid;
exception when unique_violation then raise exception 'This group already has a plan with that name';
end $$;
revoke all on function public.save_plan from public,anon;
grant execute on function public.save_plan to authenticated;
alter policy read_plans on public.plans using(is_admin() or (active_member() and enabled and exists(select from groups g where g.id=plans.group_id)));
alter policy read_plan_options on public.plan_options using(is_admin() or (active_member() and (
 (enabled and exists(select from plans p where p.id=plan_options.plan_id)) or exists(select from payment_requests r where r.option_id=plan_options.id and r.user_id=auth.uid())
 or exists(select from subscriptions s where s.option_id=plan_options.id and s.user_id=auth.uid()))));

create or replace function submit_payment(opt uuid,paise bigint,reference text,paid date,image text) returns uuid
 language plpgsql security definer set search_path=public,pg_temp as $$
declare result uuid;
begin
 if not active_member() or paid>(now() at time zone 'Asia/Kolkata')::date or not exists(
 select from plan_options o join plans p on o.plan_id=p.id join groups g on g.id=o.group_id where g.enabled and (g.visible or joined(g.id)) and not exists(select from group_members gm where gm.group_id=g.id and gm.user_id=auth.uid() and not gm.allowed) and o.id=opt and o.enabled and p.enabled and not p.free and o.price-o.discount=paise for share of p,o,g)
 or not exists(select from storage.objects where bucket_id='proofs' and name=image and split_part(name,'/',1)=auth.uid()::text)
 then raise exception 'Invalid payment details'; end if;
 perform 1 from profiles where id=auth.uid() for update;
 if (select count(*) from payment_requests where user_id=auth.uid() and created_at>now()-interval '1 day')>=5 then raise exception 'Daily limit reached'; end if;
 insert into payment_requests(user_id,option_id,amount,ref,paid_on,proof) values(auth.uid(),opt,paise,upper(regexp_replace(reference,'[[:space:]-]','','g')),paid,image) returning id into result;
 return result;
end $$;

create or replace function public.private_term(member uuid,opt uuid,payment uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare item plan_options; start_time timestamptz;
begin
 perform 1 from profiles where id=member and enabled for update;
 if not found then raise exception 'Inactive member'; end if;
 select * into strict item from plan_options where id=opt;
 if not exists(select from payment_requests where id=payment and status='PENDING' and user_id=member and option_id=opt and amount=item.price-item.discount) then raise exception 'Payment required'; end if;
 select greatest(now(),max(coalesce(s.expires,'infinity'::timestamptz))) into start_time
 from subscriptions s join plan_options o on s.option_id=o.id
 where s.user_id=member and s.ended is null and
 ((item.group_id is not null and (item.group_id=o.group_id or (o.group_id is null and exists(select from plan_groups pg where pg.plan_id=o.plan_id and pg.group_id=item.group_id))))
 or (item.group_id is null and o.group_id is null and item.plan_id=o.plan_id));
 if not isfinite(start_time) then raise exception 'Already subscribed for life'; end if;
 insert into subscriptions(user_id,option_id,payment_id,starts,expires) values(member,opt,payment,start_time,
 case when item.validity_days is not null then start_time+item.validity_days*interval '24 hours' when item.months>0 then start_time+make_interval(months=>item.months) end);
end $$;

create or replace function public.eligible(member uuid,g uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from profiles where id=member and enabled) and exists(select from groups where id=g and enabled)
 and not exists(select from group_members where user_id=member and group_id=g and not allowed)
 and (exists(select from plan_groups pg join plans p on pg.plan_id=p.id where pg.group_id=g and p.free)
 or exists(select from subscriptions s join plan_options o on s.option_id=o.id where s.user_id=member and s.starts<=now() and s.ended is null and (s.expires is null or s.expires>now())
 and (o.group_id=g or (o.group_id is null and exists(select from plan_groups pg where pg.plan_id=o.plan_id and pg.group_id=g)))))
$$;

create or replace function reminders() returns void language sql security definer set search_path=public,pg_temp as $$
 insert into notifications(user_id,message,dedupe)
 select s.user_id,case when s.expires<=now() then 'Plan expired · renew to restore access' else 'Plan expiring soon · review renewal options' end,
 s.id::text||case when s.expires<=now() then '-expired' when s.expires<now()+interval '1 day' then '-1' else '-3' end
 from subscriptions s where s.ended is null and s.expires between now()-interval '1 day' and now()+interval '3 days'
 and not exists(select from subscriptions next where next.user_id=s.user_id and next.starts=s.expires and exists(select from plan_options a,plan_options b where a.id=s.option_id and b.id=next.option_id and coalesce(a.group_id,a.plan_id)=coalesce(b.group_id,b.plan_id)) and next.ended is null)
 on conflict(dedupe) do nothing
$$;
revoke all on function reminders() from public,anon,authenticated;

create or replace function dashboard() returns table(metrics jsonb) language sql stable security definer set search_path=public,pg_temp as $$
 with members as (select p.* from profiles p join roles r on p.id=r.user_id where r.role='USER'),
 current_terms as (select s.*,p.name from subscriptions s join plan_options o on o.id=s.option_id join plans p on p.id=o.plan_id join members m on m.id=s.user_id where m.enabled and s.starts<=now() and (s.expires>now() or s.expires is null) and s.ended is null),
 revenue as (select amount,reviewed_at at time zone 'Asia/Kolkata' as stamp from payment_requests where status='APPROVED')
 select jsonb_build_object(
 'Members',(select count(*) from members),
 'Enabled',(select count(*) from members where enabled),
 'Active plans',(select count(*) from current_terms),
 'Subscribers',(select count(distinct user_id) from current_terms),
 'Expiring in 3 days',(select count(*) from current_terms where expires<=now()+interval '3 days'),
 'Expired',(select count(distinct user_id) from subscriptions where expires<=now() and ended is null and user_id not in(select user_id from current_terms)),
 'Today',coalesce((select sum(amount) from revenue where stamp::date=(now() at time zone 'Asia/Kolkata')::date),0),
 'Month',coalesce((select sum(amount) from revenue where stamp>=date_trunc('month',now() at time zone 'Asia/Kolkata')),0),
 'Pending',(select count(*) from payment_requests where status='PENDING'),
 'Signals',(select count(*) from signals join posts on posts.id=post_id where not deleted)) where is_admin()
$$;

create or replace function public.search_members(search_text text,account_filter text,group_filter uuid,plan_filter text) returns table(id uuid,name text,phone text,email text,enabled boolean,tier text,expires timestamptz,expired boolean,group_ids uuid[]) language sql stable security definer set search_path=public,pg_temp as $$
 select u.id,u.name,u.phone,u.email,u.enabled,coalesce(current_plan.name,'Free'),current_plan.expires,
 current_plan.name is null and exists(select from subscriptions s where s.user_id=u.id and s.expires<=now() and s.ended is null),
 array(select g.id from groups g where eligible(u.id,g.id))
 from profiles u join roles r on r.user_id=u.id left join lateral (
 select string_agg(coalesce(o.title,p.name), ', ' order by s.starts desc) as name,min(s.expires) expires,array_agg(p.id::text) ids from subscriptions s join plan_options o on o.id=s.option_id join plans p on p.id=o.plan_id
 where s.user_id=u.id and s.starts<=now() and (s.expires is null or s.expires>now()) and s.ended is null
 ) current_plan on true where is_admin() and r.role='USER'
 and (group_filter is null or eligible(u.id, group_filter))
 and (plan_filter is null or plan_filter=any(current_plan.ids) or coalesce(current_plan.name,'Free')=plan_filter)
 and (nullif(trim(search_text),'') is null
   or strpos(lower(coalesce(u.email,'')),lower(trim(search_text)))>0
   or strpos(lower(u.name),lower(trim(search_text)))>0
   or strpos(lower(coalesce(current_plan.name,'Free')),lower(trim(search_text)))>0
   or (trim(search_text) ~ '^[+0-9 ()-]*[0-9][+0-9 ()-]*$' and
       strpos(regexp_replace(u.phone,'[^0-9]','','g'),regexp_replace(search_text,'[^0-9]','','g'))>0))
 and case account_filter
   when 'All' then true
   when 'Disabled' then not u.enabled
   when 'Active' then u.enabled and (current_plan.name is not null or not exists(select from subscriptions s where s.user_id=u.id and s.expires<=now() and s.ended is null))
   when 'Expired' then current_plan.name is null and exists(select from subscriptions s where s.user_id=u.id and s.expires<=now() and s.ended is null)
   else false end
 order by u.created_at desc,u.id
$$;
revoke all on function public.search_members(text,text,uuid,text) from public,anon;
grant execute on function public.search_members(text,text,uuid,text) to authenticated;

create or replace function register_device(device text,remove boolean default false) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not active_member() or length(device) not between 32 and 2048 or device !~ '^[a-zA-Z0-9_:-]+$' then raise exception 'Invalid device'; end if;
 if remove then delete from push_tokens where user_id=auth.uid() and token=device;
 else insert into push_tokens(user_id,token) values(auth.uid(),device) on conflict(token) do update set user_id=excluded.user_id; end if;
end $$;

create function public.claim_fcm() returns table(job uuid,token text,body text,device uuid,post_id uuid)
language sql security definer set search_path=public,pg_temp as $$
 select j.*,n.post_id from claim_jobs() j join delivery_jobs d on d.id=j.job join notifications n on n.id=d.notification_id
$$;
revoke all on function public.claim_fcm() from public,anon,authenticated;
do $$begin if exists(select from pg_roles where rolname='service_role') then grant execute on function public.claim_fcm() to service_role; end if;end $$;

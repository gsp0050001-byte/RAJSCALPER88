-- Import accounts created before the app was connected. No client can choose its role.
insert into public.profiles(id,phone,email)
select id,phone,email from auth.users on conflict(id) do nothing;
insert into public.roles(user_id)
select id from public.profiles on conflict(user_id) do nothing;

create function public.sync_verified_contact() returns trigger language plpgsql
security definer set search_path=pg_catalog as $$
begin
 update public.profiles set phone=new.phone,email=new.email where id=new.id;
 return new;
end $$;
create trigger sync_member_contact after update of phone,email on auth.users
 for each row execute function public.sync_verified_contact();

create function public.notify_payment_queue() returns trigger language plpgsql
security definer set search_path=pg_catalog as $$
begin
 insert into public.notifications(user_id,message,dedupe)
 select r.user_id,'Payment pending review','review-'||new.id::text||'-'||r.user_id::text
 from public.roles r join public.profiles p on p.id=r.user_id
 where r.role='ADMIN' and p.enabled and r.user_id<>new.user_id;
 return new;
end $$;
create trigger payment_queue_alert after insert on public.payment_requests
 for each row execute function public.notify_payment_queue();

alter policy mark_read on public.notifications with check(active_member() and user_id=auth.uid());
alter policy self on public.profiles with check(active_member() and id=auth.uid());

-- Restrict only the application's own signatures.
do $$
declare f regprocedure;
begin
 foreach f in array array[
 'public.register_member()'::regprocedure,'public.notify_payment_queue()'::regprocedure,
 'public.sync_verified_contact()'::regprocedure,'public.audit_edit()'::regprocedure,
 'public.alert_status()'::regprocedure,'public.enqueue_alert()'::regprocedure,
 'public.limit_activity()'::regprocedure,'public.admin_directory()'::regprocedure
 ] loop
 execute format('revoke all on function %s from public,anon,authenticated',f);
 end loop;
 foreach f in array array[
 'public.active_member()'::regprocedure,'public.is_admin()'::regprocedure,
 'public.joined(uuid)'::regprocedure,'public.visible_post(uuid)'::regprocedure,
 'public.list_groups()'::regprocedure,'public.enable_account(uuid,boolean)'::regprocedure,
 'public.submit_payment(uuid,bigint,text,date,text)'::regprocedure,
 'public.decide_payment(uuid,boolean,text)'::regprocedure,
 'public.change_plan(uuid,uuid)'::regprocedure,
 'public.publish_post(jsonb,uuid[],text,boolean)'::regprocedure,
 'public.member_list(uuid)'::regprocedure,'public.dashboard()'::regprocedure,
 'public.register_device(text,boolean)'::regprocedure,'public.edit_member(uuid,text)'::regprocedure,
 'public.search_members(text,text,uuid,text)'::regprocedure
 ] loop
 execute format('revoke all on function %s from public,anon',f);
 execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
create index if not exists jobs_by_notification on public.delivery_jobs(notification_id);
create index if not exists devices_by_member on public.push_tokens(user_id);
create index if not exists pending_receipts on public.delivery_receipts(created_at) where checked_at is null;
create index if not exists approvals_by_time on public.payment_requests(reviewed_at) where status='APPROVED';
create index if not exists audience_posts on public.post_groups(group_id,post_id);
create index if not exists eligible_plans on public.plan_groups(group_id,plan_id);

create function active_member() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select from profiles where id=auth.uid() and enabled)
$$;
create function is_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select active_member() and exists(select from roles where user_id=auth.uid() and role='ADMIN')
$$;
create function joined(g uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select active_member() and exists(select from groups where id=g and enabled)
 and not exists(select from group_members where user_id=auth.uid() and group_id=g and not allowed)
 and exists(select from plan_groups pg join plans p on p.id=pg.plan_id where pg.group_id=g and
 (p.free or exists(select from subscriptions s join plan_options o on o.id=s.option_id where o.plan_id=p.id and s.user_id=auth.uid()
 and s.starts<=now() and s.ended is null and (s.expires is null or s.expires>now()))))
$$;
create function visible_post(p uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select active_member() and exists(select from posts where id=p and not deleted and (everyone or is_admin() or exists(select from post_groups where post_id=p and joined(group_id))))
$$;
create policy read_profiles on profiles for select to authenticated using(is_admin() or (active_member() and id=auth.uid()));
create policy read_roles on roles for select to authenticated using(is_admin() or (active_member() and user_id=auth.uid()));
create policy read_subscriptions on subscriptions for select to authenticated using(is_admin() or (active_member() and user_id=auth.uid()));
create policy read_payment_requests on payment_requests for select to authenticated using(is_admin() or (active_member() and user_id=auth.uid()));
create policy read_group_members on group_members for select to authenticated using(is_admin() or (active_member() and user_id=auth.uid()));
create policy read_groups on groups for select to authenticated using(is_admin() or (active_member() and enabled and (visible or joined(id))));
create policy read_plans on plans for select to authenticated using(is_admin() or (active_member() and enabled));
create policy read_plan_options on plan_options for select to authenticated using(is_admin() or (active_member() and enabled));
create policy read_app_settings on app_settings for select to authenticated using(is_admin() or (active_member() and true));
create policy read_plan_groups on plan_groups for select to authenticated using(is_admin() or (active_member() and joined(group_id)));
create policy read_posts on posts for select to authenticated using(is_admin() or (active_member() and visible_post(id)));
create policy read_post_groups on post_groups for select to authenticated using(is_admin() or (active_member() and visible_post(post_id) and joined(group_id)));
create policy read_signals on signals for select to authenticated using(is_admin() or (active_member() and visible_post(post_id)));
create policy read_comments on comments for select to authenticated using(is_admin() or (active_member() and visible_post(post_id)));
create policy read_reactions on reactions for select to authenticated using(is_admin() or (active_member() and visible_post(post_id)));
create policy read_post_images on post_images for select to authenticated using(is_admin() or (active_member() and visible_post(post_id)));
create policy read_admin_activity_logs on admin_activity_logs for select to authenticated using(is_admin() or (active_member() and false));
create policy own_notifications on notifications for select to authenticated using(active_member() and user_id=auth.uid());
grant update(seen) on notifications to authenticated;
create policy mark_read on notifications for update to authenticated using(active_member() and user_id=auth.uid());
grant update(name,avatar,alerts) on profiles to authenticated;
create policy self on profiles for update to authenticated using(active_member() and id=auth.uid());
grant insert,delete on comments,reactions to authenticated;
create policy reply on comments for insert to authenticated with check(user_id=auth.uid() and visible_post(post_id)
 and exists(select from posts where id=post_id and comments_enabled) and exists(select from app_settings where comments_enabled));
create policy react on reactions for insert to authenticated with check(user_id=auth.uid() and visible_post(post_id) and exists(select from posts where id=post_id and reactions_enabled));
create policy delete_comment on comments for delete to authenticated using(is_admin() or (active_member() and user_id=auth.uid()));
create policy undo on reactions for delete to authenticated using(active_member() and user_id=auth.uid());
grant insert,update,delete on groups to authenticated;
create policy manage_groups on groups for all to authenticated using(is_admin()) with check(is_admin());
grant insert,update,delete on plans to authenticated;
create policy manage_plans on plans for all to authenticated using(is_admin()) with check(is_admin());
grant insert,update,delete on plan_options to authenticated;
create policy manage_plan_options on plan_options for all to authenticated using(is_admin()) with check(is_admin());
grant insert,update,delete on plan_groups to authenticated;
create policy manage_plan_groups on plan_groups for all to authenticated using(is_admin()) with check(is_admin());
grant insert,update,delete on group_members to authenticated;
create policy manage_group_members on group_members for all to authenticated using(is_admin()) with check(is_admin());
grant insert,update,delete on app_settings to authenticated;
create policy manage_app_settings on app_settings for all to authenticated using(is_admin()) with check(is_admin());
grant insert,update,delete on posts to authenticated;
create policy manage_posts on posts for all to authenticated using(is_admin()) with check(is_admin());
grant insert,update,delete on post_images to authenticated;
create policy manage_post_images on post_images for all to authenticated using(is_admin()) with check(is_admin());
grant insert,update,delete on post_groups to authenticated;
create policy manage_post_groups on post_groups for all to authenticated using(is_admin()) with check(is_admin());
grant insert,update,delete on signals to authenticated;
create policy manage_signals on signals for all to authenticated using(is_admin()) with check(is_admin());
create function list_groups() returns table(id uuid,name text,member boolean) language sql stable security invoker as $$
 select id,name,joined(id) from groups order by created_at
$$;
create function enable_account(member uuid,state boolean) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not is_admin() or member=auth.uid() then raise exception 'Forbidden'; end if;
 update profiles set enabled=state where id=member;
 insert into admin_activity_logs values(default,auth.uid(),'Account enabled '||state,member);
end $$;


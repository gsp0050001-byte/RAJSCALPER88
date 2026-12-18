do $$begin
 if exists(select from pg_roles where rolname='service_role') then
 grant select on profiles,roles,admin_activity_logs to service_role;
 grant insert on admin_activity_logs to service_role;
 end if;
end $$;
create function edit_member(member uuid,display_name text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not is_admin() or length(trim(display_name)) not between 1 and 80 then raise exception 'Invalid request'; end if;
 update profiles set name=trim(display_name) where id=member;
 insert into admin_activity_logs(actor,action,subject) values(auth.uid(),'Rename member',member);
end $$;
create function admin_directory() returns table(id uuid,name text,phone text,email text,enabled boolean,tier text,expires timestamptz,expired boolean,group_ids uuid[]) language sql stable security definer set search_path=public,pg_temp as $$
 select u.id,u.name,u.phone,u.email,u.enabled,coalesce(current_plan.name,'Free'),current_plan.expires,
 current_plan.name is null and exists(select from subscriptions s where s.user_id=u.id and s.expires<=now() and s.ended is null),
 array(select g.id from groups g where eligible(u.id,g.id))
 from profiles u join roles r on r.user_id=u.id left join lateral (
 select p.name,s.expires from subscriptions s join plan_options o on o.id=s.option_id join plans p on p.id=o.plan_id
 where s.user_id=u.id and s.starts<=now() and (s.expires is null or s.expires>now()) and s.ended is null order by s.starts desc limit 1
 ) current_plan on true where is_admin() and r.role='USER' order by u.created_at desc
$$;
create function limit_activity() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_table_name='comments' and (select count(*) from comments where user_id=new.user_id and created_at>now()-interval '1 minute')>=10 then raise exception 'Comment limit reached'; end if;
 if tg_table_name='reactions' and (select count(*) from reactions where user_id=new.user_id and created_at>now()-interval '1 minute')>=30 then raise exception 'Reaction limit reached'; end if;
 return new;
end $$;
create trigger comments_limit before insert on comments for each row execute function limit_activity();
create trigger reactions_limit before insert on reactions for each row execute function limit_activity();
alter table profiles add constraint valid_name check(length(trim(name)) between 1 and 80);
alter table signals add constraint target_order check((side='BUY' and target2>target1 and target1>coalesce(entry_high,entry)) or (side='SELL' and target2<target1 and target1<entry));
alter table posts add constraint post_length check(length(body)<=8000);

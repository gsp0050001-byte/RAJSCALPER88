create or replace function public.search_members(search_text text,account_filter text,group_filter uuid,plan_filter text) returns table(id uuid,name text,phone text,email text,enabled boolean,tier text,expires timestamptz,expired boolean,group_ids uuid[]) language sql stable security definer set search_path=public,pg_temp as $$
 select u.id,u.name,u.phone,u.email,u.enabled,coalesce(current_plan.name,'Free'),current_plan.expires,
 current_plan.name is null and exists(select from subscriptions s where s.user_id=u.id and s.expires<=now() and s.ended is null),
 array(select g.id from groups g where eligible(u.id,g.id))
 from profiles u join roles r on r.user_id=u.id left join lateral (
 select p.name,s.expires from subscriptions s join plan_options o on o.id=s.option_id join plans p on p.id=o.plan_id
 where s.user_id=u.id and s.starts<=now() and (s.expires is null or s.expires>now()) and s.ended is null order by s.starts desc limit 1
 ) current_plan on true where is_admin() and r.role='USER'
 and (group_filter is null or eligible(u.id, group_filter))
 and (plan_filter is null or coalesce(current_plan.name,'Free')=plan_filter)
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

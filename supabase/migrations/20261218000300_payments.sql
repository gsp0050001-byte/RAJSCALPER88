insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 select name,name,false,5242880,array['image/jpeg','image/png','image/webp'] from unnest(array['proofs','charts','avatars','qr']) name;
create policy upload_media on storage.objects for insert to authenticated with check(
 (bucket_id in ('proofs','avatars') and active_member() and split_part(name,'/',1)=auth.uid()::text)
 or (bucket_id in ('charts','qr') and is_admin()));
create policy view_media on storage.objects for select to authenticated using(active_member() and (
 (bucket_id='proofs' and (split_part(name,'/',1)=auth.uid()::text or is_admin()))
 or (bucket_id='charts' and (is_admin() or exists(select from post_images i where i.path=objects.name and visible_post(i.post_id))))
 or (bucket_id='avatars' and (is_admin() or split_part(name,'/',1)=auth.uid()::text))
 or bucket_id='qr'));
create function submit_payment(opt uuid,paise bigint,reference text,paid date,image text) returns uuid
 language plpgsql security definer set search_path=public,pg_temp as $$
declare result uuid;
begin
 if not active_member() or paid>(now() at time zone 'Asia/Kolkata')::date or not exists(
 select from plan_options o join plans p on o.plan_id=p.id where o.id=opt and o.enabled and p.enabled and not p.free and o.price-o.discount=paise)
 or not exists(select from storage.objects where bucket_id='proofs' and name=image and split_part(name,'/',1)=auth.uid()::text)
 then raise exception 'Invalid payment details'; end if;
 perform 1 from profiles where id=auth.uid() for update;
 if (select count(*) from payment_requests where user_id=auth.uid() and created_at>now()-interval '1 day')>=5 then raise exception 'Daily limit reached'; end if;
 insert into payment_requests(user_id,option_id,amount,ref,paid_on,proof) values(auth.uid(),opt,paise,upper(regexp_replace(reference,'[[:space:]-]','','g')),paid,image) returning id into result;
 return result;
end $$;
create function private_term(member uuid,opt uuid,payment uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare duration int; start_time timestamptz:=now(); current_term subscriptions; tier uuid;
begin
 perform 1 from profiles where id=member and enabled for update;
 if not found then raise exception 'Inactive member'; end if;
 select months,plan_id into strict duration,tier from plan_options where id=opt;
 select * into current_term from subscriptions where user_id=member and ended is null and (expires>now() or expires is null) order by starts desc limit 1;
 if found then
  if current_term.expires is null then raise exception 'Revoke lifetime before replacing'; end if;
  if (select plan_id from plan_options where id=current_term.option_id)=tier then start_time:=current_term.expires;
  else update subscriptions set ended=now() where user_id=member and ended is null; end if;
 end if;
 insert into subscriptions(user_id,option_id,payment_id,starts,expires) values(member,opt,payment,start_time,case when duration<>0 then start_time+make_interval(months=>duration) end);
end $$;
revoke execute on function private_term(uuid,uuid,uuid) from public,anon,authenticated;
create function decide_payment(request uuid,approve boolean,note text default null) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare r payment_requests; decision text:=case when approve then 'APPROVED' else 'REJECTED' end;
begin
 if not is_admin() or approve is null then raise exception 'Forbidden'; end if;
 select * into strict r from payment_requests where id=request for update;
 if r.user_id=auth.uid() then raise exception 'Self review denied'; end if;
 if r.status=decision then return; end if;
 if r.status<>'PENDING' then raise exception 'Already reviewed'; end if;
 if approve then perform private_term(r.user_id,r.option_id,r.id);
 elsif nullif(trim(note),'') is null then raise exception 'Reason required'; end if;
 update payment_requests set status=decision,reviewer=auth.uid(),reviewed_at=now(),reason=case when not approve then note end where id=request;
 insert into notifications(user_id,message) values(r.user_id,'Payment '||decision);
 insert into admin_activity_logs(actor,action,subject) values(auth.uid(),decision,request);
end $$;
create function change_plan(member uuid,opt uuid) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not is_admin() or member=auth.uid() then raise exception 'Forbidden'; end if;
 perform 1 from profiles where id=member for update;
 if opt is null then update subscriptions set ended=now() where user_id=member and ended is null;
 else perform private_term(member,opt,null); end if;
 insert into admin_activity_logs(actor,action,subject) values(auth.uid(),coalesce(opt::text,'revoke'),member);
end $$;
revoke update on plan_options from authenticated;
grant update(enabled) on plan_options to authenticated;

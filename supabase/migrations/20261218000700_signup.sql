create or replace function public.register_member() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare display text:=left(trim(to_jsonb(new)->'raw_user_meta_data'->>'display_name'),80);
begin
 insert into profiles(id,phone,email,name) values(new.id,new.phone,new.email,coalesce(nullif(display,''),'Member'));
 insert into roles(user_id) values(new.id);
 return new;
end $$;

-- Monetary amounts are paise. NULL means unpublished, zero is an explicit zero price.
alter table public.groups
  add column original_price bigint,
  add column discount_price bigint,
  add column description text not null default '',
  add column revision bigint not null default 1,
  add constraint group_amount check (original_price between 0 and 99999999999),
  add constraint group_offer check (discount_price is null or
    (original_price is not null and discount_price between 0 and original_price)),
  add constraint group_description check (length(description)<=2000),
  add constraint group_name_valid check (length(btrim(name)) between 1 and 100 and name ~ '[^[:space:]]') not valid;
create unique index groups_normalized_name on public.groups(lower(btrim(name)));

create function public.prepare_group() returns trigger language plpgsql set search_path='' as $$
begin
  new.name := btrim(new.name);
  if tg_op='INSERT' then
    if new.original_price is null then raise exception 'Enter the original price'; end if;
    new.revision := 1;
  else
    if new.id<>old.id then raise exception 'Group ID cannot change'; end if;
    if old.original_price is not null and new.original_price is null then raise exception 'Enter the original price'; end if;
    new.revision := old.revision+1;
  end if;
  return new;
end $$;
revoke all on function public.prepare_group() from public,anon,authenticated;
create trigger prepare_group before insert or update on public.groups for each row execute function public.prepare_group();

-- Keep list_groups available for earlier Android versions. Invoker rights preserve existing group visibility.
create function public.group_catalog()
returns table(id uuid,name text,enabled boolean,visible boolean,description text,
  original_price bigint,discount_price bigint,discount_percent numeric,revision bigint,member boolean,member_count bigint)
language sql stable security invoker set search_path='' as $$
  select g.id,g.name,g.enabled,g.visible,g.description,g.original_price,g.discount_price,
    case when g.original_price>0 and g.discount_price is not null then
      round((g.original_price-g.discount_price)*100.0/g.original_price,2) else 0 end,
    g.revision,public.joined(g.id),
    case when public.is_admin() and g.enabled then (select count(*) from public.member_list(g.id))
         when public.is_admin() then 0 end
  from public.groups g order by lower(g.name),g.id
$$;
revoke all on function public.group_catalog() from public,anon;
grant execute on function public.group_catalog() to authenticated;

-- Publish a change counter so deactivation and visibility changes can invalidate
-- a previously visible row even when RLS prevents delivery of its new contents.
create table public.group_changes(singleton boolean primary key check(singleton),revision bigint not null);
insert into public.group_changes values(true,1);
alter table public.group_changes enable row level security;
revoke all on public.group_changes from public,anon,authenticated;
grant select on public.group_changes to authenticated;
create policy read_group_changes on public.group_changes for select to authenticated using(public.active_member());
create function public.refresh_group_catalog() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.group_changes set revision=revision+1 where singleton;
  return null;
end $$;
revoke all on function public.refresh_group_catalog() from public,anon,authenticated;
do $$ declare t text;
begin
  foreach t in array array['groups','plan_groups','group_members','subscriptions'] loop
    execute format('create trigger refresh_catalog after insert or update or delete on public.%I for each row execute function public.refresh_group_catalog()',t);
  end loop;
  if exists(select from pg_publication where pubname='supabase_realtime') then
    alter publication supabase_realtime add table public.group_changes;
  end if;
end $$;

-- Serialize group publishing with status changes, including older clients.
create function public.check_post_group() returns trigger language plpgsql set search_path='' as $$
begin
  perform 1 from public.groups where id=new.group_id and enabled for share;
  if not found then raise exception 'Group unavailable. Refresh recipients.'; end if;
  return new;
end $$;
revoke all on function public.check_post_group() from public,anon,authenticated;
create trigger check_post_group before insert or update of group_id on public.post_groups for each row execute function public.check_post_group();

-- Never delete storage.objects directly. This registry serializes new references
-- with removal through the private Storage API worker.
create schema if not exists media_internal;
revoke all on schema media_internal from public,anon,authenticated;
create table media_internal.orphans(
 bucket text not null, path text not null, object_id uuid not null,
 seen_at timestamptz not null default now(), claimed_at timestamptz,
 primary key(bucket,path)
);
alter table media_internal.orphans enable row level security;
revoke all on media_internal.orphans from public,anon,authenticated;

create function media_internal.protect_media() returns trigger
language plpgsql security definer set search_path='' as $$
declare target text:=to_jsonb(new)->>tg_argv[1];
begin
 if target is null or target='' then return new; end if;
 -- A concurrent claim must either wait for this reference or reject the write.
 delete from media_internal.orphans where bucket=tg_argv[0] and path=target and claimed_at is null;
 if exists(select from media_internal.orphans where bucket=tg_argv[0] and path=target and claimed_at is not null)
 then raise exception 'Image expired. Please select it again.'; end if;
 return new;
end $$;
revoke all on function media_internal.protect_media() from public,anon,authenticated;
create trigger protect_chart before insert or update of path on public.post_images for each row execute function media_internal.protect_media('charts','path');
create trigger protect_cover before insert or update of image_path on public.groups for each row execute function media_internal.protect_media('group-images','image_path');
create trigger protect_avatar before insert or update of avatar on public.profiles for each row execute function media_internal.protect_media('avatars','avatar');
create trigger protect_qr before insert or update of qr on public.app_settings for each row execute function media_internal.protect_media('qr','qr');
create trigger protect_proof before insert or update of proof on public.payment_requests for each row execute function media_internal.protect_media('proofs','proof');

create view media_internal.unused as
 select o.bucket_id bucket,o.name path,o.id object_id from storage.objects o
 join storage.buckets b on b.id=o.bucket_id and not b.public
 where o.bucket_id in ('charts','group-images','avatars','qr','proofs')
 and o.owner_id=split_part(o.name,'/',1)
 and o.name ~ '^[a-f0-9-]{36}/[0-9]{13}-[a-z0-9]+([.](jpeg|png|webp))?$'
 and o.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp')
 and not exists(select from public.post_images where path=o.name)
 and not exists(select from public.groups where image_path=o.name)
 and not exists(select from public.profiles where avatar=o.name)
 and not exists(select from public.app_settings where qr=o.name)
 and not exists(select from public.payment_requests where proof=o.name);
revoke all on media_internal.unused from public,anon,authenticated;

create function public.claim_unused_media() returns table(bucket_id text,object_path text)
language plpgsql security definer set search_path='' as $$
begin
 if not pg_try_advisory_xact_lock(83980122) then return; end if;
 insert into media_internal.orphans(bucket,path,object_id)
 select u.bucket,u.path,u.object_id from media_internal.unused u
 on conflict do nothing;
 -- Never release a claimed path for reuse. A delayed client must not be able to
 -- save a stale reference, even after a successful delete or a lost response.
 return query
 with candidates as (
   select r.bucket,r.path from media_internal.orphans r
   join media_internal.unused u using(bucket,path,object_id)
   where r.seen_at<=now()-interval '24 hours'
   and (r.claimed_at is null or r.claimed_at<now()-interval '30 minutes')
   order by r.claimed_at nulls first,r.seen_at limit 40 for update of r skip locked
 )
 update media_internal.orphans r set claimed_at=now()
 from candidates c where (r.bucket,r.path)=(c.bucket,c.path)
 returning r.bucket,r.path;
end $$;
revoke all on function public.claim_unused_media() from public,anon,authenticated;
grant execute on function public.claim_unused_media() to service_role;

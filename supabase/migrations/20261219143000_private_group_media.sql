-- Keep objects private even when their group appears in the public plan directory.
alter policy group_view on storage.objects to authenticated using (
 bucket_id='group-images' and (public.is_admin() or exists (
 select 1 from public.groups g where g.image_path=objects.name and public.joined(g.id)
 ))
);
update storage.buckets set file_size_limit=16777216
where id='charts' and not public and file_size_limit=5242880;

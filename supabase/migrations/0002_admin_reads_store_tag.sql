-- Storage upserts need read access to the target path; without this the admin's store tag upload
-- failed with "new row violates row-level security policy".
create policy "admin reads store tag" on storage.objects for select to authenticated
using (bucket_id = 'previews' and (storage.foldername(name))[1] = '_store' and (select public.is_admin()));

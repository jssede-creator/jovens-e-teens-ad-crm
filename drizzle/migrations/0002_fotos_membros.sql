drop policy if exists "avatares_membros_insert" on storage.objects;
create policy "avatares_membros_insert" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'avatares'
    and (storage.foldername(name))[1] = 'membros'
    and public.has_module_access(auth.uid(), 'membros_gerenciar')
  );

drop policy if exists "avatares_membros_update" on storage.objects;
create policy "avatares_membros_update" on storage.objects
  for update to authenticated using (
    bucket_id = 'avatares'
    and (storage.foldername(name))[1] = 'membros'
    and public.has_module_access(auth.uid(), 'membros_gerenciar')
  ) with check (
    bucket_id = 'avatares'
    and (storage.foldername(name))[1] = 'membros'
    and public.has_module_access(auth.uid(), 'membros_gerenciar')
  );

drop policy if exists "avatares_membros_delete" on storage.objects;
create policy "avatares_membros_delete" on storage.objects
  for delete to authenticated using (
    bucket_id = 'avatares'
    and (storage.foldername(name))[1] = 'membros'
    and public.has_module_access(auth.uid(), 'membros_gerenciar')
  );
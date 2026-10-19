-- Manual rollback for 20261018000100_tenant_media_storage.sql.
-- Run BEFORE the tenant foundation rollback.
--
-- Hosted Supabase forbids direct DELETE on storage tables, so this script
-- never deletes storage rows. Required order:
--   1. Back up every tenant-media object.
--   2. Empty the bucket and delete it through the Storage API, for example
--      `node scripts/supabase/storage-cleanup.mjs` (see TENANT_FOUNDATION.md).
--   3. Run this script. It refuses, changing nothing, while the bucket still
--      holds objects or still exists, then drops the OpenView storage policies.

do $$
declare
  remaining bigint;
begin
  select count(*) into remaining from storage.objects where bucket_id = 'tenant-media';
  if remaining > 0 then
    raise exception 'storage bucket tenant-media still holds % object(s); refusing to roll back', remaining
      using errcode = '55000',
            hint = 'Back up the objects, then empty and delete the bucket through the Storage API before re-running.';
  end if;
  if exists (select 1 from storage.buckets where id = 'tenant-media') then
    raise exception 'storage bucket tenant-media still exists; refusing to roll back'
      using errcode = '55000',
            hint = 'Delete the empty bucket through the Storage API, then re-run. This script never deletes storage rows directly.';
  end if;
end
$$;

drop policy if exists openview_tenant_media_insert on storage.objects;
drop policy if exists openview_tenant_media_select on storage.objects;
drop function if exists app_private.media_path_allows(text, text, text);

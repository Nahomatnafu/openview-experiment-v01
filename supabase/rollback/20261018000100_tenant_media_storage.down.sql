-- Manual rollback for 20261018000100_tenant_media_storage.sql.
-- Run BEFORE the tenant foundation rollback. Back up and empty the bucket
-- through the Storage API first: deleting the bucket row fails while objects
-- still reference it, which is intentional.
-- Hosted Supabase may also reject direct DELETE on storage tables; if so,
-- delete the empty bucket through the Storage API instead of the last line.

drop policy if exists openview_tenant_media_insert on storage.objects;
drop policy if exists openview_tenant_media_select on storage.objects;
drop function if exists app_private.media_path_allows(text, text, text);
delete from storage.buckets where id = 'tenant-media';

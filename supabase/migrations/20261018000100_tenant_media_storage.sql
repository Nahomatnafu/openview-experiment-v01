-- OpenView private tenant media bucket.
-- PROVISIONAL: shared contract pending Codex integration review.
--
-- Object keys: <tenant_id>/<space_id>/<file>. Both IDs must be lowercase UUIDs
-- and the space must belong to that tenant, so a guessed ID from another
-- tenant or a mismatched tenant/space pair is denied. Editors reach only the
-- spaces assigned to them. Stored objects are immutable to clients: there are
-- no update or delete policies, so upsert and deletion are reserved for
-- server retention jobs using the service role.
--
-- The bucket MIME allowlist trusts the declared content type. Server-side
-- verification of real image type, size and dimensions is remaining P2 work.

-- Never adopt a pre-existing bucket silently. A public bucket bypasses object
-- RLS for retrieval, so an existing tenant-media bucket must already match
-- every invariant and be empty; otherwise abort for a human to investigate.
do $$
declare
  existing storage.buckets%rowtype;
  expected_types constant text[] := array['image/jpeg', 'image/png', 'image/webp'];
  existing_types text[];
begin
  select * into existing from storage.buckets where id = 'tenant-media';
  if not found then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('tenant-media', 'tenant-media', false, 52428800, expected_types);
    return;
  end if;
  select coalesce(array_agg(t order by t), '{}') into existing_types
    from unnest(existing.allowed_mime_types) as t;
  if existing.name is distinct from 'tenant-media'
     or existing.public is distinct from false
     or existing.file_size_limit is distinct from 52428800
     or existing.allowed_mime_types is null
     or existing_types is distinct from expected_types then
    raise exception 'storage bucket tenant-media already exists with a different configuration (public=%, file_size_limit=%, allowed_mime_types=%); refusing to adopt it',
      existing.public, existing.file_size_limit, existing.allowed_mime_types
      using errcode = '55000',
            hint = 'Inspect who created it. Make it private with the expected limits, or move its contents and delete it, then re-run.';
  end if;
  if exists (select 1 from storage.objects o where o.bucket_id = 'tenant-media') then
    raise exception 'storage bucket tenant-media already contains objects; refusing to adopt it'
      using errcode = '55000',
            hint = 'An existing bucket with content was not created by this migration. Investigate before re-running.';
  end if;
end
$$;

create function app_private.media_path_allows(p_bucket text, p_name text, p_permission text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  parts text[] := string_to_array(p_name, '/');
  uuid_pattern constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if p_bucket is distinct from 'tenant-media'
     or p_permission not in ('media.read', 'media.write')
     or coalesce(array_length(parts, 1), 0) < 3
     or '' = any (parts) or '.' = any (parts) or '..' = any (parts)
     or parts[1] !~ uuid_pattern or parts[2] !~ uuid_pattern then
    return false;
  end if;
  return exists (
      select 1 from public.spaces s
      where s.tenant_id = parts[1]::uuid and s.id = parts[2]::uuid
    )
    and app_private.space_permission(parts[1]::uuid, parts[2]::uuid, p_permission);
end
$$;

revoke all on function app_private.media_path_allows(text, text, text) from public, anon, authenticated;
grant execute on function app_private.media_path_allows(text, text, text) to authenticated, service_role;

create policy openview_tenant_media_select on storage.objects for select to authenticated
  using (bucket_id = 'tenant-media'
         and app_private.media_path_allows(bucket_id, name, 'media.read'));

create policy openview_tenant_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'tenant-media'
              and app_private.media_path_allows(bucket_id, name, 'media.write'));

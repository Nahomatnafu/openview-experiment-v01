-- OpenView private tenant media bucket.
-- PROVISIONAL: shared contract pending Codex integration review.
--
-- Object keys: <tenant_id>/<space_id>/<file>. Both IDs must be UUIDs and the
-- space must belong to that tenant, so a guessed ID from another tenant or a
-- mismatched tenant/space pair is denied. Stored objects are immutable to
-- clients: there are no update or delete policies, so upsert and deletion are
-- reserved for server retention jobs using the service role.
--
-- The bucket MIME allowlist trusts the declared content type. Server-side
-- verification of real image type, size and dimensions is remaining P2 work.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tenant-media', 'tenant-media', false, 52428800,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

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
    and public.has_tenant_permission(parts[1]::uuid, p_permission);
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

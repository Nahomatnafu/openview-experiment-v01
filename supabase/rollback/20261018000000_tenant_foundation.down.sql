-- Manual rollback for 20261018000000_tenant_foundation.sql.
-- DESTROYS tenant, membership, invitation, operator, audit and space rows.
-- Intended for disposable or staging databases. Export audit_events and all
-- tenant data first, run the storage rollback before this file, then remove
-- the two migration versions from supabase_migrations.schema_migrations if
-- the Supabase CLI tracked them.

-- Dropping app_private would cascade into the storage policies, so refuse
-- until the storage rollback has run.
do $$
begin
  if exists (select 1 from storage.buckets where id = 'tenant-media')
     or exists (select 1 from pg_policies
                where schemaname = 'storage' and policyname like 'openview_tenant_media%') then
    raise exception 'tenant-media storage is still installed; run the storage rollback first'
      using errcode = '55000';
  end if;
end
$$;

drop function if exists public.record_service_audit(uuid, text, text, text, jsonb);
drop function if exists public.admin_revoke_operator_access(uuid);
drop function if exists public.admin_grant_operator_access(uuid, uuid, text, interval);
drop function if exists public.admin_create_tenant(text, text, interval);
drop function if exists public.accept_tenant_invitation(text);
drop function if exists public.revoke_tenant_invitation(uuid);
drop function if exists public.create_tenant_invitation(uuid, text, text, interval);

drop table if exists public.space_assignments;
drop table if exists public.spaces;
drop table if exists public.audit_events;
drop table if exists public.operator_assignments;
drop table if exists public.tenant_invitations;
drop table if exists public.tenant_memberships;
drop table if exists public.platform_staff;
drop table if exists public.tenants;

drop function if exists public.has_space_permission(uuid, text);
drop function if exists public.has_tenant_permission(uuid, text);
drop schema if exists app_private cascade;

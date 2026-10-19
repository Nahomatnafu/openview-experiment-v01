-- OpenView P1 tenant and authorization foundation.
-- PROVISIONAL: shared contract pending Codex integration review.
--
-- Requires Supabase's auth schema (auth.users, auth.uid(), auth.jwt()) and the
-- anon, authenticated and service_role database roles. service_role bypasses
-- RLS and must only be used by narrowly scoped server/worker code.
--
-- Rules enforced here rather than in UI code:
-- * One paying client account is one tenant. Tenant scope always comes from
--   rows in this database, never from a client-supplied role or claim.
-- * Client roles (owner, editor, reviewer) can never generate AI or publish.
-- * Editors work only in spaces an owner assigned to them; owners, reviewers
--   and assigned operators have account-wide space access.
-- * OpenView operators reach tenant data only through an explicit, expiring,
--   revocable operator_assignments row and an aal2 (MFA) session.
-- * Privileged changes go through audited security-definer functions.

create schema if not exists app_private;
revoke all on schema app_private from public;
-- Policies evaluate helper functions as the querying role. app_private is not
-- an API-exposed schema, so usage here does not publish these functions.
grant usage on schema app_private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id) on delete set null
);

-- OpenView staff. Bootstrapped by the service role; never client-editable.
create table public.platform_staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'operator')),
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.tenant_memberships (
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'reviewer')),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (tenant_id, user_id)
);
create index tenant_memberships_user_idx on public.tenant_memberships (user_id);

create table public.tenant_invitations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  email text not null check (
    email = lower(btrim(email))
    and char_length(email) between 3 and 320
    and position('@' in email) > 1
  ),
  role text not null check (role in ('owner', 'editor', 'reviewer')),
  -- SHA-256 of the one-time token. The token itself is never stored.
  token_hash bytea not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by uuid references auth.users (id) on delete set null,
  revoked_at timestamptz,
  check (expires_at > created_at)
);
create unique index tenant_invitations_open_idx
  on public.tenant_invitations (tenant_id, email)
  where accepted_at is null and revoked_at is null;

create table public.operator_assignments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  operator_id uuid not null references public.platform_staff (user_id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) between 1 and 500),
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at > created_at)
);
create index operator_assignments_lookup_idx
  on public.operator_assignments (operator_id, tenant_id);

-- Append-only. No foreign keys, so evidence survives user/tenant deletion.
create table public.audit_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  actor_kind text not null check (actor_kind in ('member', 'operator', 'admin', 'user', 'service')),
  tenant_id uuid,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb
);
create index audit_events_tenant_idx on public.audit_events (tenant_id, occurred_at desc);

-- Minimal tenant-owned content table. Later space-scoped tables must reference
-- (tenant_id, space_id) -> spaces (tenant_id, id) so a guessed ID from another
-- tenant cannot be linked.
create table public.spaces (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  revision integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, id)
);

-- Architecture: "client editor: own assigned spaces". Composite keys make the
-- space and the editor's membership belong to the same tenant, so a guessed
-- space or user from another tenant cannot be assigned.
create table public.space_assignments (
  tenant_id uuid not null,
  space_id uuid not null,
  user_id uuid not null,
  granted_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (space_id, user_id),
  foreign key (tenant_id, space_id) references public.spaces (tenant_id, id) on delete cascade,
  foreign key (tenant_id, user_id) references public.tenant_memberships (tenant_id, user_id) on delete cascade
);
create index space_assignments_user_idx on public.space_assignments (user_id, tenant_id);

-- ---------------------------------------------------------------------------
-- Authorization helpers (single source of truth for every policy)
-- ---------------------------------------------------------------------------

-- Permission matrix. Mirrored by src/lib/auth/permissions.ts; a database test
-- fails if the two disagree. 'operator' is reachable only via an assignment.
create function app_private.role_grants(p_role text, p_permission text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce((
    select p_role = any (g.roles)
    from (values
      ('tenant.read',     array['owner', 'editor', 'reviewer', 'operator']),
      ('member.read',     array['owner', 'editor', 'reviewer', 'operator']),
      ('member.manage',   array['owner']),
      ('space.read',      array['owner', 'editor', 'reviewer', 'operator']),
      ('space.create',    array['owner', 'operator']),
      ('space.update',    array['owner', 'editor', 'operator']),
      ('space.delete',    array['owner']),
      ('media.read',      array['owner', 'editor', 'reviewer', 'operator']),
      ('media.write',     array['owner', 'editor', 'operator']),
      ('hotspot.write',   array['owner', 'editor', 'operator']),
      ('review.approve',  array['owner', 'reviewer']),
      ('ai.generate',     array['operator']),
      ('release.publish', array['operator']),
      ('audit.read',      array['owner'])
    ) as g (permission, roles)
    where g.permission = p_permission
  ), false)
$$;

create function app_private.is_known_permission(p_permission text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_permission = any (array[
    'tenant.read', 'member.read', 'member.manage', 'space.read', 'space.create',
    'space.update', 'space.delete', 'media.read', 'media.write', 'hotspot.write',
    'review.approve', 'ai.generate', 'release.publish', 'audit.read'
  ])
$$;

-- Space-scoped permissions. Editors hold them only in assigned spaces; every
-- other role that holds them holds them account-wide.
create function app_private.is_space_permission(p_permission text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_permission = any (array[
    'space.read', 'space.update', 'media.read', 'media.write', 'hotspot.write'
  ])
$$;

create function app_private.role_grants_tenant_wide(p_role text, p_permission text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select app_private.role_grants(p_role, p_permission)
    and not (p_role = 'editor' and app_private.is_space_permission(p_permission))
$$;

create function app_private.session_is_mfa()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
$$;

create function app_private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.session_is_mfa() and exists (
    select 1 from public.platform_staff s
    where s.user_id = (select auth.uid()) and s.role = 'admin'
  )
$$;

create function app_private.has_operator_assignment(p_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.session_is_mfa() and exists (
    select 1
    from public.operator_assignments a
    join public.platform_staff s on s.user_id = a.operator_id
    where a.tenant_id = p_tenant
      and a.operator_id = (select auth.uid())
      and a.revoked_at is null
      and a.expires_at > now()
  )
$$;

create function app_private.member_role(p_tenant uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.tenant_memberships m
  where m.tenant_id = p_tenant and m.user_id = (select auth.uid())
$$;

create function public.has_tenant_permission(p_tenant uuid, p_permission text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app_private.is_known_permission(p_permission) then
    raise exception 'unknown permission %', p_permission using errcode = '22023';
  end if;
  if (select auth.uid()) is null or p_tenant is null then
    return false;
  end if;
  return coalesce(app_private.role_grants_tenant_wide(app_private.member_role(p_tenant), p_permission), false)
    or (app_private.has_operator_assignment(p_tenant)
        and app_private.role_grants('operator', p_permission));
end
$$;

-- Space-level check: account-wide grants, or an editor's assignment. Takes
-- the row's own tenant so policies work during INSERT ... RETURNING, when the
-- new row is not yet visible to a lookup. The assignment must match both IDs,
-- and assignments can only exist for a space inside their tenant.
create function app_private.space_permission(p_tenant uuid, p_space uuid, p_permission text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not app_private.is_space_permission(p_permission) then
    raise exception 'not a space permission: %', p_permission using errcode = '22023';
  end if;
  if (select auth.uid()) is null or p_tenant is null or p_space is null then
    return false;
  end if;
  return public.has_tenant_permission(p_tenant, p_permission)
    or (app_private.member_role(p_tenant) = 'editor'
        and app_private.role_grants('editor', p_permission)
        and exists (
          select 1 from public.space_assignments a
          where a.tenant_id = p_tenant and a.space_id = p_space
            and a.user_id = (select auth.uid())
        ));
end
$$;

-- RPC form for server code: the tenant is looked up, never supplied.
create function public.has_space_permission(p_space uuid, p_permission text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tenant uuid;
begin
  if not app_private.is_space_permission(p_permission) then
    raise exception 'not a space permission: %', p_permission using errcode = '22023';
  end if;
  select s.tenant_id into tenant from public.spaces s where s.id = p_space;
  return coalesce(app_private.space_permission(tenant, p_space, p_permission), false);
end
$$;

create function app_private.is_tenant_editor(p_tenant uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.tenant_memberships m
    where m.tenant_id = p_tenant and m.user_id = p_user and m.role = 'editor'
  )
$$;

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------

create function app_private.actor_kind(p_tenant uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then 'service'
    when p_tenant is not null and app_private.member_role(p_tenant) is not null then 'member'
    when p_tenant is not null and app_private.has_operator_assignment(p_tenant) then 'operator'
    when app_private.is_platform_admin() then 'admin'
    else 'user'
  end
$$;

create function app_private.record_audit(
  p_tenant uuid, p_action text, p_target_type text, p_target_id text, p_details jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_events (actor_id, actor_kind, tenant_id, action, target_type, target_id, details)
  values ((select auth.uid()), app_private.actor_kind(p_tenant), p_tenant, p_action,
          p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb))
$$;

create function app_private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_row jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'token_hash' end;
  new_row jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'token_hash' end;
  row_data jsonb := coalesce(new_row, old_row);
  tenant uuid := case
    when tg_table_name = 'tenants' then (row_data ->> 'id')::uuid
    else (row_data ->> 'tenant_id')::uuid
  end;
  target text := coalesce(row_data ->> 'id', row_data ->> 'user_id');
begin
  perform app_private.record_audit(
    tenant,
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    target,
    jsonb_strip_nulls(jsonb_build_object('old', old_row, 'new', new_row))
  );
  return null;
end
$$;

create trigger audit_tenants after insert or update or delete on public.tenants
  for each row execute function app_private.audit_row_change();
create trigger audit_platform_staff after insert or update or delete on public.platform_staff
  for each row execute function app_private.audit_row_change();
create trigger audit_tenant_memberships after insert or update or delete on public.tenant_memberships
  for each row execute function app_private.audit_row_change();
create trigger audit_tenant_invitations after insert or update or delete on public.tenant_invitations
  for each row execute function app_private.audit_row_change();
create trigger audit_operator_assignments after insert or update or delete on public.operator_assignments
  for each row execute function app_private.audit_row_change();
create trigger audit_spaces after insert or update or delete on public.spaces
  for each row execute function app_private.audit_row_change();
create trigger audit_space_assignments after insert or update or delete on public.space_assignments
  for each row execute function app_private.audit_row_change();

-- Defense in depth: API roles have no UPDATE/DELETE/TRUNCATE privilege on
-- audit_events, and this trigger also stops the table owner's ordinary
-- statements. The owner or a superuser can still disable it, so the guarantee
-- holds within the database-owner trust boundary, not beyond it. Retention or
-- archival must be a separately reviewed owner-level migration.
create function app_private.audit_events_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_events is append-only' using errcode = '42501';
end
$$;

create trigger audit_events_no_update_delete before update or delete on public.audit_events
  for each row execute function app_private.audit_events_append_only();
create trigger audit_events_no_truncate before truncate on public.audit_events
  for each statement execute function app_private.audit_events_append_only();

-- ---------------------------------------------------------------------------
-- Space write invariants
-- ---------------------------------------------------------------------------

create function app_private.spaces_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := (select auth.uid());
    new.created_at := now();
    new.updated_at := now();
    new.revision := 0;
  else
    if new.id <> old.id or new.tenant_id <> old.tenant_id then
      raise exception 'a space cannot move between tenants' using errcode = '42501';
    end if;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_at := now();
    new.revision := old.revision + 1;
  end if;
  return new;
end
$$;

create trigger spaces_before_write before insert or update on public.spaces
  for each row execute function app_private.spaces_before_write();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.tenants enable row level security;
alter table public.platform_staff enable row level security;
alter table public.tenant_memberships enable row level security;
alter table public.tenant_invitations enable row level security;
alter table public.operator_assignments enable row level security;
alter table public.audit_events enable row level security;
alter table public.spaces enable row level security;
alter table public.space_assignments enable row level security;

create policy tenants_select on public.tenants for select to authenticated
  using (public.has_tenant_permission(id, 'tenant.read') or app_private.is_platform_admin());

create policy platform_staff_select on public.platform_staff for select to authenticated
  using (user_id = (select auth.uid()) or app_private.is_platform_admin());

create policy memberships_select on public.tenant_memberships for select to authenticated
  using (user_id = (select auth.uid()) or public.has_tenant_permission(tenant_id, 'member.read'));
-- Owners manage non-owner members; any member may leave unless an owner.
-- Owner changes require the service role or an admin workflow.
create policy memberships_update on public.tenant_memberships for update to authenticated
  using (role <> 'owner' and public.has_tenant_permission(tenant_id, 'member.manage'))
  with check (role <> 'owner' and public.has_tenant_permission(tenant_id, 'member.manage'));
create policy memberships_delete on public.tenant_memberships for delete to authenticated
  using (
    role <> 'owner'
    and (user_id = (select auth.uid()) or public.has_tenant_permission(tenant_id, 'member.manage'))
  );

create policy invitations_select on public.tenant_invitations for select to authenticated
  using (public.has_tenant_permission(tenant_id, 'member.manage') or app_private.is_platform_admin());

-- Owners can see which operators hold access to their account.
create policy operator_assignments_select on public.operator_assignments for select to authenticated
  using (
    operator_id = (select auth.uid())
    or app_private.is_platform_admin()
    or public.has_tenant_permission(tenant_id, 'member.manage')
  );

create policy audit_events_select on public.audit_events for select to authenticated
  using (
    app_private.is_platform_admin()
    or (tenant_id is not null and public.has_tenant_permission(tenant_id, 'audit.read'))
  );

create policy spaces_select on public.spaces for select to authenticated
  using (app_private.space_permission(tenant_id, id, 'space.read'));
create policy spaces_insert on public.spaces for insert to authenticated
  with check (public.has_tenant_permission(tenant_id, 'space.create'));
create policy spaces_update on public.spaces for update to authenticated
  using (app_private.space_permission(tenant_id, id, 'space.update'))
  with check (app_private.space_permission(tenant_id, id, 'space.update'));
create policy spaces_delete on public.spaces for delete to authenticated
  using (public.has_tenant_permission(tenant_id, 'space.delete'));

-- Owners assign editors to spaces; editors see their own assignments.
create policy space_assignments_select on public.space_assignments for select to authenticated
  using (user_id = (select auth.uid()) or public.has_tenant_permission(tenant_id, 'member.manage'));
create policy space_assignments_insert on public.space_assignments for insert to authenticated
  with check (
    public.has_tenant_permission(tenant_id, 'member.manage')
    and app_private.is_tenant_editor(tenant_id, user_id)
  );
create policy space_assignments_delete on public.space_assignments for delete to authenticated
  using (public.has_tenant_permission(tenant_id, 'member.manage'));

-- ---------------------------------------------------------------------------
-- Privileges. Supabase grants broad default privileges on public tables and
-- functions; revoke them and grant only what the policies above expect.
-- ---------------------------------------------------------------------------

revoke all on public.tenants, public.platform_staff, public.tenant_memberships,
  public.tenant_invitations, public.operator_assignments, public.audit_events,
  public.spaces, public.space_assignments from public, anon, authenticated, service_role;
-- Sequence privileges are separate from table privileges and RLS. Only the
-- table owner (through the audited append path) needs this sequence.
revoke all on sequence public.audit_events_id_seq from public, anon, authenticated, service_role;

grant select on public.tenants, public.platform_staff, public.tenant_memberships,
  public.operator_assignments, public.audit_events to authenticated;
grant update (role) on public.tenant_memberships to authenticated;
grant delete on public.tenant_memberships to authenticated;
-- token_hash is deliberately not selectable.
grant select (id, tenant_id, email, role, invited_by, created_at, expires_at,
  accepted_at, accepted_by, revoked_at) on public.tenant_invitations to authenticated;
grant select, delete on public.spaces to authenticated;
grant insert (tenant_id, name) on public.spaces to authenticated;
grant update (name) on public.spaces to authenticated;
grant select, delete on public.space_assignments to authenticated;
grant insert (tenant_id, space_id, user_id) on public.space_assignments to authenticated;

-- Server workers: ordinary row operations only (no TRUNCATE, REFERENCES or
-- TRIGGER). audit_events is read-only for them; they append through
-- record_service_audit.
grant select, insert, update, delete on public.tenants, public.platform_staff,
  public.tenant_memberships, public.tenant_invitations, public.operator_assignments,
  public.spaces, public.space_assignments to service_role;
grant select on public.audit_events to service_role;

-- ---------------------------------------------------------------------------
-- Audited workflows
-- ---------------------------------------------------------------------------

create function app_private.new_invitation_token()
returns text
language sql
volatile
set search_path = ''
as $$
  -- Two version-4 UUIDs: 244 random bits from the server's CSPRNG.
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
$$;

create function app_private.token_digest(p_token text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select sha256(convert_to(p_token, 'UTF8'))
$$;

create function app_private.issue_invitation(
  p_tenant uuid, p_email text, p_role text, p_valid_for interval
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized text := lower(btrim(p_email));
  token text := app_private.new_invitation_token();
begin
  if p_valid_for is null or p_valid_for <= interval '0' or p_valid_for > interval '14 days' then
    raise exception 'invitations must expire within 14 days' using errcode = '22023';
  end if;
  -- Expired open invitations no longer block a fresh one.
  update public.tenant_invitations
    set revoked_at = now()
    where tenant_id = p_tenant and email = normalized
      and accepted_at is null and revoked_at is null and expires_at <= now();
  if exists (
    select 1 from public.tenant_invitations
    where tenant_id = p_tenant and email = normalized
      and accepted_at is null and revoked_at is null
  ) then
    raise exception 'an invitation is already pending for this email' using errcode = '23505';
  end if;
  insert into public.tenant_invitations (tenant_id, email, role, token_hash, invited_by, expires_at)
    values (p_tenant, normalized, p_role, app_private.token_digest(token),
            (select auth.uid()), now() + p_valid_for);
  return token;
end
$$;

-- Client owners invite editors and reviewers. Owner invitations come from an
-- OpenView admin. Returns the one-time token; deliver it out of band.
create function public.create_tenant_invitation(
  p_tenant uuid, p_email text, p_role text, p_valid_for interval default interval '7 days'
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_role not in ('owner', 'editor', 'reviewer') then
    raise exception 'invalid role' using errcode = '22023';
  end if;
  if app_private.is_platform_admin() then
    null;
  elsif p_role = 'owner' or not public.has_tenant_permission(p_tenant, 'member.manage') then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  return app_private.issue_invitation(p_tenant, p_email, p_role, p_valid_for);
end
$$;

create function public.revoke_tenant_invitation(p_invitation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  tenant uuid;
begin
  select tenant_id into tenant from public.tenant_invitations where id = p_invitation;
  if tenant is null
     or not (app_private.is_platform_admin() or public.has_tenant_permission(tenant, 'member.manage')) then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  update public.tenant_invitations set revoked_at = now()
    where id = p_invitation and accepted_at is null and revoked_at is null;
end
$$;

-- Accepting requires a signed-in user whose confirmed account email matches.
-- Every failure returns the same message to avoid confirming token validity.
create function public.accept_tenant_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  account_email text;
  confirmed timestamptz;
  invitation public.tenant_invitations%rowtype;
begin
  if uid is null then
    raise exception 'sign in to accept an invitation' using errcode = '42501';
  end if;
  select lower(u.email), u.email_confirmed_at into account_email, confirmed
    from auth.users u where u.id = uid;
  select * into invitation from public.tenant_invitations
    where token_hash = app_private.token_digest(coalesce(p_token, ''))
    for update;
  if invitation.id is null
     or invitation.accepted_at is not null
     or invitation.revoked_at is not null
     or invitation.expires_at <= now()
     or confirmed is null
     or account_email is distinct from invitation.email
     or exists (select 1 from public.tenant_memberships m
                where m.tenant_id = invitation.tenant_id and m.user_id = uid) then
    raise exception 'invitation is invalid or expired' using errcode = '42501';
  end if;
  insert into public.tenant_memberships (tenant_id, user_id, role, invited_by)
    values (invitation.tenant_id, uid, invitation.role, invitation.invited_by);
  update public.tenant_invitations set accepted_at = now(), accepted_by = uid
    where id = invitation.id;
  return invitation.tenant_id;
end
$$;

-- Invite-only provisioning: an MFA-verified OpenView admin creates the tenant
-- and an owner invitation. There is no self-service tenant creation.
create function public.admin_create_tenant(
  p_name text, p_owner_email text, p_valid_for interval default interval '7 days'
)
returns table (tenant_id uuid, owner_invitation_token text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_tenant uuid;
begin
  if not app_private.is_platform_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  insert into public.tenants (name, created_by) values (btrim(p_name), (select auth.uid()))
    returning id into new_tenant;
  return query select new_tenant,
    app_private.issue_invitation(new_tenant, p_owner_email, 'owner', p_valid_for);
end
$$;

create function public.admin_grant_operator_access(
  p_tenant uuid, p_operator uuid, p_reason text, p_valid_for interval default interval '8 hours'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  assignment uuid;
begin
  if not app_private.is_platform_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_valid_for is null or p_valid_for <= interval '0' or p_valid_for > interval '30 days' then
    raise exception 'operator access must expire within 30 days' using errcode = '22023';
  end if;
  if not exists (select 1 from public.platform_staff where user_id = p_operator) then
    raise exception 'operator access requires an OpenView staff account' using errcode = '22023';
  end if;
  insert into public.operator_assignments (tenant_id, operator_id, reason, granted_by, expires_at)
    values (p_tenant, p_operator, btrim(p_reason), (select auth.uid()), now() + p_valid_for)
    returning id into assignment;
  return assignment;
end
$$;

create function public.admin_revoke_operator_access(p_assignment uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not app_private.is_platform_admin() then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  update public.operator_assignments set revoked_at = now()
    where id = p_assignment and revoked_at is null;
end
$$;

-- Controlled append path for server workers (service role), e.g. the future
-- media gateway logging operator reads. The actor is always recorded as the
-- service; callers cannot claim to be a member or operator.
create function public.record_service_audit(
  p_tenant uuid, p_action text, p_target_type text, p_target_id text,
  p_details jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if p_action is null or char_length(p_action) > 100
     or p_action !~ '^service[.][a-z_]+([.][a-z_]+)*$'
     or p_target_type is null or char_length(p_target_type) not between 1 and 100 then
    raise exception 'invalid audit event' using errcode = '22023';
  end if;
  insert into public.audit_events (actor_id, actor_kind, tenant_id, action, target_type, target_id, details)
    values (null, 'service', p_tenant, p_action, p_target_type, p_target_id,
            coalesce(p_details, '{}'::jsonb));
end
$$;

-- Postgres grants EXECUTE to PUBLIC and Supabase adds anon/authenticated by
-- default. Lock every function down, then expose only the API surface.
revoke all on all functions in schema app_private from public, anon, authenticated;
revoke all on function
  public.has_tenant_permission(uuid, text),
  public.has_space_permission(uuid, text),
  public.create_tenant_invitation(uuid, text, text, interval),
  public.revoke_tenant_invitation(uuid),
  public.accept_tenant_invitation(text),
  public.admin_create_tenant(text, text, interval),
  public.admin_grant_operator_access(uuid, uuid, text, interval),
  public.admin_revoke_operator_access(uuid)
  from public, anon;
revoke all on function public.record_service_audit(uuid, text, text, text, jsonb)
  from public, anon, authenticated;

-- Helpers used inside RLS policies run as the querying role.
grant execute on function app_private.is_platform_admin(),
  app_private.is_tenant_editor(uuid, uuid),
  app_private.space_permission(uuid, uuid, text) to authenticated;
grant execute on function
  public.has_tenant_permission(uuid, text),
  public.has_space_permission(uuid, text),
  public.create_tenant_invitation(uuid, text, text, interval),
  public.revoke_tenant_invitation(uuid),
  public.accept_tenant_invitation(text),
  public.admin_create_tenant(text, text, interval),
  public.admin_grant_operator_access(uuid, uuid, text, interval),
  public.admin_revoke_operator_access(uuid)
  to authenticated, service_role;
grant execute on all functions in schema app_private to service_role;
grant execute on function public.record_service_audit(uuid, text, text, text, jsonb) to service_role;

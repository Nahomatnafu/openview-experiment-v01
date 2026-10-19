// Mirrors app_private.role_grants in
// supabase/migrations/20261018000000_tenant_foundation.sql. The database is
// authoritative; supabase/tests/tenant-isolation.test.ts fails if they differ.
// Use this only for UI hints. Authorization decisions must ask the database.

export const tenantRoles = ["owner", "editor", "reviewer"] as const;
export type TenantRole = (typeof tenantRoles)[number];

// "operator" is never a membership; it requires an active, MFA-backed
// operator assignment for the tenant.
export type AccessRole = TenantRole | "operator";
export const accessRoles: readonly AccessRole[] = [...tenantRoles, "operator"];

export const permissionGrants = {
  "tenant.read": ["owner", "editor", "reviewer", "operator"],
  "member.read": ["owner", "editor", "reviewer", "operator"],
  "member.manage": ["owner"],
  "space.read": ["owner", "editor", "reviewer", "operator"],
  "space.create": ["owner", "operator"],
  "space.update": ["owner", "editor", "operator"],
  "space.delete": ["owner"],
  "media.read": ["owner", "editor", "reviewer", "operator"],
  "media.write": ["owner", "editor", "operator"],
  "hotspot.write": ["owner", "editor", "operator"],
  "review.approve": ["owner", "reviewer"],
  "ai.generate": ["operator"],
  "release.publish": ["operator"],
  "audit.read": ["owner"],
} as const satisfies Record<string, readonly AccessRole[]>;

export type Permission = keyof typeof permissionGrants;
export const permissions = Object.keys(permissionGrants) as Permission[];

export function isPermission(value: unknown): value is Permission {
  return typeof value === "string" && Object.hasOwn(permissionGrants, value);
}

export function roleGrants(role: AccessRole, permission: Permission): boolean {
  return (permissionGrants[permission] as readonly AccessRole[]).includes(role);
}

// Mirrors app_private.is_space_permission. Editors hold these only in spaces
// an owner assigned to them (public.has_space_permission); other roles that
// hold them hold them account-wide.
export const spacePermissions = [
  "space.read",
  "space.update",
  "media.read",
  "media.write",
  "hotspot.write",
] as const satisfies readonly Permission[];
export type SpacePermission = (typeof spacePermissions)[number];

export function isSpacePermission(value: unknown): value is SpacePermission {
  return (spacePermissions as readonly unknown[]).includes(value);
}

// Mirrors app_private.role_grants_tenant_wide: what has_tenant_permission
// returns for a role, without any space assignment.
export function grantsTenantWide(role: AccessRole, permission: Permission): boolean {
  return (
    roleGrants(role, permission) &&
    !(role === "editor" && isSpacePermission(permission))
  );
}

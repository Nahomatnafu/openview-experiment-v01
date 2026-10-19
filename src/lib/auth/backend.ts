import type { VerifiedRequestSession } from "../platform/session-contract";
import { createUserJwtClient } from "../supabase/clients";
import { getSupabaseConfig, type SupabaseConfig } from "../supabase/config";
import type { AuthorizationBackend, VerifiedSession } from "./authorize";
import type { Permission, SpacePermission } from "./permissions";
import { getVerifiedRequestSession } from "./request-session";

export class PermissionCheckError extends Error {
  constructor() {
    super("Permission check failed.");
    this.name = "PermissionCheckError";
  }
}

/**
 * Concrete AuthorizationBackend. Permission RPCs run as the verified caller
 * (their JWT), so has_tenant_permission/has_space_permission see the same
 * auth.uid() and aal as RLS. A provider error throws (fail closed); only a
 * literal true grants.
 */
export function createSupabaseAuthorizationBackend(
  resolveSession: () => Promise<VerifiedRequestSession | null>,
  config: SupabaseConfig | null,
): AuthorizationBackend {
  let pending: Promise<VerifiedRequestSession | null> | undefined;
  const session = () => (pending ??= resolveSession());

  async function rpc(name: string, args: Record<string, string>): Promise<boolean> {
    const verified = await session();
    if (!verified || !config) return false;
    const { data, error } = await createUserJwtClient(config, verified.accessToken).rpc(name, args);
    if (error) throw new PermissionCheckError();
    return data === true;
  }

  return {
    async verifySession(): Promise<VerifiedSession | null> {
      const verified = await session();
      return verified ? { userId: verified.userId, aal: verified.aal } : null;
    },
    hasTenantPermission: (tenantId: string, permission: Permission) =>
      rpc("has_tenant_permission", { p_tenant: tenantId, p_permission: permission }),
    hasSpacePermission: (spaceId: string, permission: SpacePermission) =>
      rpc("has_space_permission", { p_space: spaceId, p_permission: permission }),
  };
}

/** Backend for the current request, for route handlers and Server Actions. */
export function requestAuthorizationBackend(request?: Request): AuthorizationBackend {
  return createSupabaseAuthorizationBackend(
    () => getVerifiedRequestSession(request),
    getSupabaseConfig(),
  );
}

import {
  isPermission,
  isSpacePermission,
  type Permission,
  type SpacePermission,
} from "./permissions";

// Server-side authorization boundary, independent of Next.js. It is not wired
// into routes yet: the app is a static export, so cookie sessions, Proxy and
// Server Actions need the server-runtime migration first (remaining P1 work).
//
// Rules: fail closed, validate identifiers, never accept a role or tenant
// membership from the caller, and let the database decide every permission
// under the caller's own JWT so the same RLS rules apply.

export interface VerifiedSession {
  userId: string;
  // Authenticator assurance level from the verified JWT. aal2 means MFA.
  aal: "aal1" | "aal2";
}

export interface AuthorizationBackend {
  // Must verify the token signature and expiry server-side (for Supabase,
  // auth.getClaims() or auth.getUser()), never just decode a cookie.
  verifySession(): Promise<VerifiedSession | null>;
  // Must call public.has_tenant_permission with the caller's JWT, not with a
  // service-role client.
  hasTenantPermission(tenantId: string, permission: Permission): Promise<boolean>;
  // Must call public.has_space_permission with the caller's JWT. Editors pass
  // only for spaces assigned to them.
  hasSpacePermission(spaceId: string, permission: SpacePermission): Promise<boolean>;
}

export class AuthorizationError extends Error {
  constructor(
    readonly status: 400 | 401 | 403,
    message: string,
  ) {
    super(message);
    this.name = "AuthorizationError";
  }
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

export async function requireSession(
  backend: AuthorizationBackend,
): Promise<VerifiedSession> {
  if (typeof window !== "undefined")
    throw new Error("Authorization checks must run on the server.");
  const session = await backend.verifySession();
  if (!session || !isUuid(session.userId))
    throw new AuthorizationError(401, "Sign in to continue.");
  if (session.aal !== "aal1" && session.aal !== "aal2")
    throw new AuthorizationError(401, "Sign in to continue.");
  return session;
}

export async function requireTenantPermission(
  backend: AuthorizationBackend,
  tenantId: unknown,
  permission: Permission,
): Promise<VerifiedSession & { tenantId: string }> {
  if (!isPermission(permission))
    throw new Error(`Unknown permission: ${String(permission)}`);
  const session = await requireSession(backend);
  // A malformed ID is a client error, but an unknown or foreign tenant is
  // reported exactly like a denied one so tenant IDs cannot be probed.
  if (!isUuid(tenantId))
    throw new AuthorizationError(400, "Invalid client account.");
  if ((await backend.hasTenantPermission(tenantId, permission)) !== true)
    throw new AuthorizationError(403, "You do not have access to this.");
  return { ...session, tenantId };
}

export async function requireSpacePermission(
  backend: AuthorizationBackend,
  spaceId: unknown,
  permission: SpacePermission,
): Promise<VerifiedSession & { spaceId: string }> {
  if (!isSpacePermission(permission))
    throw new Error(`Not a space permission: ${String(permission)}`);
  const session = await requireSession(backend);
  if (!isUuid(spaceId)) throw new AuthorizationError(400, "Invalid space.");
  if ((await backend.hasSpacePermission(spaceId, permission)) !== true)
    throw new AuthorizationError(403, "You do not have access to this.");
  return { ...session, spaceId };
}

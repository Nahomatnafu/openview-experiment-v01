import { createUserJwtClient } from "../supabase/clients";
import type { SupabaseConfig } from "../supabase/config";
import type { VerifiedRequestSession } from "../platform/session-contract";
import type { TenantRole } from "./permissions";

// Read models for the account and operator pages. Every query runs as the
// verified user; RLS decides visibility, and the explicit user filters only
// narrow what RLS already allows (owners can see other members' rows).

export class AccountDataError extends Error {
  constructor() {
    super("Your account details could not be loaded. Try again shortly.");
    this.name = "AccountDataError";
  }
}

export interface Membership {
  tenantId: string;
  tenantName: string;
  role: TenantRole;
}

export interface OperatorAssignment {
  id: string;
  tenantId: string;
  tenantName: string | null;
  reason: string;
  expiresAt: string;
}

function embeddedName(value: unknown): string | null {
  const row = Array.isArray(value) ? value[0] : value;
  const name = row && typeof row === "object" ? (row as { name?: unknown }).name : null;
  return typeof name === "string" ? name : null;
}

export async function listMemberships(
  config: SupabaseConfig,
  session: VerifiedRequestSession,
): Promise<Membership[]> {
  const { data, error } = await createUserJwtClient(config, session.accessToken)
    .from("tenant_memberships")
    .select("tenant_id, role, tenants(name)")
    .eq("user_id", session.userId)
    .order("created_at");
  if (error || !Array.isArray(data)) throw new AccountDataError();
  return data.map((row) => ({
    tenantId: row.tenant_id as string,
    tenantName: embeddedName(row.tenants) ?? "Client account",
    role: row.role as TenantRole,
  }));
}

/** OpenView staff role, or null for client users. */
export async function getStaffRole(
  config: SupabaseConfig,
  session: VerifiedRequestSession,
): Promise<"admin" | "operator" | null> {
  const { data, error } = await createUserJwtClient(config, session.accessToken)
    .from("platform_staff")
    .select("role")
    .eq("user_id", session.userId)
    .maybeSingle();
  if (error) throw new AccountDataError();
  const role = (data as { role?: unknown } | null)?.role;
  return role === "admin" || role === "operator" ? role : null;
}

export async function listActiveOperatorAssignments(
  config: SupabaseConfig,
  session: VerifiedRequestSession,
  now = new Date(),
): Promise<OperatorAssignment[]> {
  const { data, error } = await createUserJwtClient(config, session.accessToken)
    .from("operator_assignments")
    .select("id, tenant_id, reason, expires_at, tenants(name)")
    .eq("operator_id", session.userId)
    .is("revoked_at", null)
    .gt("expires_at", now.toISOString())
    .order("expires_at");
  if (error || !Array.isArray(data)) throw new AccountDataError();
  return data.map((row) => ({
    id: row.id as string,
    tenantId: row.tenant_id as string,
    tenantName: embeddedName(row.tenants),
    reason: row.reason as string,
    expiresAt: row.expires_at as string,
  }));
}

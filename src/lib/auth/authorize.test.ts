import { describe, expect, it, vi } from "vitest";
import {
  AuthorizationError,
  requireSession,
  requireTenantPermission,
  type AuthorizationBackend,
} from "./authorize";
import { roleGrants, tenantRoles } from "./permissions";

// These unit tests cover helper control flow only. Tenant isolation is
// enforced and tested in the database (supabase/tests).
const user = "11111111-1111-4111-8111-111111111111";
const tenant = "22222222-2222-4222-8222-222222222222";

function backend(
  overrides: Partial<AuthorizationBackend> = {},
): AuthorizationBackend {
  return {
    verifySession: async () => ({ userId: user, aal: "aal1" }),
    hasTenantPermission: async () => true,
    ...overrides,
  };
}

async function status(promise: Promise<unknown>) {
  try {
    await promise;
    return "allowed";
  } catch (error) {
    return error instanceof AuthorizationError ? error.status : "threw";
  }
}

describe("server authorization helpers", () => {
  it("rejects missing or malformed sessions", async () => {
    expect(await status(requireSession(backend({ verifySession: async () => null })))).toBe(401);
    expect(
      await status(
        requireSession(backend({ verifySession: async () => ({ userId: "x", aal: "aal1" }) })),
      ),
    ).toBe(401);
  });

  it("validates tenant IDs before asking the database", async () => {
    const check = vi.fn(async () => true);
    const result = await status(
      requireTenantPermission(backend({ hasTenantPermission: check }), "../other", "space.read"),
    );
    expect(result).toBe(400);
    expect(check).not.toHaveBeenCalled();
  });

  it("asks the database and fails closed", async () => {
    const check = vi.fn(async () => false);
    expect(
      await status(requireTenantPermission(backend({ hasTenantPermission: check }), tenant, "media.write")),
    ).toBe(403);
    expect(check).toHaveBeenCalledWith(tenant, "media.write");
    const failing = backend({
      hasTenantPermission: async () => {
        throw new Error("database unavailable");
      },
    });
    expect(await status(requireTenantPermission(failing, tenant, "space.read"))).toBe("threw");
    const truthy = backend({
      hasTenantPermission: async () => "yes" as unknown as boolean,
    });
    expect(await status(requireTenantPermission(truthy, tenant, "space.read"))).toBe(403);
  });

  it("returns the server-verified identity, not caller input", async () => {
    await expect(requireTenantPermission(backend(), tenant, "space.read")).resolves.toEqual({
      userId: user,
      aal: "aal1",
      tenantId: tenant,
    });
  });

  it("grants no client role AI generation or publication", () => {
    for (const role of tenantRoles) {
      expect(roleGrants(role, "ai.generate")).toBe(false);
      expect(roleGrants(role, "release.publish")).toBe(false);
    }
    expect(roleGrants("operator", "ai.generate")).toBe(true);
  });
});

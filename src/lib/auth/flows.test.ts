import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { AuthorizationError, requireSpacePermission, requireTenantPermission } from "./authorize";
import { createSupabaseAuthorizationBackend, PermissionCheckError } from "./backend";
import {
  acceptInvitation,
  confirmEmailLink,
  enrollTotp,
  isEmailOtpType,
  normalizeEmail,
  passwordSignIn,
  updatePassword,
  validateNewPassword,
  verifyTotp,
} from "./flows";
import { operatorGate } from "./gates";
import { isSameOriginMutation } from "./http";
import { safeNextPath } from "./redirect";
import { verifyCookieSession } from "./request-session";
import { handleCodeCallback, handleLogout, handleSessionInfo } from "./routes";
import { CookieJar, FakeSupabase, PUBLISHABLE_KEY, VALID_TOTP, type FakeUser } from "./testing/fake-supabase";
import { toRequestSession } from "./verify";

let fake: FakeSupabase;
let alice: FakeUser;
let bob: FakeUser;
const tenantA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const tenantB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const spaceA = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

beforeEach(async () => {
  fake = await FakeSupabase.create();
  alice = fake.addUser("alice@example.test", "alice-password-1");
  bob = fake.addUser("bob@example.test", "bob-password-12");
  fake.grant(alice.id, tenantA, "space.read", "media.write");
  fake.grant(alice.id, `space:${spaceA}`, "space.read");
  fake.grant(bob.id, tenantB, "space.read");
});

async function signIn(user: FakeUser, password: string) {
  const jar = new CookieJar();
  const result = await passwordSignIn(fake.config(), jar.adapter(), user.email, password);
  if (!result.ok) throw new Error(result.message);
  return { jar, identity: result.identity, staff: result.staff };
}

async function backendFor(jar: CookieJar | null) {
  const config = fake.config();
  const identity = jar ? await verifyCookieSession(jar.adapter(), config) : null;
  return createSupabaseAuthorizationBackend(async () => (identity ? toRequestSession(identity) : null), config);
}

async function status(promise: Promise<unknown>) {
  try {
    await promise;
    return "allowed";
  } catch (error) {
    return error instanceof AuthorizationError ? error.status : (error as Error).name;
  }
}

describe("concrete AuthorizationBackend", () => {
  it("asks the database as the caller, with the caller's own JWT and the publishable key", async () => {
    const { jar, identity } = await signIn(alice, "alice-password-1");
    const backend = await backendFor(jar);
    expect(await status(requireTenantPermission(backend, tenantA, "media.write"))).toBe("allowed");
    expect(await status(requireSpacePermission(backend, spaceA, "space.read"))).toBe("allowed");
    const rpcs = fake.calls.filter((c) => c.path.startsWith("/rest/v1/rpc/"));
    expect(rpcs).toHaveLength(2);
    for (const call of rpcs) {
      expect(call.authorization).toBe(`Bearer ${identity.accessToken}`);
      expect(call.apikey).toBe(PUBLISHABLE_KEY);
    }
  });

  it("denies cross-tenant access and unknown permissions for that user", async () => {
    const { jar } = await signIn(alice, "alice-password-1");
    const backend = await backendFor(jar);
    expect(await status(requireTenantPermission(backend, tenantB, "space.read"))).toBe(403);
    expect(await status(requireTenantPermission(backend, tenantA, "member.manage"))).toBe(403);
    // Bob's session never sees Alice's grants.
    const bobBackend = await backendFor((await signIn(bob, "bob-password-12")).jar);
    expect(await status(requireTenantPermission(bobBackend, tenantA, "space.read"))).toBe(403);
  });

  it("grants only on a literal true from the database", async () => {
    const { jar } = await signIn(alice, "alice-password-1");
    const backend = await backendFor(jar);
    for (const result of ["yes", 1, "true", {}, [true]]) {
      fake.permissionResult = result;
      expect(await backend.hasTenantPermission(tenantA, "space.read"), JSON.stringify(result)).toBe(false);
      expect(await backend.hasSpacePermission(spaceA, "space.read"), JSON.stringify(result)).toBe(false);
    }
  });

  it("returns 401 without a session and never calls the database", async () => {
    const backend = await backendFor(null);
    expect(await status(requireTenantPermission(backend, tenantA, "space.read"))).toBe(401);
    expect(fake.calls.filter((c) => c.path.startsWith("/rest/"))).toHaveLength(0);
  });

  it("fails closed on provider errors", async () => {
    const { jar } = await signIn(alice, "alice-password-1");
    const backend = await backendFor(jar);
    fake.outage = true;
    expect(await status(requireTenantPermission(backend, tenantA, "space.read"))).toBe("PermissionCheckError");
    await expect(backend.hasTenantPermission(tenantA, "space.read")).rejects.toBeInstanceOf(PermissionCheckError);
  });
});

describe("sign-in", () => {
  it("gives the same message for a wrong password and an unknown email", async () => {
    const wrong = await passwordSignIn(fake.config(), new CookieJar().adapter(), alice.email, "nope-nope-nope");
    const unknown = await passwordSignIn(fake.config(), new CookieJar().adapter(), "x@example.test", "nope-nope-nope");
    expect(wrong).toEqual({ ok: false, message: "Email or password is incorrect." });
    expect(unknown).toEqual(wrong);
  });

  it("reports provider outages truthfully and stores no cookies", async () => {
    fake.outage = true;
    const jar = new CookieJar();
    const result = await passwordSignIn(fake.config(), jar.adapter(), alice.email, "alice-password-1");
    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.message).toMatch(/unavailable|could not/);
    expect(jar.values.size).toBe(0);
  });

  it("flags OpenView staff so they are sent to MFA", async () => {
    const operator = fake.addUser("op@openview.test", "operator-password", { staff: "operator" });
    expect((await signIn(operator, "operator-password")).staff).toBe(true);
    expect((await signIn(alice, "alice-password-1")).staff).toBe(false);
  });

  it("normalizes email input", () => {
    expect(normalizeEmail("  Alice@Example.TEST ")).toBe("alice@example.test");
    expect(normalizeEmail("no-at-sign")).toBeNull();
    expect(normalizeEmail(42)).toBeNull();
  });
});

describe("logout and session routes", () => {
  function post(jar: CookieJar, headers: Record<string, string>) {
    return new NextRequest("https://app.test/auth/logout", {
      method: "POST",
      headers: { host: "app.test", cookie: jar.header(), ...headers },
    });
  }

  it("refuses cross-site and Origin-less sign-out requests", async () => {
    const { jar } = await signIn(alice, "alice-password-1");
    const attempts: Record<string, string>[] = [
      { origin: "https://evil.test" },
      { origin: "null" },
      {},
      { "sec-fetch-site": "cross-site" },
    ];
    for (const headers of attempts) {
      const response = await handleLogout(post(jar, headers), fake.config());
      expect(response.status).toBe(403);
      expect(response.headers.get("set-cookie")).toBeNull();
    }
    expect([...fake.sessions.values()].every((s) => !s.revoked)).toBe(true);
  });

  it("signs out: revokes the session, expires cookies, no-store redirect", async () => {
    const { jar } = await signIn(alice, "alice-password-1");
    const response = await handleLogout(post(jar, { origin: "https://app.test" }), fake.config());
    expect(response.status).toBe(303);
    // Relative, so the browser stays on the exact origin it used.
    expect(response.headers.get("location")).toBe("/login?notice=signed-out");
    expect(response.headers.get("cache-control")).toMatch(/no-store/);
    expect(response.headers.get("set-cookie") ?? "").toMatch(/Max-Age=0/i);
    expect([...fake.sessions.values()].every((s) => s.revoked)).toBe(true);
    // The old cookie, if replayed, fails strict verification.
    expect(await verifyCookieSession(jar.adapter(), fake.config(), { strict: true })).toBeNull();
  });

  it("is truthful when the provider cannot confirm sign-out", async () => {
    const { jar } = await signIn(alice, "alice-password-1");
    fake.outage = true;
    const response = await handleLogout(post(jar, { "sec-fetch-site": "same-origin" }), fake.config());
    expect(response.headers.get("location")).toContain("notice=signed-out-locally");
    expect(response.headers.get("set-cookie") ?? "").toMatch(/Max-Age=0/i);
  });

  it("returns safe identity JSON, never the token, and JSON 401 when signed out", async () => {
    const { jar, identity } = await signIn(alice, "alice-password-1");
    const ok = await handleSessionInfo(new NextRequest("https://app.test/auth/session", { headers: { cookie: jar.header() } }), fake.config());
    const text = await ok.text();
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toMatch(/no-store/);
    expect(JSON.parse(text)).toMatchObject({ authenticated: true, userId: alice.id, aal: "aal1" });
    expect(text).not.toContain(identity.accessToken);
    expect(text).not.toMatch(/refresh/i);

    const anon = await handleSessionInfo(new NextRequest("https://app.test/auth/session"), fake.config());
    expect(anon.status).toBe(401);
    expect(anon.headers.get("content-type")).toMatch(/json/);
    expect(await anon.json()).toEqual({ authenticated: false });
  });

  it("PKCE callback without this browser's verifier fails and never redirects off-site", async () => {
    const response = await handleCodeCallback(
      new NextRequest("https://app.test/auth/callback?code=abcdefgh1234&next=https://evil.test"),
      fake.config(),
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/login?notice=link-invalid");
  });

  it("reports a signed-out session as signed out immediately", async () => {
    const { jar } = await signIn(alice, "alice-password-1");
    for (const s of fake.sessions.values()) s.revoked = true;
    const response = await handleSessionInfo(
      new NextRequest("https://app.test/auth/session", { headers: { cookie: jar.header() } }),
      fake.config(),
    );
    expect(response.status).toBe(401);
  });
});

describe("email links and passwords", () => {
  it("confirms a one-time link once, and never accepts signup links", async () => {
    const invited = fake.addUser("new@example.test", "", { confirmed: false });
    fake.otpLinks.set("hash-abcdef123", invited.id);
    const jar = new CookieJar();
    expect(await confirmEmailLink(fake.config(), jar.adapter(), "hash-abcdef123", "invite")).toEqual({ ok: true });
    expect((await verifyCookieSession(jar.adapter(), fake.config()))?.userId).toBe(invited.id);
    const reuse = await confirmEmailLink(fake.config(), new CookieJar().adapter(), "hash-abcdef123", "invite");
    expect(reuse.ok).toBe(false);
    expect((await confirmEmailLink(fake.config(), new CookieJar().adapter(), "<script>", "invite")).ok).toBe(false);
    expect(isEmailOtpType("signup")).toBe(false);
    expect(isEmailOtpType("magiclink")).toBe(false);
    expect(isEmailOtpType("invite")).toBe(true);
  });

  it("validates and updates passwords", async () => {
    expect(validateNewPassword("short", "short")).toMatch(/12/);
    expect(validateNewPassword("a".repeat(73), "a".repeat(73))).toMatch(/72/);
    expect(validateNewPassword("long-enough-pass", "different-pass!")).toMatch(/match/);
    expect(validateNewPassword("long-enough-pass", "long-enough-pass")).toBeNull();
    const { jar } = await signIn(alice, "alice-password-1");
    expect(await updatePassword(fake.config(), jar.adapter(), "alice-password-1")).toMatchObject({ ok: false });
    expect(await updatePassword(fake.config(), jar.adapter(), "a-brand-new-password")).toEqual({ ok: true });
    expect((await passwordSignIn(fake.config(), new CookieJar().adapter(), alice.email, "a-brand-new-password")).ok).toBe(true);
  });
});

describe("invitation acceptance", () => {
  const token = "0123456789abcdef".repeat(4);
  const invalid = /invalid, expired, already used, or for a different email/;

  it("accepts once for the matching email and refuses reuse", async () => {
    fake.invitations.set(token, { email: alice.email, tenantId: tenantB });
    const { identity } = await signIn(alice, "alice-password-1");
    expect(await acceptInvitation(fake.config(), identity, token)).toEqual({ ok: true, tenantId: tenantB });
    const call = fake.calls.find((c) => c.path === "/rest/v1/rpc/accept_tenant_invitation")!;
    expect(call.authorization).toBe(`Bearer ${identity.accessToken}`);
    const again = await acceptInvitation(fake.config(), identity, token);
    expect(again.ok ? "" : again.message).toMatch(invalid);
  });

  it("refuses a different signed-in email, expired and revoked invitations identically", async () => {
    fake.invitations.set(token, { email: alice.email, tenantId: tenantB });
    const { identity: bobIdentity } = await signIn(bob, "bob-password-12");
    const mismatch = await acceptInvitation(fake.config(), bobIdentity, token);
    expect(mismatch.ok ? "" : mismatch.message).toMatch(invalid);
    expect(fake.invitations.get(token)!.acceptedBy).toBeUndefined();

    const { identity } = await signIn(alice, "alice-password-1");
    fake.invitations.get(token)!.expired = true;
    const expired = await acceptInvitation(fake.config(), identity, token);
    expect(expired).toEqual(mismatch);
  });

  it("rejects malformed tokens without calling the database, and reports outages separately", async () => {
    const { identity } = await signIn(alice, "alice-password-1");
    for (const bad of ["", "x", token.toUpperCase(), `${token}0`, null, 7]) {
      const result = await acceptInvitation(fake.config(), identity, bad);
      expect(result.ok ? "" : result.message).toMatch(invalid);
    }
    expect(fake.calls.some((c) => c.path.includes("accept_tenant_invitation"))).toBe(false);
    fake.outage = true;
    const outage = await acceptInvitation(fake.config(), identity, token);
    expect(outage.ok ? "" : outage.message).toMatch(/right now/);
  });
});

describe("operator MFA", () => {
  it("enrolls TOTP, refuses wrong codes and foreign factor IDs, then upgrades to aal2", async () => {
    const operator = fake.addUser("op@openview.test", "operator-password", { staff: "operator" });
    const { jar } = await signIn(operator, "operator-password");
    const enrolled = await enrollTotp(fake.config(), jar.adapter());
    if (!enrolled.ok) throw new Error(enrolled.message);
    expect(enrolled.enrollment.qrCode.startsWith("data:image/svg+xml")).toBe(true);

    expect((await verifyTotp(fake.config(), jar.adapter(), "000000", enrolled.enrollment.factorId)).ok).toBe(false);
    expect((await verifyTotp(fake.config(), jar.adapter(), "12345a", enrolled.enrollment.factorId)).ok).toBe(false);
    // A factor ID that is not this user's own pending factor is refused
    // before any provider challenge is attempted.
    const foreign = crypto.randomUUID();
    expect((await verifyTotp(fake.config(), jar.adapter(), VALID_TOTP, foreign)).ok).toBe(false);
    expect(fake.calls.some((c) => c.path.includes(foreign))).toBe(false);
    let identity = await verifyCookieSession(jar.adapter(), fake.config());
    expect(operatorGate(identity, "operator")).toBe("mfa-required");

    expect(await verifyTotp(fake.config(), jar.adapter(), VALID_TOTP, enrolled.enrollment.factorId)).toEqual({ ok: true });
    identity = await verifyCookieSession(jar.adapter(), fake.config());
    expect(identity?.aal).toBe("aal2");
    expect(operatorGate(identity, "operator")).toBe("allowed");

    // Next sign-in: the verified factor is used, never a client-chosen one.
    const second = await signIn(operator, "operator-password");
    expect((await enrollTotp(fake.config(), second.jar.adapter())).ok).toBe(false);
    expect(await verifyTotp(fake.config(), second.jar.adapter(), VALID_TOTP, "ignored")).toEqual({ ok: true });
  });

  it("denies the operator area without genuine MFA", async () => {
    expect(operatorGate(null, "operator")).toBe("sign-in");
    expect(operatorGate({ aal: "aal2" }, null)).toBe("not-staff");
    expect(operatorGate({ aal: "aal1" }, "admin")).toBe("mfa-required");
    // A self-asserted aal2 claim does not survive verification.
    const operator = fake.addUser("op2@openview.test", "operator-password", { staff: "operator" });
    const { session } = await fake.issueSession(operator);
    const attacker = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const forged = await fake.sign(fake.claimsFor(operator, session, { aal: "aal2" }), { key: attacker.privateKey });
    const jar = new CookieJar();
    jar.values.set(fake.storageKey(), fake.cookieValueFor({ access_token: forged, refresh_token: "r" }));
    const identity = await verifyCookieSession(jar.adapter(), fake.config());
    expect(operatorGate(identity, "operator")).toBe("sign-in");
  });
});

describe("redirect and CSRF helpers", () => {
  it("allows only same-origin, non-auth paths", () => {
    expect(safeNextPath("/spaces/1?tab=a#x")).toBe("/spaces/1?tab=a#x");
    expect(safeNextPath("/accept-invite?token=abc")).toBe("/accept-invite?token=abc");
    for (const bad of [
      "https://evil.test",
      "//evil.test",
      "/\\evil.test",
      "\\\\evil.test",
      "/\tevil",
      "javascript:alert(1)",
      "spaces",
      "/login",
      "/auth/logout",
      "",
      null,
      "/" + "a".repeat(3000),
    ])
      expect(safeNextPath(bad), String(bad)).toBe("/account");
    expect(safeNextPath(undefined, "/operator")).toBe("/operator");
  });

  it("reduces an absolute email-link redirect to a path only on the exact same host", () => {
    const next = "https://app.test/accept-invite?token=abc";
    expect(safeNextPath(next)).toBe("/account");
    expect(safeNextPath(next, undefined, "app.test")).toBe("/accept-invite?token=abc");
    for (const bad of [
      "https://evil.test/accept-invite",
      "https://app.test.evil.test/x",
      "https://user:pw@app.test/x",
      "https://app.test//evil.test",
      "https://app.test/auth/logout",
      "javascript://app.test/%0aalert(1)",
    ])
      expect(safeNextPath(bad, undefined, "app.test"), bad).toBe("/account");
  });

  it("accepts only same-origin mutations", () => {
    const req = (headers: Record<string, string>) => new Request("https://app.test/x", { method: "POST", headers });
    expect(isSameOriginMutation(req({ host: "app.test", origin: "https://app.test" }))).toBe(true);
    expect(isSameOriginMutation(req({ host: "app.test", "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(isSameOriginMutation(req({ host: "internal", "x-forwarded-host": "app.test", origin: "https://app.test" }))).toBe(true);
    expect(isSameOriginMutation(req({ host: "app.test", origin: "https://app.test.evil.test" }))).toBe(false);
    expect(isSameOriginMutation(req({ host: "app.test", origin: "http://app.test" }))).toBe(false);
    expect(isSameOriginMutation(req({ host: "app.test", origin: "null" }))).toBe(false);
    expect(isSameOriginMutation(req({ host: "app.test", "sec-fetch-site": "same-site" }))).toBe(false);
    expect(isSameOriginMutation(req({ host: "app.test" }))).toBe(false);
  });
});

describe("source hygiene", () => {
  const roots = ["src/lib/auth", "src/lib/supabase", "src/app/login", "src/app/auth", "src/app/account", "src/app/operator", "src/app/accept-invite", "src/proxy.ts"];
  function files(entry: string): string[] {
    if (statSync(entry).isFile()) return [entry];
    return readdirSync(entry).flatMap((name) => files(path.join(entry, name)));
  }
  const sources = roots
    .flatMap(files)
    .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.ts$/.test(f) && !f.includes("testing"));

  it("never uses the secret key, a service-role client or getSession() for authority", () => {
    expect(sources.length).toBeGreaterThan(10);
    for (const file of sources) {
      const text = readFileSync(file, "utf8").replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, "");
      expect(text, file).not.toMatch(/SUPABASE_SECRET_KEY|service_role|serviceRole/);
      expect(text, file).not.toMatch(/\.getSession\(/);
      expect(text, file).not.toMatch(/dangerouslySetInnerHTML/);
    }
  });
});

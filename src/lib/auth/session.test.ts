import { createChunks } from "@supabase/ssr";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refreshSession } from "../supabase/proxy";
import { passwordSignIn } from "./flows";
import { getVerifiedRequestSession, verifyCookieSession } from "./request-session";
import { CookieJar, FakeSupabase, PUBLISHABLE_KEY, type FakeUser } from "./testing/fake-supabase";
import { verifyAccessToken } from "./verify";

// Drives the real @supabase/ssr and supabase-js code against a fake
// provider with genuinely signed ES256 tokens. Real-provider tests are a
// separate, staging-only step.

let fake: FakeSupabase;
let alice: FakeUser;
let bob: FakeUser;

beforeEach(async () => {
  fake = await FakeSupabase.create();
  alice = fake.addUser("alice@example.test", "alice-password-1");
  bob = fake.addUser("bob@example.test", "bob-password-12");
});

async function signedInJar(user: FakeUser, password: string) {
  const jar = new CookieJar();
  const result = await passwordSignIn(fake.config(), jar.adapter(), user.email, password);
  expect(result.ok).toBe(true);
  return jar;
}

function refreshCalls() {
  return fake.calls.filter((c) => c.path.includes("grant_type=refresh_token")).length;
}

async function jarWithToken(token: string, refresh = "refresh-none") {
  const jar = new CookieJar();
  jar.values.set(
    fake.storageKey(),
    fake.cookieValueFor({ access_token: token, refresh_token: refresh, expires_at: 1, token_type: "bearer" }),
  );
  return jar;
}

describe("verified request sessions", () => {
  it("signs in through the SDK with HttpOnly, Lax, no-store cookies and returns the exact contract", async () => {
    const jar = await signedInJar(alice, "alice-password-1");
    const write = jar.writes.find((w) => w.name.startsWith(fake.storageKey()))!;
    expect(write.options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", secure: true });
    expect(jar.headers.some((h) => /no-store/.test(h["Cache-Control"] ?? ""))).toBe(true);

    const identity = await verifyCookieSession(jar.adapter(), fake.config());
    expect(identity?.userId).toBe(alice.id);
    expect(identity?.aal).toBe("aal1");

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", fake.url);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE_KEY);
    vi.stubGlobal("fetch", fake.fetch);
    try {
      const session = await getVerifiedRequestSession(
        new Request("https://app.test/api/spaces", { headers: { cookie: jar.header() } }),
      );
      expect(Object.keys(session!).sort()).toEqual(["aal", "accessToken", "expiresAt", "userId"]);
      expect(session).toMatchObject({ userId: alice.id, aal: "aal1" });
      expect(session!.expiresAt).toBeGreaterThan(Date.now() / 1000);
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it("returns null when unconfigured, without a cookie, or for malformed cookies", async () => {
    const jar = await signedInJar(alice, "alice-password-1");
    expect(await verifyCookieSession(jar.adapter(), null)).toBeNull();
    expect(await verifyCookieSession(new CookieJar().adapter(), fake.config())).toBeNull();
    for (const value of ["garbage", "base64-!!!", "base64-" + Buffer.from("not json").toString("base64url"), "{}", '{"access_token":42}']) {
      const bad = new CookieJar();
      bad.values.set(fake.storageKey(), value);
      expect(await verifyCookieSession(bad.adapter(), fake.config())).toBeNull();
    }
    expect(await verifyAccessToken("a.b", fake.config())).toBeNull();
    expect(await verifyAccessToken("not.a.jwt", fake.config())).toBeNull();
  });

  it("does not refresh an expired token itself (the proxy does) and reports unauthenticated", async () => {
    const { session, body } = await fake.issueSession(alice);
    const expired = await fake.sign(fake.claimsFor(alice, session, { exp: Math.floor(Date.now() / 1000) - 5 }));
    const jar = await jarWithToken(expired, body.refresh_token);
    expect(await verifyCookieSession(jar.adapter(), fake.config())).toBeNull();
    expect(refreshCalls()).toBe(0);
  });

  it("rejects tampered, forged and wrong-key tokens", async () => {
    const { session, body } = await fake.issueSession(alice);
    const [h, , s] = body.access_token.split(".");
    // Swap in Bob's identity and claim MFA, keeping Alice's signature.
    const forgedPayload = Buffer.from(
      JSON.stringify(fake.claimsFor(bob, session, { sub: bob.id, aal: "aal2" })),
    ).toString("base64url");
    expect(await verifyAccessToken(`${h}.${forgedPayload}.${s}`, fake.config())).toBeNull();

    const attacker = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ])) as CryptoKeyPair;
    const claims = fake.claimsFor(alice, session, { aal: "aal2" });
    // Same kid as the real key, different private key.
    expect(await verifyAccessToken(await fake.sign(claims, { key: attacker.privateKey }), fake.config())).toBeNull();
    // Unknown kid: the SDK falls back to asking the Auth server, which refuses.
    expect(
      await verifyAccessToken(await fake.sign(claims, { kid: "attacker", key: attacker.privateKey }), fake.config()),
    ).toBeNull();
    // Symmetric/none algorithms also go to the Auth server and are refused.
    const unsigned = `${Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x`;
    expect(await verifyAccessToken(unsigned, fake.config())).toBeNull();
    const hs = `${Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.c2ln`;
    expect(await verifyAccessToken(hs, fake.config())).toBeNull();
  });

  it("rejects validly signed tokens with the wrong issuer, audience, role, aal, subject or anonymity", async () => {
    const { session } = await fake.issueSession(alice);
    const base = fake.claimsFor(alice, session);
    expect(await verifyAccessToken(await fake.sign(base), fake.config())).not.toBeNull();
    for (const override of [
      { iss: "https://other.supabase.co/auth/v1" },
      { aud: "other" },
      { role: "anon" },
      { role: "service_role" },
      { aal: "aal3" },
      { aal: undefined },
      { sub: "not-a-uuid" },
      { is_anonymous: true },
      { exp: undefined },
    ]) {
      expect(await verifyAccessToken(await fake.sign({ ...base, ...override }), fake.config()), JSON.stringify(override)).toBeNull();
    }
  });

  it("fails closed when the provider cannot be reached", async () => {
    // A project whose JWKS was never fetched: verification needs the network.
    // (Once fetched, the SDK caches JWKS for 10 minutes and verifies offline.)
    const other = await FakeSupabase.create();
    const user = other.addUser("c@example.test", "carol-password");
    const { body } = await other.issueSession(user);
    const jar = new CookieJar();
    jar.values.set(other.storageKey(), other.cookieValueFor(body));
    other.outage = true;
    expect(await verifyCookieSession(jar.adapter(), other.config())).toBeNull();
    expect(await verifyAccessToken(body.access_token, other.config(), { strict: true })).toBeNull();
  });

  it("keeps users apart and ignores another project's cookies", async () => {
    const aliceJar = await signedInJar(alice, "alice-password-1");
    const bobJar = await signedInJar(bob, "bob-password-12");
    expect((await verifyCookieSession(aliceJar.adapter(), fake.config()))?.userId).toBe(alice.id);
    expect((await verifyCookieSession(bobJar.adapter(), fake.config()))?.userId).toBe(bob.id);

    const foreign = new CookieJar();
    for (const [, value] of aliceJar.values) foreign.values.set("sb-otherproject-auth-token", value);
    expect(await verifyCookieSession(foreign.adapter(), fake.config())).toBeNull();
  });

  it("reads chunked cookies", async () => {
    const { body } = await fake.issueSession(alice);
    const jar = new CookieJar();
    for (const chunk of createChunks(fake.storageKey(), fake.cookieValueFor(body), 200))
      jar.values.set(chunk.name, chunk.value);
    expect(jar.values.size).toBeGreaterThan(1);
    expect((await verifyCookieSession(jar.adapter(), fake.config()))?.userId).toBe(alice.id);
  });

  it("strict mode refuses a signed-out session that signature checks alone still accept", async () => {
    const jar = await signedInJar(alice, "alice-password-1");
    const snapshot = new CookieJar();
    for (const [k, v] of jar.values) snapshot.values.set(k, v);
    for (const s of fake.sessions.values()) s.revoked = true;
    // Documented limitation: a stolen, unexpired token still verifies locally.
    expect(await verifyCookieSession(snapshot.adapter(), fake.config())).not.toBeNull();
    expect(await verifyCookieSession(snapshot.adapter(), fake.config(), { strict: true })).toBeNull();
  });

  it("the cloud API bridge refuses replayed cookies after provider revocation", async () => {
    const jar = await signedInJar(alice, "alice-password-1");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", fake.url);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE_KEY);
    vi.stubGlobal("fetch", fake.fetch);
    try {
      const request = new Request("https://app.test/api/spaces", { headers: { cookie: jar.header() } });
      expect((await getVerifiedRequestSession(request))?.userId).toBe(alice.id);
      for (const value of fake.sessions.values()) value.revoked = true;
      expect(await getVerifiedRequestSession(request)).toBeNull();
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});

describe("proxy session refresh", () => {
  function request(path: string, jar?: CookieJar) {
    return new NextRequest(`https://app.test${path}`, {
      headers: jar ? { cookie: jar.header() } : {},
    });
  }

  function responseJar(response: Response) {
    const jar = new CookieJar();
    for (const cookie of (response as unknown as { cookies: { getAll(): { name: string; value: string }[] } }).cookies.getAll())
      if (cookie.value) jar.values.set(cookie.name, cookie.value);
    return jar;
  }

  afterEach(() => vi.useRealTimers());

  it("leaves anonymous requests, including the local viewer, untouched", async () => {
    for (const path of ["/", "/api/spaces"]) {
      const response = await refreshSession(request(path), fake.config());
      expect(response.status).toBe(200);
      expect(response.headers.get("location")).toBeNull();
      expect(response.headers.get("set-cookie")).toBeNull();
    }
    expect(fake.calls).toHaveLength(0);
  });

  it("refreshes an expired access token and forwards fresh cookies with no-store headers", async () => {
    fake.accessTokenLifetime = 1;
    const jar = await signedInJar(alice, "alice-password-1");
    vi.useFakeTimers({ now: Date.now() + 5000, toFake: ["Date"] });
    fake.accessTokenLifetime = 3600;
    expect(await verifyCookieSession(jar.adapter(), fake.config())).toBeNull();

    const response = await refreshSession(request("/api/spaces", jar), fake.config());
    expect(refreshCalls()).toBe(1);
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("cache-control")).toMatch(/no-store/);
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(setCookie).toMatch(/Secure/i);
    // The route rendering this request sees the refreshed cookies too.
    expect(response.headers.get("x-middleware-request-cookie") ?? "").toContain(fake.storageKey());
    expect((await verifyCookieSession(responseJar(response).adapter(), fake.config()))?.userId).toBe(alice.id);
  });

  it("clears cookies for a revoked refresh token without redirecting", async () => {
    fake.accessTokenLifetime = 1;
    const jar = await signedInJar(alice, "alice-password-1");
    vi.useFakeTimers({ now: Date.now() + 5000, toFake: ["Date"] });
    for (const s of fake.sessions.values()) s.revoked = true;
    const response = await refreshSession(request("/account", jar), fake.config());
    expect(response.status).toBe(200);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("set-cookie") ?? "").toMatch(/Max-Age=0/i);
  });
});

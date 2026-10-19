// Test-only fake of the Supabase Auth (GoTrue) and PostgREST endpoints the
// app uses. Tokens are genuinely ES256-signed and published as a JWKS, so
// the real @supabase/supabase-js verification code runs unmodified against
// it. This is development evidence, not a substitute for the real provider.

import type { SupabaseConfig } from "../../supabase/config";

const b64url = (data: ArrayBuffer | Uint8Array | string) =>
  Buffer.from(typeof data === "string" ? data : data instanceof Uint8Array ? data : new Uint8Array(data))
    .toString("base64url");

export interface FakeUser {
  id: string;
  email: string;
  password: string;
  confirmed: boolean;
  staff?: "admin" | "operator";
  factors: { id: string; factor_type: "totp"; status: "verified" | "unverified" }[];
}

interface FakeSession {
  id: string;
  userId: string;
  aal: "aal1" | "aal2";
  revoked: boolean;
}

export interface Invitation {
  email: string;
  tenantId: string;
  acceptedBy?: string;
  expired?: boolean;
  revoked?: boolean;
}

export interface RecordedCall {
  method: string;
  path: string;
  authorization: string | null;
  apikey: string | null;
  body: unknown;
}

export const PUBLISHABLE_KEY = "sb_publishable_test_only";
export const VALID_TOTP = "123456";

export class FakeSupabase {
  readonly url: string;
  readonly calls: RecordedCall[] = [];
  readonly users = new Map<string, FakeUser>();
  readonly sessions = new Map<string, FakeSession>();
  readonly refreshTokens = new Map<string, { sessionId: string; used: boolean }>();
  readonly invitations = new Map<string, Invitation>();
  /** userId -> tenantId -> granted permissions */
  readonly permissions = new Map<string, Map<string, Set<string>>>();
  readonly otpLinks = new Map<string, string>();
  accessTokenLifetime = 3600;
  outage = false;
  /** Overrides permission RPC results (e.g. a non-boolean) when set. */
  permissionResult: unknown = undefined;
  private keys!: CryptoKeyPair;
  private publicJwk!: JsonWebKey;
  readonly kid = "fake-key-1";
  private counter = 0;

  // Unique host per instance: the SDK caches JWKS globally per storage key.
  constructor(url = `https://f${crypto.randomUUID().slice(0, 8)}.supabase.test`) {
    this.url = url;
  }

  static async create(url?: string) {
    const fake = new FakeSupabase(url);
    fake.keys = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ])) as CryptoKeyPair;
    fake.publicJwk = await crypto.subtle.exportKey("jwk", fake.keys.publicKey);
    return fake;
  }

  config(): SupabaseConfig {
    return { url: this.url, publishableKey: PUBLISHABLE_KEY, fetch: this.fetch };
  }

  uuid(): string {
    return crypto.randomUUID();
  }

  addUser(email: string, password: string, extra: Partial<FakeUser> = {}): FakeUser {
    const user: FakeUser = { id: this.uuid(), email, password, confirmed: true, factors: [], ...extra };
    this.users.set(user.id, user);
    return user;
  }

  grant(userId: string, tenantId: string, ...permissions: string[]) {
    const tenants = this.permissions.get(userId) ?? new Map();
    tenants.set(tenantId, new Set([...(tenants.get(tenantId) ?? []), ...permissions]));
    this.permissions.set(userId, tenants);
  }

  // -------------------------------------------------------------------------
  // Token minting
  // -------------------------------------------------------------------------

  async sign(
    claims: Record<string, unknown>,
    options: { kid?: string; alg?: string; key?: CryptoKey } = {},
  ): Promise<string> {
    const header = b64url(JSON.stringify({ alg: options.alg ?? "ES256", kid: options.kid ?? this.kid, typ: "JWT" }));
    const payload = b64url(JSON.stringify(claims));
    const signature = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      options.key ?? this.keys.privateKey,
      new TextEncoder().encode(`${header}.${payload}`),
    );
    return `${header}.${payload}.${b64url(signature)}`;
  }

  claimsFor(user: FakeUser, session: FakeSession, overrides: Record<string, unknown> = {}) {
    const now = Math.floor(Date.now() / 1000);
    return {
      iss: `${this.url}/auth/v1`,
      sub: user.id,
      aud: "authenticated",
      exp: now + this.accessTokenLifetime,
      iat: now,
      email: user.email,
      role: "authenticated",
      aal: session.aal,
      session_id: session.id,
      is_anonymous: false,
      ...overrides,
    };
  }

  async issueSession(user: FakeUser, aal: "aal1" | "aal2" = "aal1", existing?: FakeSession) {
    const session = existing ?? { id: this.uuid(), userId: user.id, aal, revoked: false };
    session.aal = aal;
    this.sessions.set(session.id, session);
    const refresh = `refresh-${++this.counter}-${this.uuid()}`;
    this.refreshTokens.set(refresh, { sessionId: session.id, used: false });
    const accessToken = await this.sign(this.claimsFor(user, session));
    return {
      session,
      body: {
        access_token: accessToken,
        token_type: "bearer",
        expires_in: this.accessTokenLifetime,
        expires_at: Math.floor(Date.now() / 1000) + this.accessTokenLifetime,
        refresh_token: refresh,
        user: this.userJson(user),
      },
    };
  }

  /** Cookie value exactly as @supabase/ssr stores it, for hand-built jars. */
  cookieValueFor(body: Record<string, unknown>): string {
    return `base64-${b64url(JSON.stringify(body))}`;
  }

  storageKey(): string {
    return `sb-${new URL(this.url).hostname.split(".")[0]}-auth-token`;
  }

  userJson(user: FakeUser) {
    return {
      id: user.id,
      aud: "authenticated",
      role: "authenticated",
      email: user.email,
      email_confirmed_at: user.confirmed ? "2026-10-01T00:00:00Z" : null,
      app_metadata: {},
      user_metadata: {},
      factors: user.factors.map((f) => ({ ...f, friendly_name: "test", created_at: "", updated_at: "" })),
      created_at: "2026-10-01T00:00:00Z",
    };
  }

  // -------------------------------------------------------------------------
  // Verification as the provider would do it
  // -------------------------------------------------------------------------

  async verifyBearer(
    header: string | null,
    { requireLiveSession }: { requireLiveSession: boolean },
  ): Promise<{ user: FakeUser; session: FakeSession; claims: Record<string, unknown> } | null> {
    const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) return null;
    const [h, p, s] = token.split(".");
    if (!h || !p || !s) return null;
    let claims: Record<string, unknown>;
    let parsedHeader: { alg?: string };
    try {
      parsedHeader = JSON.parse(Buffer.from(h, "base64url").toString());
      claims = JSON.parse(Buffer.from(p, "base64url").toString());
    } catch {
      return null;
    }
    if (parsedHeader.alg !== "ES256") return null;
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      this.keys.publicKey,
      Buffer.from(s, "base64url"),
      new TextEncoder().encode(`${h}.${p}`),
    );
    if (!valid || typeof claims.exp !== "number" || claims.exp <= Date.now() / 1000) return null;
    const user = this.users.get(String(claims.sub));
    const session = this.sessions.get(String(claims.session_id));
    if (!user || !session) return null;
    if (requireLiveSession && session.revoked) return null;
    return { user, session, claims };
  }

  // -------------------------------------------------------------------------
  // HTTP
  // -------------------------------------------------------------------------

  fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const text = request.method === "GET" || request.method === "HEAD" ? "" : await request.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = text;
    }
    const authorization = request.headers.get("authorization");
    this.calls.push({
      method: request.method,
      path: url.pathname + url.search,
      authorization,
      apikey: request.headers.get("apikey"),
      body,
    });
    if (this.outage) return json({ msg: "upstream unavailable" }, 503);
    if (url.origin !== this.url) return json({ msg: "wrong origin" }, 404);
    return this.route(request.method, url, body as Record<string, unknown>, authorization);
  };

  private async route(method: string, url: URL, body: Record<string, unknown>, authorization: string | null) {
    const path = url.pathname;
    if (method === "GET" && path === "/auth/v1/.well-known/jwks.json")
      return json({ keys: [{ ...this.publicJwk, kid: this.kid, alg: "ES256", use: "sig" }] });

    if (method === "POST" && path === "/auth/v1/token") {
      const grant = url.searchParams.get("grant_type");
      if (grant === "password") {
        const user = [...this.users.values()].find((u) => u.email === body.email);
        if (!user || user.password !== body.password)
          return authError(400, "invalid_credentials", "Invalid login credentials");
        if (!user.confirmed) return authError(400, "email_not_confirmed", "Email not confirmed");
        return json((await this.issueSession(user)).body);
      }
      if (grant === "refresh_token") {
        const entry = this.refreshTokens.get(String(body.refresh_token));
        const session = entry && this.sessions.get(entry.sessionId);
        if (!entry || !session || session.revoked)
          return authError(400, "refresh_token_not_found", "Invalid Refresh Token");
        if (entry.used) return authError(400, "refresh_token_already_used", "Already used");
        entry.used = true;
        const user = this.users.get(session.userId)!;
        return json((await this.issueSession(user, session.aal, session)).body);
      }
      if (grant === "pkce") return authError(400, "flow_state_not_found", "invalid flow state");
    }

    if (method === "POST" && path === "/auth/v1/verify") {
      const userId = this.otpLinks.get(String(body.token_hash));
      if (!userId) return authError(403, "otp_expired", "Token has expired or is invalid");
      this.otpLinks.delete(String(body.token_hash));
      const user = this.users.get(userId)!;
      user.confirmed = true;
      return json((await this.issueSession(user)).body);
    }

    if (method === "GET" && path === "/auth/v1/user") {
      const verified = await this.verifyBearer(authorization, { requireLiveSession: true });
      if (!verified) return authError(403, "session_not_found", "Session from session_id claim in JWT does not exist");
      return json(this.userJson(verified.user));
    }

    if (method === "PUT" && path === "/auth/v1/user") {
      const verified = await this.verifyBearer(authorization, { requireLiveSession: true });
      if (!verified) return authError(401, "bad_jwt", "invalid JWT");
      if (typeof body.password === "string") {
        if (body.password === verified.user.password) return authError(422, "same_password", "same");
        verified.user.password = body.password;
      }
      return json(this.userJson(verified.user));
    }

    if (method === "POST" && path === "/auth/v1/logout") {
      const verified = await this.verifyBearer(authorization, { requireLiveSession: false });
      if (verified) verified.session.revoked = true;
      return new Response(null, { status: 204 });
    }

    const factorMatch = path.match(/^\/auth\/v1\/factors(?:\/([^/]+))?(?:\/(challenge|verify))?$/);
    if (factorMatch) {
      const verified = await this.verifyBearer(authorization, { requireLiveSession: true });
      if (!verified) return authError(401, "bad_jwt", "invalid JWT");
      const [, factorId, action] = factorMatch;
      const user = verified.user;
      if (method === "POST" && !factorId) {
        const factor = { id: this.uuid(), factor_type: "totp" as const, status: "unverified" as const };
        user.factors.push(factor);
        return json({
          id: factor.id,
          type: "totp",
          friendly_name: body.friendly_name,
          totp: { qr_code: "<svg xmlns='http://www.w3.org/2000/svg'/>", secret: "JBSWY3DPEHPK3PXP", uri: "otpauth://totp/x" },
        });
      }
      const factor = user.factors.find((f) => f.id === factorId);
      if (!factor) return authError(404, "mfa_factor_not_found", "Factor not found");
      if (method === "DELETE" && !action) {
        user.factors = user.factors.filter((f) => f.id !== factorId);
        return json({ id: factorId });
      }
      if (method === "POST" && action === "challenge")
        return json({ id: this.uuid(), type: "totp", expires_at: Math.floor(Date.now() / 1000) + 300 });
      if (method === "POST" && action === "verify") {
        if (body.code !== VALID_TOTP) return authError(422, "mfa_verification_failed", "Invalid TOTP code entered");
        factor.status = "verified";
        return json((await this.issueSession(user, "aal2", verified.session)).body);
      }
    }

    // PostgREST: verifies the JWT signature and expiry only, like the real one.
    if (path.startsWith("/rest/v1/")) {
      const verified = await this.verifyBearer(authorization, { requireLiveSession: false });
      if (!verified) return json({ code: "PGRST301", message: "JWT invalid" }, 401);
      return this.rest(method, url, body, verified);
    }
    return json({ msg: `unhandled ${method} ${path}` }, 404);
  }

  private rest(
    method: string,
    url: URL,
    body: Record<string, unknown>,
    { user, claims }: { user: FakeUser; claims: Record<string, unknown> },
  ) {
    const path = url.pathname;
    if (this.permissionResult !== undefined && path.startsWith("/rest/v1/rpc/has_"))
      return json(this.permissionResult);
    if (method === "POST" && path === "/rest/v1/rpc/has_tenant_permission") {
      return json(this.permissions.get(user.id)?.get(String(body.p_tenant))?.has(String(body.p_permission)) ?? false);
    }
    if (method === "POST" && path === "/rest/v1/rpc/has_space_permission") {
      return json(this.permissions.get(user.id)?.get(`space:${body.p_space}`)?.has(String(body.p_permission)) ?? false);
    }
    if (method === "POST" && path === "/rest/v1/rpc/accept_tenant_invitation") {
      const invitation = this.invitations.get(String(body.p_token));
      if (
        !invitation ||
        invitation.acceptedBy ||
        invitation.expired ||
        invitation.revoked ||
        !user.confirmed ||
        invitation.email !== user.email.toLowerCase()
      )
        return json({ code: "42501", message: "invitation is invalid or expired" }, 403);
      invitation.acceptedBy = user.id;
      return json(invitation.tenantId);
    }
    if (method === "GET" && path === "/rest/v1/platform_staff") {
      // RLS: a user sees only their own staff row.
      const filter = url.searchParams.get("user_id");
      if (filter !== `eq.${user.id}` || !user.staff) return json([]);
      void claims;
      return json([{ role: user.staff }]);
    }
    if (method === "GET" && path === "/rest/v1/tenant_memberships") {
      const rows: unknown[] = [];
      for (const [tenantId] of this.permissions.get(user.id) ?? [])
        if (!tenantId.startsWith("space:"))
          rows.push({ tenant_id: tenantId, role: "owner", tenants: { name: `Tenant ${tenantId.slice(0, 4)}` } });
      return json(rows);
    }
    if (method === "GET" && path === "/rest/v1/operator_assignments") return json([]);
    return json({ message: `unhandled ${method} ${path}` }, 404);
  }
}

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function authError(status: number, code: string, msg: string) {
  return json({ code: status, error_code: code, msg }, status);
}

/** A browser cookie jar driven through the same adapter the app uses. */
export class CookieJar {
  readonly values = new Map<string, string>();
  readonly writes: { name: string; value: string; options: Record<string, unknown> }[] = [];
  readonly headers: Record<string, string>[] = [];

  adapter() {
    return {
      getAll: () => [...this.values].map(([name, value]) => ({ name, value })),
      setAll: (
        list: { name: string; value: string; options: Record<string, unknown> }[],
        headers: Record<string, string>,
      ) => {
        this.headers.push(headers);
        for (const entry of list) {
          this.writes.push(entry);
          if (entry.value === "" || entry.options.maxAge === 0) this.values.delete(entry.name);
          else this.values.set(entry.name, entry.value);
        }
      },
    };
  }

  header(): string {
    return [...this.values].map(([n, v]) => `${n}=${v}`).join("; ");
  }
}

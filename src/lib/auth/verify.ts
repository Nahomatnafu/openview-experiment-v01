import type { VerifiedRequestSession } from "../platform/session-contract";
import { authIssuer, type SupabaseConfig } from "../supabase/config";
import { createVerifierClient } from "../supabase/clients";
import { isUuid } from "./authorize";

/** Server-only. Adds safe display fields to the frozen session contract. */
export interface VerifiedIdentity extends VerifiedRequestSession {
  email: string | null;
  sessionId: string | null;
}

export interface VerifyOptions {
  /**
   * Also ask Supabase Auth to confirm the user and session still exist.
   * Signature checks alone accept a signed-out session's token until it
   * expires; strict mode rejects it. Costs one provider request.
   */
  strict?: boolean;
  /** Test seam. */
  now?: () => number;
}

// Supabase's documented server-side verification: getClaims(token) checks
// the signature against the project's JWKS (or, for symmetric keys, asks the
// Auth server via getUser) and rejects expired tokens. The claim checks
// below cover what the SDK does not: issuer, audience, role and anonymity.
export async function verifyAccessToken(
  token: string | null | undefined,
  config: SupabaseConfig | null,
  options: VerifyOptions = {},
): Promise<VerifiedIdentity | null> {
  if (!config || typeof token !== "string" || token.split(".").length !== 3) return null;
  try {
    const client = createVerifierClient(config);
    const { data, error } = await client.auth.getClaims(token);
    if (error || !data?.claims) return null;
    const identity = identityFromClaims(data.claims, token, config, options.now?.() ?? Date.now());
    if (!identity) return null;
    if (options.strict) {
      const { data: user, error: userError } = await client.auth.getUser(token);
      if (userError || user.user?.id !== identity.userId) return null;
    }
    return identity;
  } catch {
    // Provider or network failure: fail closed.
    return null;
  }
}

export function identityFromClaims(
  claims: Record<string, unknown>,
  token: string,
  config: SupabaseConfig,
  nowMs: number,
): VerifiedIdentity | null {
  const { sub, aal, exp, iss, aud, role, is_anonymous, email, session_id } = claims;
  if (!isUuid(sub)) return null;
  if (aal !== "aal1" && aal !== "aal2") return null;
  if (typeof exp !== "number" || !Number.isFinite(exp) || exp <= Math.floor(nowMs / 1000)) return null;
  if (iss !== authIssuer(config)) return null;
  const audiences = Array.isArray(aud) ? aud : [aud];
  if (!audiences.includes("authenticated")) return null;
  if (role !== "authenticated") return null;
  // No public self-signup: anonymous Supabase users are never accepted.
  if (is_anonymous === true) return null;
  return {
    userId: sub,
    aal,
    accessToken: token,
    expiresAt: exp,
    email: typeof email === "string" && email.length > 0 ? email : null,
    sessionId: typeof session_id === "string" ? session_id : null,
  };
}

/** Narrow to the frozen contract so extra fields never leak downstream. */
export function toRequestSession(identity: VerifiedIdentity): VerifiedRequestSession {
  return {
    userId: identity.userId,
    aal: identity.aal,
    accessToken: identity.accessToken,
    expiresAt: identity.expiresAt,
  };
}

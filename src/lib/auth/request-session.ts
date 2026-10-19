import { cookies } from "next/headers";
import type { VerifiedRequestSession } from "../platform/session-contract";
import { getSupabaseConfig, type SupabaseConfig } from "../supabase/config";
import { parseCookieHeader } from "@supabase/ssr";
import { readStoredAccessToken, type CookieReader } from "../supabase/session-cookie";
import { toRequestSession, verifyAccessToken, type VerifiedIdentity, type VerifyOptions } from "./verify";

function assertServer() {
  if (typeof window !== "undefined") throw new Error("Session verification is server-only.");
}

function requestCookies(request: Request): CookieReader {
  const header = request.headers.get("cookie") ?? "";
  return {
    getAll: () =>
      parseCookieHeader(header).map((c) => ({ name: c.name, value: c.value ?? "" })),
  };
}

/** Core used by the bridge, pages and tests. Never refreshes; see session-cookie.ts. */
export async function verifyCookieSession(
  reader: CookieReader,
  config: SupabaseConfig | null,
  options: VerifyOptions = {},
): Promise<VerifiedIdentity | null> {
  if (!config) return null;
  const token = await readStoredAccessToken(reader, config);
  return token ? verifyAccessToken(token, config, options) : null;
}

/**
 * Verified identity for the current request (or the given Request). Pages
 * use this for safe display fields; it is server-only and must never be
 * serialized to the browser because it contains the access token.
 */
export async function getVerifiedIdentity(
  request?: Request,
  options: VerifyOptions = {},
): Promise<VerifiedIdentity | null> {
  assertServer();
  let reader: CookieReader;
  if (request) {
    reader = requestCookies(request);
  } else {
    // Read cookies before anything else, even when unconfigured, so Next
    // always renders callers per request and never prerenders an auth
    // decision. Not wrapped in try/catch: that would swallow Next's
    // dynamic-rendering signal.
    const store = await cookies();
    reader = { getAll: () => store.getAll() };
  }
  return verifyCookieSession(reader, getSupabaseConfig(), options);
}

// Shared contract (src/lib/platform/session-contract.ts). Null means
// unauthenticated, including malformed, tampered, expired or unverifiable
// cookies and provider failures. An expired access token is not refreshed
// here: the proxy refreshes before the request reaches the route.
export async function getVerifiedRequestSession(
  request?: Request,
): Promise<VerifiedRequestSession | null> {
  // Cloud/API callers must also reject server-revoked sessions. Signature
  // validity alone can outlive logout until the access token expires.
  const identity = await getVerifiedIdentity(request, { strict: true });
  return identity ? toRequestSession(identity) : null;
}

import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseConfig } from "../supabase/config";
import { expireAuthCookies, routeCookies } from "../supabase/route-cookies";
import { exchangeAuthCode, signOutLocal } from "./flows";
import { hostFromHeaders, isSameOriginMutation, jsonNoStore, noStoreHeaders } from "./http";
import { safeNextPath } from "./redirect";
import { verifyCookieSession } from "./request-session";

// Route-handler bodies, kept outside app/ so they are testable with a
// NextRequest and an injected config.

// Relative Location: the browser resolves it against the exact origin it
// used, which a proxied request.url host may not match. Paths come from
// safeNextPath or constants, never raw input.
function redirectNoStore(_request: NextRequest, path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { ...noStoreHeaders, Location: path } });
}

/** POST /auth/logout. Cookie-authenticated mutation: same-origin only. */
export async function handleLogout(request: NextRequest, config: SupabaseConfig | null) {
  if (!isSameOriginMutation(request))
    return jsonNoStore({ error: "Cross-site sign-out request refused." }, 403);
  let response = redirectNoStore(request, "/login?notice=signed-out");
  if (!config) return response;
  const result = await signOutLocal(config, routeCookies(request, () => response));
  if (!result.ok) {
    const partial = redirectNoStore(request, "/login?notice=signed-out-locally");
    response.cookies.getAll().forEach((c) => partial.cookies.set(c));
    response = partial;
  }
  expireAuthCookies(request, response, config);
  return response;
}

/** GET /auth/callback?code=…&next=… (PKCE). The verifier cookie binds it to this browser. */
export async function handleCodeCallback(request: NextRequest, config: SupabaseConfig | null) {
  const next = safeNextPath(request.nextUrl.searchParams.get("next"), undefined, hostFromHeaders(request.headers));
  const code = request.nextUrl.searchParams.get("code");
  if (!config || !code) return redirectNoStore(request, "/login?notice=link-invalid");
  let response = redirectNoStore(request, next);
  const result = await exchangeAuthCode(config, routeCookies(request, () => response), code);
  if (!result.ok) {
    response = redirectNoStore(request, "/login?notice=link-invalid");
    expireAuthCookies(request, response, config);
  }
  return response;
}

/**
 * GET /auth/session: safe identity fields for the browser. Never the token,
 * never cacheable, and JSON 401 (not a login page) when unauthenticated.
 */
export async function handleSessionInfo(request: NextRequest, config: SupabaseConfig | null) {
  // Strict: a signed-out session is reported as signed out immediately.
  const identity = await verifyCookieSession(request.cookies, config, { strict: true });
  if (!identity) return jsonNoStore({ authenticated: false }, 401);
  return jsonNoStore({
    authenticated: true,
    userId: identity.userId,
    email: identity.email,
    aal: identity.aal,
    expiresAt: identity.expiresAt,
  });
}

export function methodNotAllowed(allow: string) {
  return new Response(null, { status: 405, headers: { ...noStoreHeaders, Allow: allow } });
}

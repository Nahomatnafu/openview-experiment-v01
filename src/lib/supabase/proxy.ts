import { NextResponse, type NextRequest } from "next/server";
import { createCookieClient } from "./clients";
import type { SupabaseConfig } from "./config";
import { hasStoredSession } from "./session-cookie";

// Session refresh only. This is NOT an authorization boundary: it never
// redirects, never blocks and never rewrites API responses. Every page,
// route handler and Server Action verifies the session itself.
export async function refreshSession(
  request: NextRequest,
  config: SupabaseConfig | null,
): Promise<NextResponse> {
  let response = NextResponse.next({ request });
  // Anonymous visitors (including the local root viewer) are untouched.
  if (!config || !hasStoredSession(request.cookies, config)) return response;
  const supabase = createCookieClient(config, {
    getAll: () => request.cookies.getAll(),
    setAll(cookies, headers) {
      // Forward refreshed cookies to the route rendering this request...
      for (const { name, value } of cookies) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      // ...and to the browser, with the SDK's no-store headers.
      for (const { name, value, options } of cookies) response.cookies.set(name, value, options);
      for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
    },
  });
  try {
    // Official guidance: call getClaims() in the proxy so an expired access
    // token is refreshed (and an invalid refresh token clears the cookies).
    await supabase.auth.getClaims();
  } catch {
    // A provider outage leaves cookies as they are; routes then fail closed.
  }
  return response;
}

// HTTP helpers for authenticated route handlers (auth routes here; reusable
// by /api/spaces). Server Actions already get Next's Origin/Host check.

/** Never shared-cacheable: authenticated responses and anything setting cookies. */
export const noStoreHeaders = {
  "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
} as const;

export function hostFromHeaders(headers: Headers): string | null {
  // Same comparison Next.js uses for Server Actions.
  const forwarded = headers.get("x-forwarded-host");
  return (forwarded ? forwarded.split(",")[0].trim() : headers.get("host")) || null;
}

function requestHost(request: Request): string | null {
  return hostFromHeaders(request.headers);
}

/**
 * CSRF guard for cookie-authenticated mutations (POST/PUT/PATCH/DELETE).
 * Requires an Origin matching the request host; when a browser omits Origin,
 * accepts only Sec-Fetch-Site: same-origin. Everything else is refused.
 */
export function isSameOriginMutation(request: Request): boolean {
  const host = requestHost(request);
  if (!host) return false;
  const origin = request.headers.get("origin");
  if (origin) {
    if (origin === "null") return false;
    try {
      const parsed = new URL(origin);
      const protocol = new URL(request.url).protocol;
      return parsed.origin === protocol + '//' + host;
    } catch {
      return false;
    }
  }
  return request.headers.get("sec-fetch-site") === "same-origin";
}

export function jsonNoStore(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: noStoreHeaders });
}

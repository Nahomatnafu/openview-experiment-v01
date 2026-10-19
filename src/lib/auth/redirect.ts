// Same-origin redirect targets only. Anything that could leave the site
// (absolute URLs, protocol-relative "//", backslash tricks, control
// characters) or loop back into the auth flow falls back to a safe default.

const base = "http://openview.invalid";

/**
 * @param sameHost When given, an absolute http(s) URL on exactly this host is
 *   reduced to its path. Supabase email links carry redirectTo as an
 *   absolute URL; nothing else should pass one.
 */
export function safeNextPath(value: unknown, fallback = "/account", sameHost?: string | null): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 2048) return fallback;
  if (sameHost && /^https?:\/\//i.test(value)) {
    try {
      const absolute = new URL(value);
      if (absolute.host !== sameHost || absolute.username || absolute.password) return fallback;
      return safeNextPath(absolute.pathname + absolute.search + absolute.hash, fallback);
    } catch {
      return fallback;
    }
  }
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  // Browsers treat "\" like "/", and strip tabs/newlines, in URLs.
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  let url: URL;
  try {
    url = new URL(value, base);
  } catch {
    return fallback;
  }
  if (url.origin !== base) return fallback;
  const path = url.pathname;
  if (path === "/login" || path.startsWith("/auth/")) return fallback;
  return path + url.search + url.hash;
}

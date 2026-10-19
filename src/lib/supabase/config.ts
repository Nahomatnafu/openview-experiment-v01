// Browser-safe Supabase configuration. Only the project URL and publishable
// key are read here; SUPABASE_SECRET_KEY is deliberately never referenced by
// authentication or authorization code.

export interface SupabaseConfig {
  url: string;
  publishableKey: string;
  /** Test seam: lets tests drive the real SDK against a fake provider. */
  fetch?: typeof fetch;
}

export function supabaseConfigFrom(
  url: string | undefined,
  publishableKey: string | undefined,
): SupabaseConfig | null {
  if (!url || !publishableKey) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  const local = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !(local && parsed.protocol === "http:")) return null;
  return { url: parsed.origin, publishableKey };
}

/** Null when unconfigured; every caller then fails closed. */
export function getSupabaseConfig(): SupabaseConfig | null {
  return supabaseConfigFrom(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}

/** Same default the SDK uses, so cookies written by it are found here. */
export function authStorageKey(config: SupabaseConfig): string {
  return `sb-${new URL(config.url).hostname.split(".")[0]}-auth-token`;
}

/** The issuer Supabase Auth puts in access tokens for this project. */
export function authIssuer(config: SupabaseConfig): string {
  return `${config.url}/auth/v1`;
}

import { combineChunks, stringFromBase64URL } from "@supabase/ssr";
import { authStorageKey, type SupabaseConfig } from "./config";

export interface CookieReader {
  getAll(): { name: string; value: string }[];
}

// Reads the stored access token WITHOUT refreshing it. The value is untrusted
// until verified (see src/lib/auth/verify.ts). Refreshing here would rotate
// the refresh token in a context that may not be able to write the new
// cookies, which later logs the user out; the proxy does all refreshing.
export async function readStoredAccessToken(
  cookies: CookieReader,
  config: SupabaseConfig,
): Promise<string | null> {
  const values = new Map(cookies.getAll().map((c) => [c.name, c.value]));
  let raw: string | null;
  try {
    raw = await combineChunks(authStorageKey(config), (name) => values.get(name));
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const json = raw.startsWith("base64-") ? stringFromBase64URL(raw.slice(7)) : raw;
    const stored: unknown = JSON.parse(json);
    const token =
      stored && typeof stored === "object" ? (stored as { access_token?: unknown }).access_token : null;
    return typeof token === "string" && token.length > 0 && token.length < 16384 ? token : null;
  } catch {
    return null;
  }
}

export function hasStoredSession(cookies: CookieReader, config: SupabaseConfig): boolean {
  const key = authStorageKey(config);
  return cookies.getAll().some((c) => c.name === key || c.name.startsWith(`${key}.`));
}

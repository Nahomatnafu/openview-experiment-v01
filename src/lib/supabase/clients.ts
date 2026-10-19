import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SupabaseConfig } from "./config";

// Server-only: the app never creates a browser Supabase client, so auth
// cookies are HttpOnly and unreadable by page scripts.
export const authCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  path: "/",
  secure: process.env.NODE_ENV !== "development",
};

export interface CookieAdapter {
  getAll(): { name: string; value: string }[];
  setAll(
    cookies: { name: string; value: string; options: CookieOptions }[],
    headers: Record<string, string>,
  ): void;
}

/**
 * Cookie-backed client for sign-in, sign-out, MFA and code exchange. Never
 * use its getSession() result as authority: verify with verifyAccessToken.
 */
export function createCookieClient(config: SupabaseConfig, cookies: CookieAdapter): SupabaseClient {
  return createServerClient(config.url, config.publishableKey, {
    cookies,
    cookieOptions: authCookieOptions,
    global: config.fetch ? { fetch: config.fetch } : undefined,
  });
}

/**
 * PostgREST client acting as the verified user: every query and RPC carries
 * that user's own JWT, so the database applies RLS and permission checks to
 * them. Never a service-role client.
 */
export function createUserJwtClient(config: SupabaseConfig, accessToken: string): SupabaseClient {
  return createClient(config.url, config.publishableKey, {
    accessToken: async () => accessToken,
    global: config.fetch ? { fetch: config.fetch } : undefined,
  });
}

/** Stateless client for verifying a token; it never persists a session. */
export function createVerifierClient(config: SupabaseConfig): SupabaseClient {
  return createClient(config.url, config.publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: config.fetch ? { fetch: config.fetch } : undefined,
  });
}

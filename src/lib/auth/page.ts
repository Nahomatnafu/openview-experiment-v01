import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSupabaseConfig } from "../supabase/config";
import { hasStoredSession } from "../supabase/session-cookie";
import { getVerifiedIdentity } from "./request-session";
import type { VerifiedIdentity, VerifyOptions } from "./verify";

// Server-side route checks for pages. The proxy refreshes cookies but never
// authorizes; every protected page calls this itself.

export function loginPath(next: string, notice?: string): string {
  const params = new URLSearchParams({ next });
  if (notice) params.set("notice", notice);
  return `/login?${params}`;
}

// Strict by default: pages also confirm with Supabase Auth that the session
// still exists, so a replayed cookie stops working at sign-out rather than
// at token expiry.
export async function requireIdentity(
  path: string,
  options: VerifyOptions = { strict: true },
): Promise<VerifiedIdentity> {
  const identity = await getVerifiedIdentity(undefined, options);
  if (identity) return identity;
  const config = getSupabaseConfig();
  const hadSession = config ? hasStoredSession(await cookies(), config) : false;
  redirect(loginPath(path, hadSession ? "session-expired" : undefined));
}

/** Fixed notice texts; query values are never echoed into the page. */
export const notices: Record<string, string> = {
  "signed-out": "You have signed out.",
  "signed-out-locally":
    "Signed out on this device, but OpenView could not confirm it with the server. Sign out again if this is a shared device.",
  "link-invalid": "That link is invalid or has expired. Ask OpenView or your account owner for a new one.",
  "session-expired": "Your session ended. Sign in again to continue.",
  "invitation-accepted": "Invitation accepted. The account now appears below.",
  "password-updated": "Your password was updated.",
};

export function noticeText(value: unknown): string | null {
  return typeof value === "string" && Object.hasOwn(notices, value) ? notices[value] : null;
}

export function firstParam(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

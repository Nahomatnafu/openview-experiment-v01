import type { VerifiedRequestSession } from "../platform/session-contract";

// Claude owns this adapter. This base intentionally authorizes nobody.
// Replace with verified Supabase sessions, never a decoded/unverified cookie.
export async function getVerifiedRequestSession(
  request?: Request,
): Promise<VerifiedRequestSession | null> {
  if (typeof window !== "undefined") throw new Error("Session verification is server-only.");
  void request;
  return null;
}

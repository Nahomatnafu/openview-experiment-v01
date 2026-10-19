/** Server-only data boundary between authentication and cloud-tour routes. */
export interface VerifiedRequestSession {
  userId: string;
  aal: "aal1" | "aal2";
  /** Verified user's access token, for downstream RLS. Never return to the UI or log. */
  accessToken: string;
  /** Validated expiry, Unix seconds. */
  expiresAt: number;
}

import type { SupabaseClient } from "@supabase/supabase-js";
import { createCookieClient, createUserJwtClient, type CookieAdapter } from "../supabase/clients";
import type { SupabaseConfig } from "../supabase/config";
import { getStaffRole } from "./account-data";
import { isUuid } from "./authorize";
import { mfaErrorMessage, passwordErrorMessage, signInErrorMessage } from "./messages";
import { verifyAccessToken, type VerifiedIdentity } from "./verify";

// Framework-independent auth flows. Server Actions and route handlers are
// thin wrappers that supply the cookie adapter, so these run under test
// against a fake provider with the real Supabase SDK.

export type FlowResult<T = object> = ({ ok: true } & T) | { ok: false; message: string };

const unavailable = "Sign-in could not be completed. Nothing was changed; try again shortly.";

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length >= 3 && email.length <= 320 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
}

export async function passwordSignIn(
  config: SupabaseConfig,
  cookies: CookieAdapter,
  email: string,
  password: string,
): Promise<FlowResult<{ identity: VerifiedIdentity; staff: boolean }>> {
  const supabase = createCookieClient(config, cookies);
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.session) return { ok: false, message: signInErrorMessage(error ?? {}) };
  // Do not trust the returned session object: verify the issued token.
  const identity = await verifyAccessToken(data.session.access_token, config);
  if (!identity) {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, message: unavailable };
  }
  try {
    const staff = (await getStaffRole(config, identity)) !== null;
    return { ok: true, identity, staff };
  } catch {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, message: unavailable };
  }
}

// Supabase email link types this app accepts. "signup" and "magiclink" are
// absent on purpose: no public self-signup and no passwordless entry.
export const emailOtpTypes = ["invite", "recovery", "email", "email_change"] as const;
export type EmailOtpType = (typeof emailOtpTypes)[number];

export function isEmailOtpType(value: unknown): value is EmailOtpType {
  return (emailOtpTypes as readonly unknown[]).includes(value);
}

export async function confirmEmailLink(
  config: SupabaseConfig,
  cookies: CookieAdapter,
  tokenHash: string,
  type: EmailOtpType,
): Promise<FlowResult> {
  if (!/^[A-Za-z0-9_-]{8,512}$/.test(tokenHash))
    return { ok: false, message: "This link is invalid or has expired." };
  const supabase = createCookieClient(config, cookies);
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error || !data.session || !(await verifyAccessToken(data.session.access_token, config)))
    return { ok: false, message: "This link is invalid or has expired." };
  return { ok: true };
}

export async function exchangeAuthCode(
  config: SupabaseConfig,
  cookies: CookieAdapter,
  code: string,
): Promise<FlowResult> {
  if (!/^[A-Za-z0-9_-]{8,512}$/.test(code))
    return { ok: false, message: "This link is invalid or has expired." };
  const supabase = createCookieClient(config, cookies);
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.session || !(await verifyAccessToken(data.session.access_token, config)))
    return { ok: false, message: "This link is invalid or has expired." };
  return { ok: true };
}

export async function signOutLocal(config: SupabaseConfig, cookies: CookieAdapter): Promise<FlowResult> {
  const { error } = await createCookieClient(config, cookies).auth.signOut({ scope: "local" });
  // The SDK clears the local session even when the provider call fails; say
  // so rather than claiming the server-side session was revoked.
  return error
    ? { ok: false, message: "Signed out on this device, but OpenView could not confirm it with the server." }
    : { ok: true };
}

// Invitation tokens are two UUIDv4s without dashes (app_private.new_invitation_token).
export function isInvitationToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export async function acceptInvitation(
  config: SupabaseConfig,
  identity: VerifiedIdentity,
  token: unknown,
): Promise<FlowResult<{ tenantId: string }>> {
  const invalid = {
    ok: false as const,
    message:
      "This invitation is invalid, expired, already used, or for a different email address. Ask the account owner for a new one.",
  };
  if (!isInvitationToken(token)) return invalid;
  // The database checks the caller's confirmed email, expiry, revocation and
  // reuse, and reports every failure identically.
  const { data, error } = await createUserJwtClient(config, identity.accessToken).rpc(
    "accept_tenant_invitation",
    { p_token: token },
  );
  if (error) {
    return error.code === "42501"
      ? invalid
      : { ok: false, message: "The invitation could not be accepted right now. Nothing was changed; try again shortly." };
  }
  if (!isUuid(data)) return { ok: false, message: "The invitation could not be confirmed. Contact OpenView." };
  return { ok: true, tenantId: data };
}

export function validateNewPassword(password: unknown, confirm: unknown): string | null {
  if (typeof password !== "string" || password.length < 12)
    return "Use at least 12 characters.";
  if (password.length > 72) return "Use at most 72 characters.";
  if (password !== confirm) return "The passwords do not match.";
  return null;
}

export async function updatePassword(
  config: SupabaseConfig,
  cookies: CookieAdapter,
  password: string,
): Promise<FlowResult> {
  const supabase = createCookieClient(config, cookies);
  const { error } = await supabase.auth.updateUser({ password });
  return error ? { ok: false, message: passwordErrorMessage(error) } : { ok: true };
}

// ---------------------------------------------------------------------------
// TOTP MFA. The factor used is always looked up from the provider for the
// signed-in user; a client-supplied factor ID is only accepted if it is one
// of that user's own unverified TOTP factors.
// ---------------------------------------------------------------------------

export interface MfaState {
  verifiedFactorId: string | null;
  pendingFactorIds: string[];
}

async function mfaState(supabase: SupabaseClient): Promise<MfaState | null> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error || !data) return null;
  const totp = data.all.filter((f) => f.factor_type === "totp");
  return {
    verifiedFactorId: totp.find((f) => f.status === "verified")?.id ?? null,
    pendingFactorIds: totp.filter((f) => f.status !== "verified").map((f) => f.id),
  };
}

export async function getMfaState(config: SupabaseConfig, cookies: CookieAdapter): Promise<MfaState | null> {
  return mfaState(createCookieClient(config, cookies));
}

export interface TotpEnrollment {
  factorId: string;
  qrCode: string;
  secret: string;
}

export async function enrollTotp(
  config: SupabaseConfig,
  cookies: CookieAdapter,
): Promise<FlowResult<{ enrollment: TotpEnrollment }>> {
  const supabase = createCookieClient(config, cookies);
  const state = await mfaState(supabase);
  if (!state) return { ok: false, message: mfaErrorMessage({}) };
  if (state.verifiedFactorId)
    return { ok: false, message: "An authenticator is already set up. Enter its code instead." };
  // Abandoned set-up attempts would otherwise accumulate.
  for (const id of state.pendingFactorIds) await supabase.auth.mfa.unenroll({ factorId: id });
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `OpenView ${new Date().toISOString().slice(0, 10)}`,
  });
  if (error || !data || data.type !== "totp") return { ok: false, message: mfaErrorMessage(error ?? {}) };
  const qrCode = data.totp.qr_code;
  // Displayed only through <img>, which cannot run scripts; still require the
  // provider's data-URI form rather than arbitrary markup or a remote URL.
  if (!qrCode.startsWith("data:image/svg+xml")) return { ok: false, message: mfaErrorMessage({}) };
  return { ok: true, enrollment: { factorId: data.id, qrCode, secret: data.totp.secret } };
}

export async function verifyTotp(
  config: SupabaseConfig,
  cookies: CookieAdapter,
  code: unknown,
  pendingFactorId?: unknown,
): Promise<FlowResult> {
  if (typeof code !== "string" || !/^\d{6}$/.test(code.trim()))
    return { ok: false, message: "Enter the 6-digit code from your authenticator app." };
  const supabase = createCookieClient(config, cookies);
  const state = await mfaState(supabase);
  if (!state) return { ok: false, message: mfaErrorMessage({}) };
  const factorId =
    state.verifiedFactorId ??
    (typeof pendingFactorId === "string" && state.pendingFactorIds.includes(pendingFactorId)
      ? pendingFactorId
      : null);
  if (!factorId) return { ok: false, message: "Set up an authenticator app first." };
  const { data, error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
  if (error || !data) return { ok: false, message: mfaErrorMessage(error ?? {}) };
  // The upgraded session must itself verify as aal2.
  const identity = await verifyAccessToken(data.access_token, config);
  if (identity?.aal !== "aal2") return { ok: false, message: mfaErrorMessage({}) };
  return { ok: true };
}

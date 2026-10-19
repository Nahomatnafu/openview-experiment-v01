"use server";

import { redirect } from "next/navigation";
import { getStaffRole } from "@/lib/auth/account-data";
import { enrollTotp, verifyTotp, type TotpEnrollment } from "@/lib/auth/flows";
import { notConfiguredMessage } from "@/lib/auth/messages";
import { safeNextPath } from "@/lib/auth/redirect";
import { getVerifiedIdentity } from "@/lib/auth/request-session";
import { getSupabaseConfig, type SupabaseConfig } from "@/lib/supabase/config";
import { actionCookies } from "@/lib/supabase/next-cookies";

export type MfaActionState = { error?: string; enrollment?: TotpEnrollment } | undefined;

// Staff-only, re-checked on every action. The database independently
// requires aal2 for any operator or admin permission.
async function staffConfig(): Promise<SupabaseConfig | string> {
  const config = getSupabaseConfig();
  if (!config) return notConfiguredMessage;
  const identity = await getVerifiedIdentity(undefined, { strict: true });
  if (!identity) return "Your session ended. Sign in again.";
  try {
    if (!(await getStaffRole(config, identity))) return "This page is only for OpenView staff.";
  } catch {
    return "Your access could not be checked. Try again shortly.";
  }
  return config;
}

export async function startEnrollment(): Promise<MfaActionState> {
  const config = await staffConfig();
  if (typeof config === "string") return { error: config };
  const result = await enrollTotp(config, await actionCookies());
  return result.ok ? { enrollment: result.enrollment } : { error: result.message };
}

export async function submitCode(state: MfaActionState, formData: FormData): Promise<MfaActionState> {
  const config = await staffConfig();
  if (typeof config === "string") return { ...state, error: config };
  const result = await verifyTotp(config, await actionCookies(), formData.get("code"), formData.get("factorId"));
  if (!result.ok) return { ...state, error: result.message };
  redirect(safeNextPath(formData.get("next"), "/operator"));
}

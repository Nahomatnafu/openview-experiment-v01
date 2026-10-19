"use server";

import { redirect } from "next/navigation";
import { updatePassword, validateNewPassword } from "@/lib/auth/flows";
import { notConfiguredMessage } from "@/lib/auth/messages";
import { safeNextPath } from "@/lib/auth/redirect";
import { getVerifiedIdentity } from "@/lib/auth/request-session";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { actionCookies } from "@/lib/supabase/next-cookies";

export type PasswordState = { error?: string } | undefined;

export async function changePassword(_state: PasswordState, formData: FormData): Promise<PasswordState> {
  const config = getSupabaseConfig();
  if (!config) return { error: notConfiguredMessage };
  if (!(await getVerifiedIdentity(undefined, { strict: true })))
    return { error: "Your session ended. Sign in again to change your password." };
  const password = formData.get("password");
  const problem = validateNewPassword(password, formData.get("confirm"));
  if (problem) return { error: problem };
  const result = await updatePassword(config, await actionCookies(), password as string);
  if (!result.ok) return { error: result.message };
  const next = safeNextPath(formData.get("next"), "/account");
  redirect(next === "/account" ? "/account?notice=password-updated" : next);
}

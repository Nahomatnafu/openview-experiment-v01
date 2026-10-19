"use server";

import { redirect } from "next/navigation";
import { passwordSignIn, normalizeEmail } from "@/lib/auth/flows";
import { notConfiguredMessage } from "@/lib/auth/messages";
import { safeNextPath } from "@/lib/auth/redirect";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { actionCookies } from "@/lib/supabase/next-cookies";

export type SignInState = { error?: string; email?: string } | undefined;

export async function signIn(_state: SignInState, formData: FormData): Promise<SignInState> {
  const config = getSupabaseConfig();
  if (!config) return { error: notConfiguredMessage };
  const email = normalizeEmail(formData.get("email"));
  const password = formData.get("password");
  if (!email || typeof password !== "string" || password.length === 0 || password.length > 1024)
    return { error: "Enter your email address and password.", email: email ?? undefined };
  const next = safeNextPath(formData.get("next"));
  const result = await passwordSignIn(config, await actionCookies(), email, password);
  if (!result.ok) return { error: result.message, email };
  // OpenView staff always complete MFA before anything else.
  redirect(result.staff ? `/operator/mfa?next=${encodeURIComponent(next)}` : next);
}

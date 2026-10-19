"use server";

import { redirect } from "next/navigation";
import { confirmEmailLink, isEmailOtpType } from "@/lib/auth/flows";
import { safeNextPath } from "@/lib/auth/redirect";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { actionCookies } from "@/lib/supabase/next-cookies";

export type ConfirmState = { error?: string } | undefined;

// Runs only when the person presses Continue (POST, Origin-checked by Next),
// so email link scanners cannot consume the one-time link and a crafted link
// cannot silently sign a visitor into someone else's account.
export async function confirmLink(_state: ConfirmState, formData: FormData): Promise<ConfirmState> {
  const config = getSupabaseConfig();
  const tokenHash = formData.get("token_hash");
  const type = formData.get("type");
  if (!config || typeof tokenHash !== "string" || !isEmailOtpType(type))
    return { error: "This link is invalid or has expired." };
  const result = await confirmEmailLink(config, await actionCookies(), tokenHash, type);
  if (!result.ok) return { error: result.message };
  const next = safeNextPath(formData.get("next"));
  // Invited and recovering users have no usable password yet.
  if (type === "invite" || type === "recovery")
    redirect(`/account/password?next=${encodeURIComponent(next)}`);
  redirect(next);
}

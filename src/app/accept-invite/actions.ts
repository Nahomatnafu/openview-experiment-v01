"use server";

import { redirect } from "next/navigation";
import { acceptInvitation } from "@/lib/auth/flows";
import { notConfiguredMessage } from "@/lib/auth/messages";
import { getVerifiedIdentity } from "@/lib/auth/request-session";
import { getSupabaseConfig } from "@/lib/supabase/config";

export type AcceptState = { error?: string } | undefined;

export async function acceptInvite(_state: AcceptState, formData: FormData): Promise<AcceptState> {
  const config = getSupabaseConfig();
  if (!config) return { error: notConfiguredMessage };
  // Re-verified here (strict: the session must still exist), never taken
  // from the page that rendered the form.
  const identity = await getVerifiedIdentity(undefined, { strict: true });
  if (!identity) return { error: "Your session ended. Sign in again, then reopen the invitation link." };
  const result = await acceptInvitation(config, identity, formData.get("token"));
  if (!result.ok) return { error: result.message };
  redirect("/account?notice=invitation-accepted");
}

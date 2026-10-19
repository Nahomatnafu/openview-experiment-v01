import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell, Notice } from "@/lib/auth/ui/AuthShell";
import { firstParam, noticeText } from "@/lib/auth/page";
import { notConfiguredMessage } from "@/lib/auth/messages";
import { safeNextPath } from "@/lib/auth/redirect";
import { getVerifiedIdentity } from "@/lib/auth/request-session";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in · OpenView", robots: { index: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = safeNextPath(firstParam(params.next));
  // Strict, matching protected pages, so a revoked cookie cannot loop.
  if (await getVerifiedIdentity(undefined, { strict: true })) redirect(next);
  const configured = getSupabaseConfig() !== null;
  return (
    <AuthShell
      title="Sign in"
      lead="OpenView accounts are by invitation. Use the email address your invitation was sent to."
    >
      <Notice text={noticeText(firstParam(params.notice))} />
      {configured ? <LoginForm next={next} /> : <Notice tone="error" text={notConfiguredMessage} />}
    </AuthShell>
  );
}

import type { Metadata } from "next";
import { AuthShell } from "@/lib/auth/ui/AuthShell";
import { firstParam, requireIdentity } from "@/lib/auth/page";
import { safeNextPath } from "@/lib/auth/redirect";
import { PasswordForm } from "./PasswordForm";

export const metadata: Metadata = { title: "Password · OpenView", robots: { index: false } };

export default async function PasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const identity = await requireIdentity("/account/password", { strict: true });
  const next = safeNextPath(firstParam((await searchParams).next), "/account");
  return (
    <AuthShell title="Choose a password" lead="Use at least 12 characters. You will use it with your email address to sign in.">
      <PasswordForm next={next} email={identity.email} />
    </AuthShell>
  );
}

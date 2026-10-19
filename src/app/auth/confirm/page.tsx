import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { hostFromHeaders } from "@/lib/auth/http";
import { AuthShell, Notice, styles } from "@/lib/auth/ui/AuthShell";
import { isEmailOtpType } from "@/lib/auth/flows";
import { firstParam, notices } from "@/lib/auth/page";
import { safeNextPath } from "@/lib/auth/redirect";
import { ConfirmForm } from "./ConfirmForm";

export const metadata: Metadata = { title: "Confirm · OpenView", robots: { index: false } };

const leads: Record<string, string> = {
  invite: "Continue to accept your OpenView account invitation and choose a password.",
  recovery: "Continue to choose a new password.",
  email: "Continue to confirm your email address.",
  email_change: "Continue to confirm your new email address.",
};

export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const tokenHash = firstParam(params.token_hash);
  const type = firstParam(params.type);
  if (!tokenHash || !isEmailOtpType(type)) {
    return (
      <AuthShell title="Link not valid">
        <Notice tone="error" text={notices["link-invalid"]} />
        <Link className={styles.link} href="/login">
          Go to sign in
        </Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Confirm it’s you" lead={leads[type]}>
      <ConfirmForm
        tokenHash={tokenHash}
        type={type}
        next={safeNextPath(firstParam(params.next), undefined, hostFromHeaders(await headers()))}
      />
    </AuthShell>
  );
}

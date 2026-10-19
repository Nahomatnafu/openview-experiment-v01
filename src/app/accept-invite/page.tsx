import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, Notice, SignOutButton, styles } from "@/lib/auth/ui/AuthShell";
import { isInvitationToken } from "@/lib/auth/flows";
import { firstParam, loginPath } from "@/lib/auth/page";
import { getVerifiedIdentity } from "@/lib/auth/request-session";
import { AcceptForm } from "./AcceptForm";

export const metadata: Metadata = { title: "Accept invitation · OpenView", robots: { index: false } };

export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const token = firstParam((await searchParams).token);
  if (!isInvitationToken(token)) {
    return (
      <AuthShell title="Invitation not valid">
        <Notice
          tone="error"
          text="This invitation link is incomplete or invalid. Open the full link from your invitation, or ask the account owner for a new one."
        />
      </AuthShell>
    );
  }
  const identity = await getVerifiedIdentity(undefined, { strict: true });
  if (!identity) {
    return (
      <AuthShell
        title="Accept invitation"
        lead="Sign in with the email address this invitation was sent to. If you are new to OpenView, first use the account set-up link from your invitation email."
      >
        <Link className={styles.primary} href={loginPath(`/accept-invite?token=${token}`)} style={{ display: "grid", placeItems: "center", textDecoration: "none" }}>
          Sign in to continue
        </Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell
      title="Accept invitation"
      lead="The invitation must match the email address you are signed in with."
    >
      <p className={styles.lead}>
        Signed in as <strong>{identity.email ?? "your account"}</strong>.
      </p>
      <AcceptForm token={token} />
      <div className={styles.actions}>
        <span className={styles.meta}>Wrong account?</span>
        <SignOutButton />
      </div>
    </AuthShell>
  );
}

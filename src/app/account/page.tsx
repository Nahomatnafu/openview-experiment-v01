import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell, Notice, SignOutButton, styles } from "@/lib/auth/ui/AuthShell";
import { getStaffRole, listMemberships, type Membership } from "@/lib/auth/account-data";
import { firstParam, noticeText, requireIdentity } from "@/lib/auth/page";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Your account · OpenView", robots: { index: false } };

const roleNames = { owner: "Owner", editor: "Editor", reviewer: "Reviewer" } as const;

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const identity = await requireIdentity("/account");
  const notice = noticeText(firstParam((await searchParams).notice));
  // requireIdentity only returns when configured.
  const config = getSupabaseConfig()!;
  let memberships: Membership[] | null = null;
  let staffRole: "admin" | "operator" | null = null;
  let loadError: string | null = null;
  try {
    [memberships, staffRole] = await Promise.all([
      listMemberships(config, identity),
      getStaffRole(config, identity),
    ]);
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Your account details could not be loaded.";
  }

  return (
    <AuthShell title="Your account">
      <Notice text={notice} />
      <p className={styles.lead}>
        Signed in as <strong>{identity.email ?? "your account"}</strong>
        {identity.aal === "aal2" ? " · verified with an authenticator" : ""}.
      </p>
      <Notice tone="error" text={loadError} />

      {memberships ? (
        <section>
          <h2>Client accounts</h2>
          {memberships.length === 0 ? (
            <p className={styles.meta}>
              You are not a member of any client account yet. Open your invitation link to join one.
            </p>
          ) : (
            <ul className={styles.list}>
              {memberships.map((m) => (
                <li key={m.tenantId}>
                  <strong>{m.tenantName}</strong>
                  <span className={styles.meta}>{roleNames[m.role] ?? m.role}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <div className={styles.actions}>
        <Link className={styles.link} href="/spaces">
          Open your spaces
        </Link>
        {staffRole ? (
          <Link className={styles.link} href="/operator">
            OpenView operator tools
          </Link>
        ) : null}
        <Link className={styles.link} href="/account/password">
          Change password
        </Link>
      </div>
      <SignOutButton />
    </AuthShell>
  );
}

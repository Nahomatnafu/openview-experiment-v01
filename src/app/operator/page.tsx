import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell, Notice, SignOutButton, styles } from "@/lib/auth/ui/AuthShell";
import {
  getStaffRole,
  listActiveOperatorAssignments,
  type OperatorAssignment,
} from "@/lib/auth/account-data";
import { operatorGate } from "@/lib/auth/gates";
import { requireIdentity } from "@/lib/auth/page";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Operator · OpenView", robots: { index: false } };

export default async function OperatorPage() {
  // Strict: a signed-out session's token is refused even before it expires.
  const identity = await requireIdentity("/operator", { strict: true });
  const config = getSupabaseConfig()!;
  let staff: "admin" | "operator" | null;
  try {
    staff = await getStaffRole(config, identity);
  } catch {
    return (
      <AuthShell title="Operator tools">
        <Notice tone="error" text="Your access could not be checked. Try again shortly." />
      </AuthShell>
    );
  }
  const gate = operatorGate(identity, staff);
  if (gate === "not-staff") {
    return (
      <AuthShell title="Not available">
        <Notice tone="error" text="Operator tools are only for OpenView staff." />
        <Link className={styles.link} href="/account">
          Back to your account
        </Link>
      </AuthShell>
    );
  }
  // Required step-up. The database also refuses operator access without aal2.
  if (gate !== "allowed") redirect("/operator/mfa?next=%2Foperator");

  let assignments: OperatorAssignment[] | null = null;
  let loadError: string | null = null;
  try {
    assignments = await listActiveOperatorAssignments(config, identity);
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Assignments could not be loaded.";
  }
  return (
    <AuthShell
      title="Operator tools"
      lead={`Signed in as ${identity.email ?? "OpenView staff"} (${staff}), verified with an authenticator.`}
    >
      <Notice tone="error" text={loadError} />
      {assignments ? (
        <section>
          <h2>Active client access</h2>
          {assignments.length === 0 ? (
            <p className={styles.meta}>No active operator assignments. An OpenView admin grants time-limited access per client.</p>
          ) : (
            <ul className={styles.list}>
              {assignments.map((a) => (
                <li key={a.id}>
                  <strong>{a.tenantName ?? "Client account"}</strong>
                  <span className={styles.meta}>{a.reason}</span>
                  <span className={styles.meta}>Expires {new Date(a.expiresAt).toUTCString()}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
      <div className={styles.actions}>
        <Link className={styles.link} href="/spaces">
          Spaces
        </Link>
        <Link className={styles.link} href="/account">
          Your account
        </Link>
      </div>
      <SignOutButton />
    </AuthShell>
  );
}

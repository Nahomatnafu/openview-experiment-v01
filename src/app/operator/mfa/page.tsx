import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell, Notice, SignOutButton } from "@/lib/auth/ui/AuthShell";
import { getStaffRole } from "@/lib/auth/account-data";
import { getMfaState } from "@/lib/auth/flows";
import { operatorGate } from "@/lib/auth/gates";
import { firstParam, requireIdentity } from "@/lib/auth/page";
import { safeNextPath } from "@/lib/auth/redirect";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { readOnlyCookies } from "@/lib/supabase/next-cookies";
import { MfaForm } from "./MfaForm";

export const metadata: Metadata = { title: "Verify · OpenView", robots: { index: false } };

export default async function OperatorMfaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const next = safeNextPath(firstParam((await searchParams).next), "/operator");
  const identity = await requireIdentity(`/operator/mfa?next=${encodeURIComponent(next)}`, { strict: true });
  const config = getSupabaseConfig()!;
  let staff: "admin" | "operator" | null;
  try {
    staff = await getStaffRole(config, identity);
  } catch {
    return (
      <AuthShell title="Verification">
        <Notice tone="error" text="Your access could not be checked. Try again shortly." />
      </AuthShell>
    );
  }
  // Client users are not asked for staff MFA; send them where they were going.
  const gate = operatorGate(identity, staff);
  if (gate === "not-staff") redirect(next.startsWith("/operator") ? "/account" : next);
  if (gate === "allowed") redirect(next);
  const state = await getMfaState(config, await readOnlyCookies());
  if (!state) {
    return (
      <AuthShell title="Verification">
        <Notice tone="error" text="Verification is unavailable right now. Try again shortly." />
        <SignOutButton />
      </AuthShell>
    );
  }
  return (
    <AuthShell title={state.verifiedFactorId ? "Enter your code" : "Set up two-step verification"}>
      <MfaForm mode={state.verifiedFactorId ? "verify" : "enroll"} next={next} />
      <SignOutButton />
    </AuthShell>
  );
}

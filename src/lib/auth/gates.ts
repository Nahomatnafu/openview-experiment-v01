import type { VerifiedRequestSession } from "../platform/session-contract";

export type OperatorGate = "sign-in" | "not-staff" | "mfa-required" | "allowed";

/**
 * Operator area decision. Only a verified aal2 session of an OpenView staff
 * member is allowed; the aal comes from the verified token, never from the
 * browser. The database separately requires aal2 for operator permissions.
 */
export function operatorGate(
  session: Pick<VerifiedRequestSession, "aal"> | null,
  staffRole: "admin" | "operator" | null,
): OperatorGate {
  if (!session) return "sign-in";
  if (!staffRole) return "not-staff";
  return session.aal === "aal2" ? "allowed" : "mfa-required";
}

"use client";

import { useActionState, useState, useTransition } from "react";
import { startEnrollment, submitCode, type MfaActionState } from "./actions";
import { styles } from "@/lib/auth/ui/AuthShell";

export function MfaForm({ mode, next }: { mode: "enroll" | "verify"; next: string }) {
  const [enrolled, setEnrolled] = useState<MfaActionState>(undefined);
  const [state, action, pending] = useActionState<MfaActionState, FormData>(submitCode, undefined);
  const [starting, startTransition] = useTransition();
  const enrollment = enrolled?.enrollment;
  const error = state?.error ?? enrolled?.error;

  if (mode === "enroll" && !enrollment) {
    return (
      <div className={styles.form}>
        <p className={styles.lead}>
          OpenView staff must use an authenticator app (for example 1Password, Google Authenticator or Microsoft
          Authenticator) every time they sign in.
        </p>
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        <button
          className={styles.primary}
          type="button"
          disabled={starting}
          onClick={() => startTransition(async () => setEnrolled(await startEnrollment()))}
        >
          {starting ? "Preparing…" : "Set up authenticator"}
        </button>
      </div>
    );
  }

  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="next" value={next} />
      {enrollment ? (
        <>
          <p className={styles.lead}>Scan this code with your authenticator app, then enter the 6-digit code it shows.</p>
          {/* Provider-generated SVG data URI; an <img> cannot run scripts. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.qr} src={enrollment.qrCode} alt="Authenticator set-up QR code" />
          <p className={styles.meta}>
            Can’t scan? Enter this key manually: <span className={styles.secret}>{enrollment.secret}</span>
          </p>
          <input type="hidden" name="factorId" value={enrollment.factorId} />
        </>
      ) : (
        <p className={styles.lead}>Enter the 6-digit code from your authenticator app.</p>
      )}
      <label className={styles.field}>
        Authentication code
        <input
          className={styles.code}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          autoFocus
        />
      </label>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <button className={styles.primary} type="submit" disabled={pending}>
        {pending ? "Verifying…" : "Verify"}
      </button>
    </form>
  );
}

"use client";

import { useActionState } from "react";
import { changePassword, type PasswordState } from "./actions";
import { styles } from "@/lib/auth/ui/AuthShell";

export function PasswordForm({ next, email }: { next: string; email: string | null }) {
  const [state, action, pending] = useActionState<PasswordState, FormData>(changePassword, undefined);
  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="next" value={next} />
      {/* Lets password managers associate the new password with the account. */}
      <input type="hidden" name="username" autoComplete="username" value={email ?? ""} readOnly />
      <label className={styles.field}>
        New password
        <input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={72} />
      </label>
      <label className={styles.field}>
        Confirm new password
        <input name="confirm" type="password" autoComplete="new-password" required minLength={12} maxLength={72} />
      </label>
      {state?.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button className={styles.primary} type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}

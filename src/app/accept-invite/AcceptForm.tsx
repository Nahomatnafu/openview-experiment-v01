"use client";

import { useActionState } from "react";
import { acceptInvite, type AcceptState } from "./actions";
import { styles } from "@/lib/auth/ui/AuthShell";

export function AcceptForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<AcceptState, FormData>(acceptInvite, undefined);
  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="token" value={token} />
      {state?.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button className={styles.primary} type="submit" disabled={pending}>
        {pending ? "Accepting…" : "Accept invitation"}
      </button>
    </form>
  );
}

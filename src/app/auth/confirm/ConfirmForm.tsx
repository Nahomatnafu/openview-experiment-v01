"use client";

import { useActionState } from "react";
import { confirmLink, type ConfirmState } from "./actions";
import { styles } from "@/lib/auth/ui/AuthShell";

export function ConfirmForm({ tokenHash, type, next }: { tokenHash: string; type: string; next: string }) {
  const [state, action, pending] = useActionState<ConfirmState, FormData>(confirmLink, undefined);
  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="next" value={next} />
      {state?.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button className={styles.primary} type="submit" disabled={pending}>
        {pending ? "Confirming…" : "Continue"}
      </button>
    </form>
  );
}

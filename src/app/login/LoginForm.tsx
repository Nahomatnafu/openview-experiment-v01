"use client";

import { useActionState } from "react";
import { signIn, type SignInState } from "./actions";
import { styles } from "@/lib/auth/ui/AuthShell";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, undefined);
  return (
    <form className={styles.form} action={action}>
      <input type="hidden" name="next" value={next} />
      <label className={styles.field}>
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={320}
          defaultValue={state?.email}
        />
      </label>
      <label className={styles.field}>
        Password
        <input name="password" type="password" autoComplete="current-password" required maxLength={1024} />
      </label>
      {state?.error ? (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button className={styles.primary} type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

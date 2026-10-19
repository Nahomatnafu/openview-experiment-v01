import Link from "next/link";
import styles from "./auth.module.css";

export { styles };

export function AuthShell({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children: React.ReactNode;
}) {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <Link className={styles.brand} href="/">
          OpenView
        </Link>
        <h1>{title}</h1>
        {lead ? <p className={styles.lead}>{lead}</p> : null}
        {children}
      </div>
    </main>
  );
}

export function Notice({ text, tone = "notice" }: { text: string | null; tone?: "notice" | "error" }) {
  if (!text) return null;
  return (
    <p className={tone === "error" ? styles.error : styles.notice} role={tone === "error" ? "alert" : "status"}>
      {text}
    </p>
  );
}

/** Plain HTML POST; /auth/logout checks Origin. */
export function SignOutButton() {
  return (
    <form method="post" action="/auth/logout">
      <button type="submit">Sign out</button>
    </form>
  );
}

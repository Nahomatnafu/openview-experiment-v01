import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Two execution modes for the same tests:
//
// * Default: PGlite (real PostgreSQL compiled to WebAssembly). Loads
//   simulated-supabase.sql (SIMULATED auth/storage, see that file), then the
//   actual migration files. Development evidence only.
// * OPENVIEW_TEST_DATABASE_URL set: a disposable real Supabase database (for
//   example `supabase start` + `supabase db reset`, port 54322). Migrations must
//   already be applied; nothing is simulated except the JWT claims PostgREST
//   would normally set from a verified token. A remote host additionally
//   needs OPENVIEW_TEST_DATABASE_ALLOW_REMOTE=1 and the provider's CA
//   certificate in OPENVIEW_TEST_DATABASE_CA_FILE.
//
// Every test runs inside a transaction that is rolled back, so no fixture data
// remains. Only the session user (the database owner) seeds and inspects
// data; every permission assertion runs under SET ROLE anon/authenticated.

const here = path.dirname(fileURLToPath(import.meta.url));
export const supabaseDir = path.resolve(here, "..");

export interface Result<T> {
  rows: T[];
  rowCount: number;
}

export interface TestDatabase {
  readonly mode: "pglite-simulated-supabase" | "real-supabase";
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<Result<T>>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
}

export async function sqlFiles(folder: "migrations" | "rollback") {
  const dir = path.join(supabaseDir, folder);
  const names = (await readdir(dir)).filter((n) => n.endsWith(".sql")).sort();
  return Promise.all(
    names.map(async (name) => ({ name, sql: await readFile(path.join(dir, name), "utf8") })),
  );
}

// Known before any connection opens, so tests can declare mode-specific skips.
export function testDatabaseMode(): TestDatabase["mode"] {
  return process.env.OPENVIEW_TEST_DATABASE_URL ? "real-supabase" : "pglite-simulated-supabase";
}

export async function openTestDatabase(): Promise<TestDatabase> {
  const url = process.env.OPENVIEW_TEST_DATABASE_URL;
  return url ? openRealSupabase(url) : openPglite();
}

async function openPglite(): Promise<TestDatabase> {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  await db.exec(await readFile(path.join(here, "simulated-supabase.sql"), "utf8"));
  for (const migration of await sqlFiles("migrations")) {
    try {
      await db.exec(migration.sql);
    } catch (error) {
      throw new Error(`Migration ${migration.name} failed: ${(error as Error).message}`);
    }
  }
  return {
    mode: "pglite-simulated-supabase",
    async query<T>(sql: string, params?: unknown[]) {
      const result = await db.query<T>(sql, params);
      return { rows: result.rows, rowCount: result.affectedRows ?? result.rows.length };
    },
    async exec(sql: string) {
      await db.exec(sql);
    },
    close: () => db.close(),
  };
}

async function openRealSupabase(url: string): Promise<TestDatabase> {
  const parsed = new URL(url);
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  const local = ["localhost", "127.0.0.1", "::1"].includes(host);
  if (!local && process.env.OPENVIEW_TEST_DATABASE_ALLOW_REMOTE !== "1")
    throw new Error(
      "Refusing a non-local test database. Use a disposable environment and set OPENVIEW_TEST_DATABASE_ALLOW_REMOTE=1 deliberately.",
    );
  // Remote databases require TLS verified against the provider's CA
  // certificate (OPENVIEW_TEST_DATABASE_CA_FILE, or sslrootcert in the URL).
  // Connection settings are passed explicitly so URL ssl parameters cannot
  // override verification.
  const caFile = process.env.OPENVIEW_TEST_DATABASE_CA_FILE || parsed.searchParams.get("sslrootcert");
  if (!local && !caFile)
    throw new Error("Remote test databases require OPENVIEW_TEST_DATABASE_CA_FILE (the provider's CA certificate).");
  const { default: pg } = await import("pg");
  const client = new pg.Client({
    host,
    port: parsed.port ? Number(parsed.port) : 5432,
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: decodeURIComponent(parsed.pathname.slice(1)) || "postgres",
    ssl: caFile ? { ca: await readFile(caFile, "utf8"), rejectUnauthorized: true, servername: host } : false,
  });
  await client.connect();
  const applied = await client.query(
    "select to_regclass('public.tenants') is not null as ready",
  );
  if (!applied.rows[0]?.ready) {
    await client.end();
    throw new Error("Apply the migrations first, e.g. `supabase db reset`.");
  }
  return {
    mode: "real-supabase",
    async query<T>(sql: string, params?: unknown[]) {
      const result = await client.query(sql, params as unknown[]);
      return { rows: result.rows as T[], rowCount: result.rowCount ?? 0 };
    },
    async exec(sql: string) {
      await client.query(sql);
    },
    close: () => client.end(),
  };
}

// Removes rows the way the Storage API would after the provider's deletion
// guard admits it. PGLITE SIMULATOR ONLY: real Supabase rejects direct DELETE
// on storage tables, and real cleanup must call the Storage API instead
// (scripts/supabase/storage-cleanup.mjs, exercised by storage-api.test.ts).
export async function simulateStorageApiCleanup(db: TestDatabase, bucket: string) {
  if (db.mode !== "pglite-simulated-supabase")
    throw new Error("Direct storage deletion is simulator-only; use the Storage API on real Supabase.");
  await actAsDatabaseOwner(db);
  await db.query("select set_config('openview_sim.storage_api', 'on', true)");
  await db.query("delete from storage.objects where bucket_id = $1", [bucket]);
  await db.query("delete from storage.buckets where id = $1", [bucket]);
  await db.query("select set_config('openview_sim.storage_api', '', true)");
}

export type Actor =
  | "anon"
  | "service_role"
  | { sub: string; aal?: "aal1" | "aal2" };

// Simulates what PostgREST does after verifying a Supabase JWT: switch to the
// API role and expose the claims. The claims are set directly by the test.
export async function actAs(db: TestDatabase, actor: Actor) {
  await db.exec("reset role");
  const role = typeof actor === "string" ? actor : "authenticated";
  const claims =
    typeof actor === "string"
      ? { role }
      : { sub: actor.sub, role, aal: actor.aal ?? "aal1" };
  await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
  await db.exec(`set local role ${role}`);
}

// The database owner: used only to seed fixtures and inspect results.
export async function actAsDatabaseOwner(db: TestDatabase) {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims', '', true)");
}

export async function inTransaction(db: TestDatabase, run: () => Promise<void>) {
  await db.exec("begin");
  try {
    await run();
  } finally {
    await db.exec("rollback");
  }
}

// Runs a statement that must fail, then restores the transaction.
export async function expectFailure(
  db: TestDatabase,
  sql: string,
  params: unknown[] = [],
  pattern: RegExp = /permission denied|row-level security|not permitted|invalid or expired/,
) {
  await db.exec("savepoint expected_failure");
  let message: string | undefined;
  try {
    await db.query(sql, params);
  } catch (error) {
    message = (error as Error).message;
  }
  if (message === undefined) {
    await db.exec("release savepoint expected_failure");
    throw new Error(`Expected failure but succeeded: ${sql} ${JSON.stringify(params)}`);
  }
  await db.exec("rollback to savepoint expected_failure");
  if (!pattern.test(message))
    throw new Error(`Unexpected error for ${sql}: ${message}`);
}

// Multi-statement variant (migration files, DO blocks).
export async function expectExecFailure(db: TestDatabase, sql: string, pattern: RegExp) {
  await db.exec("savepoint expected_exec_failure");
  let message: string | undefined;
  try {
    await db.exec(sql);
  } catch (error) {
    message = (error as Error).message;
  }
  if (message === undefined) {
    await db.exec("release savepoint expected_exec_failure");
    throw new Error("Expected the SQL script to fail but it succeeded.");
  }
  await db.exec("rollback to savepoint expected_exec_failure");
  if (!pattern.test(message)) throw new Error(`Unexpected script error: ${message}`);
}

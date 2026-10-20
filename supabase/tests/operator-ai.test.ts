import { afterAll, beforeAll, expect, it } from "vitest";
import {
  actAs,
  actAsDatabaseOwner,
  expectExecFailure,
  expectFailure,
  inTransaction,
  openTestDatabase,
  sqlFiles,
  type TestDatabase,
} from "./database";

// Operator AI SQL under restricted roles. In the default PGlite mode the Auth
// and Storage schemas are simulated; this is not evidence of real Supabase
// JWT/MFA or Storage behavior.

let db: TestDatabase;
beforeAll(async () => {
  db = await openTestDatabase();
});
afterAll(async () => {
  await db?.close();
});

const uid = (n: number) => "c0000000-0000-4000-8000-" + String(n).padStart(12, "0");
const owner = uid(1), editor = uid(2), reviewer = uid(3), outsider = uid(4);
const operator = uid(5), noGrant = uid(6), expired = uid(7), admin = uid(8), otherOperator = uid(9);
const tenant = uid(10), foreign = uid(11);
const space = uid(20), foreignSpace = uid(21);
const asset = uid(30), asset2 = uid(31), foreignAsset = uid(32);
const scene = uid(40), scene2 = uid(41), link = uid(42);
const op = { sub: operator, aal: "aal2" as const };

const tourDoc = {
  scenes: [
    { id: scene, name: "Bedroom", originalFilename: "USquare_Edited-08.jpg", order: 0, assetId: asset },
    { id: scene2, name: "Living", originalFilename: "USquare_Edited-09.jpg", order: 1, assetId: asset2 },
  ],
  connections: [{ id: link, from: scene, to: scene2, yaw: 12.5, pitch: -30, surface: "floor", size: 60 }],
};

async function seed() {
  await actAsDatabaseOwner(db);
  for (const id of [owner, editor, reviewer, outsider, operator, noGrant, expired, admin, otherOperator])
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [id, id + "@example.test"]);
  await db.query("insert into public.tenants(id,name) values($1,'AI A'),($2,'AI B')", [tenant, foreign]);
  await db.query(
    "insert into public.tenant_memberships(tenant_id,user_id,role) values($1,$2,'owner'),($1,$3,'editor'),($1,$4,'reviewer'),($5,$6,'owner')",
    [tenant, owner, editor, reviewer, foreign, outsider],
  );
  await db.query("insert into public.spaces(id,tenant_id,name) values($1,$2,'Room A'),($3,$4,'Room B')", [space, tenant, foreignSpace, foreign]);
  await db.query("insert into public.space_assignments(tenant_id,space_id,user_id) values($1,$2,$3)", [tenant, space, editor]);
  await db.query(
    "insert into public.platform_staff(user_id,role) values($1,'operator'),($2,'operator'),($3,'operator'),($4,'admin'),($5,'operator')",
    [operator, noGrant, expired, admin, otherOperator],
  );
  await db.query(
    "insert into public.operator_assignments(tenant_id,operator_id,reason,created_at,expires_at) values($1,$2,'AI fixture',now(),now()+interval '1 day'),($1,$3,'Expired',now()-interval '2 days',now()-interval '1 day'),($4,$5,'Other client',now(),now()+interval '1 day')",
    [tenant, operator, expired, foreign, otherOperator],
  );
  for (const [id, s, t, name] of [[asset, space, tenant, "USquare_Edited-08.jpg"], [asset2, space, tenant, "USquare_Edited-09.jpg"], [foreignAsset, foreignSpace, foreign, "b.jpg"]])
    await db.query(
      "insert into public.space_assets(id,tenant_id,space_id,created_by,original_filename,content_type,declared_bytes,original_path,status,width,height,sha256,viewer_path,thumbnail_path) values($1::uuid,$2::uuid,$3::uuid,$4,$5,'image/jpeg',100,$2::text||'/'||$3::text||'/'||$1::text||'/original','ready',8000,4000,$6,$2::text||'/'||$3::text||'/'||$1::text||'/viewer.jpg',$2::text||'/'||$3::text||'/'||$1::text||'/thumbnail.jpg')",
      [id, t, s, owner, name, "a".repeat(64)],
    );
  await db.query("insert into public.space_tours(space_id,tenant_id,revision,document) values($1,$2,3,$3)", [space, tenant, tourDoc]);
  await db.query("select set_config('request.jwt.claims',$1,true)", [JSON.stringify({ sub: admin, role: "authenticated", aal: "aal2" })]);
  await db.exec("set local role authenticated");
  await db.query("select public.ai_set_budget($1,10,1,2)", [tenant]);
  await actAsDatabaseOwner(db);
}

function scenario(name: string, run: () => Promise<void>) {
  it(name, () => inTransaction(db, async () => { await seed(); await run(); }));
}

async function one<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T> {
  const row = (await db.query<Record<string, T>>(sql, params)).rows[0];
  return Object.values(row)[0];
}

let keyCounter = 0;
const key = () => "test-key-" + String(++keyCounter).padStart(10, "0");
const camera = { yaw: 10, pitch: -5, fov: 80 };
const mask = { strokes: [{ mode: "paint", radius: 0.05, points: [[0.5, 0.5]] }], feather: 8 };

async function variation(actor: { sub: string; aal: "aal1" | "aal2" } = op) {
  await actAs(db, actor);
  return one<{ id: string; revision: number }>("select public.ai_create_variation($1,'Modern',3)", [space]);
}
async function job(variationId: string, options: { key?: string; model?: [string, string, string]; base?: string | null; prompt?: string } = {}) {
  const [provider, model, resolution] = options.model ?? ["mock", "openview-mock-tint", "1K"];
  return one<{ id: string; reserved_usd: number; duplicate: boolean; status: string }>(
    "select public.ai_create_job($1,$2,$3,$4,'edit',$5,$6,$7,$8,$9,$10,$11)",
    [variationId, scene, options.base ?? null, options.key ?? key(), options.prompt ?? "Replace the chair with a white leather chair",
      camera, mask, [scene2], provider, model, resolution],
  );
}
async function asService() {
  await actAs(db, "service_role");
}
// Claim fencing: each claim returns a token that later worker calls present.
const tokens = new Map<string, string>();
const tok = (jobId: string) => tokens.get(jobId) ?? null;
async function claim<T = Record<string, unknown>>(jobId: string | null): Promise<T> {
  const result = await one<{ claimToken?: string; job?: { id: string } } | null>("select public.ai_claim_job($1,120)", [jobId]);
  if (result?.claimToken && result.job) tokens.set(result.job.id, result.claimToken);
  return result as T;
}
async function stored(jobId: string, ext = "png", overrides: Record<string, unknown> = {}) {
  await actAsDatabaseOwner(db);
  const prefix = `${tenant}/${space}/ai/${jobId}/`;
  for (const name of [`master.${ext}`, "patch.png", "viewer.jpg"])
    await db.query("insert into storage.objects(bucket_id,name) values('tenant-media',$1)", [prefix + name]);
  return {
    masterPath: prefix + `master.${ext}`, masterSha256: "b".repeat(64), masterContentType: "image/png", masterWidth: 1024,
    masterHeight: 1024, patchPath: prefix + "patch.png", patchX: 100, patchY: 200, patchWidth: 400, patchHeight: 300,
    viewerPath: prefix + "viewer.jpg", equirectWidth: 8000, equirectHeight: 4000, sourcePxPerDegree: 22.2, patchPxPerDegree: 12.8, ...overrides,
  };
}
async function runToSuccess(jobId: string, cost: number | null = 0, overrides: Record<string, unknown> = {}) {
  await asService();
  await claim(jobId);
  await one("select public.ai_mark_dispatched($1,$2,300)", [jobId, tok(jobId)]);
  const output = await stored(jobId, "png", overrides);
  await asService();
  return one<{ stored: boolean; output: { id: string }; job: { status: string; cost_status: string } }>(
    "select public.ai_complete_job($1,$4,$2,$3,'gen-123')", [jobId, output, cost, tok(jobId)]);
}

scenario("anonymous, client roles, staff without MFA/grant and foreign operators are denied AI generation", async () => {
  const denied = [
    "anon" as const,
    { sub: owner, aal: "aal2" as const },
    { sub: editor, aal: "aal2" as const },
    { sub: reviewer, aal: "aal2" as const },
    { sub: outsider, aal: "aal2" as const },
    { sub: operator, aal: "aal1" as const },
    { sub: noGrant, aal: "aal2" as const },
    { sub: expired, aal: "aal2" as const },
    { sub: otherOperator, aal: "aal2" as const },
  ];
  for (const actor of denied) {
    await actAs(db, actor);
    await expectFailure(db, "select public.ai_create_variation($1,'X',3)", [space], /Not allowed|permission denied/);
  }
  // A permitted operator still cannot target another client's space.
  await actAs(db, op);
  await expectFailure(db, "select public.ai_create_variation($1,'X',0)", [foreignSpace], /Not allowed/);
  const v = await variation();
  for (const actor of denied.slice(1)) {
    await actAs(db, actor);
    await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','x',$4,$5,'{}','mock','openview-mock-tint','1K')",
      [v.id, scene, key(), camera, mask], /Not allowed/);
  }
});

scenario("AI tables are unreachable directly; reviewers see review state without generation powers", async () => {
  for (const role of [{ sub: operator, aal: "aal2" as const }, { sub: owner }, "service_role" as const]) {
    await actAs(db, role);
    await expectFailure(db, "select * from app_private.ai_jobs", [], /permission denied/);
    await expectFailure(db, "insert into app_private.ai_budgets(tenant_id,monthly_limit_usd,per_job_limit_usd,max_concurrent) values($1,999,999,9)", [tenant], /permission denied/);
  }
  await variation();
  await actAs(db, { sub: reviewer });
  const state = await one<{ canGenerate: boolean; canApprove: boolean; jobs: unknown[]; models: unknown[]; variations: unknown[]; budget: unknown }>(
    "select public.ai_space_state($1)", [space]);
  expect(state).toMatchObject({ canGenerate: false, canApprove: true, jobs: [], models: [], budget: null });
  expect(state.variations).toHaveLength(1);
  await actAs(db, { sub: editor });
  await expectFailure(db, "select public.ai_space_state($1)", [space], /Not allowed/);
});

scenario("a design copies scene IDs, exact filenames and hotspots verbatim and never changes the live tour", async () => {
  await actAs(db, op);
  await expectFailure(db, "select public.ai_create_variation($1,'Stale',2)", [space], /Tour changed/);
  const v = await variation();
  await actAsDatabaseOwner(db);
  const row = (await db.query<{ document: unknown; base_tour_revision: number }>("select document, base_tour_revision from app_private.ai_variations where id=$1", [v.id])).rows[0];
  expect(row).toEqual({ document: tourDoc, base_tour_revision: 3 });
  expect((await db.query("select revision, document from public.space_tours where space_id=$1", [space])).rows[0]).toEqual({ revision: 3, document: tourDoc });
});

scenario("reservations use the database price list, are idempotent and reject reused keys", async () => {
  const v = await variation();
  const k = key();
  const first = await job(v.id, { key: k, model: ["openrouter", "google/gemini-3-pro-image", "4K"] });
  expect(Number(first.reserved_usd)).toBeCloseTo(0.27, 6);
  expect(first.duplicate).toBe(false);
  const again = await job(v.id, { key: k, model: ["openrouter", "google/gemini-3-pro-image", "4K"] });
  expect(again).toMatchObject({ id: first.id, duplicate: true });
  await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','different prompt',$4,$5,'{}','openrouter','google/gemini-3-pro-image','4K')",
    [v.id, scene, k, camera, mask], /reused/);
  await actAsDatabaseOwner(db);
  expect((await db.query("select count(*)::int as n from app_private.ai_jobs")).rows[0]).toEqual({ n: 1 });
  await actAs(db, op);
  for (const [provider, model, resolution] of [["openrouter", "openai/gpt-image-2", "1K"], ["openrouter", "made-up/model", "2K"], ["mock", "openview-mock-tint", "4K"]])
    await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','x',$4,$5,'{}',$6,$7,$8)", [v.id, scene, key(), camera, mask, provider, model, resolution], /Unknown or disabled model/);
});

scenario("budget caps, per-job limit, concurrency and missing budgets fail closed", async () => {
  const v = await variation();
  // max_concurrent = 2
  await job(v.id);
  await job(v.id);
  await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','x',$4,$5,'{}','mock','openview-mock-tint','1K')", [v.id, scene, key(), camera, mask], /Too many AI jobs/);
  // Tight monthly cap: two 0.1644 reservations do not fit in 0.3.
  await actAs(db, { sub: admin, aal: "aal2" });
  await one("select public.ai_set_budget($1,0.3,1,5)", [tenant]);
  await actAs(db, op);
  await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','x',$4,$5,'{}','openrouter','google/gemini-3-pro-image','1K')", [v.id, scene, key(), camera, mask], /Monthly AI budget/);
  await actAs(db, { sub: admin, aal: "aal2" });
  await one("select public.ai_set_budget($1,10,0.2,5)", [tenant]);
  await actAs(db, op);
  await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','x',$4,$5,'{}','openrouter','google/gemini-3-pro-image','4K')", [v.id, scene, key(), camera, mask], /per-job limit/);
  // Only an MFA-verified platform admin sets budgets.
  for (const actor of [op, { sub: owner, aal: "aal2" as const }, { sub: admin, aal: "aal1" as const }]) {
    await actAs(db, actor);
    await expectFailure(db, "select public.ai_set_budget($1,9999,9,9)", [tenant], /not permitted/);
  }
  await actAsDatabaseOwner(db);
  await db.query("delete from app_private.ai_budgets");
  await actAs(db, op);
  await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','x',$4,$5,'{}','mock','openview-mock-tint','1K')", [v.id, scene, key(), camera, mask], /No AI budget/);
});

scenario("inputs are bounded: views, masks, prompts, scenes and references", async () => {
  const v = await variation();
  const bad: [string, unknown[]][] = [
    ["'edit','x',$4,$5,'{}'", [{ yaw: 10, pitch: -5, fov: 200 }, mask]],
    ["'edit','x',$4,$5,'{}'", [{ yaw: 10, pitch: -5, fov: 80, extra: 1 }, mask]],
    ["'edit','x',$4,$5,'{}'", [camera, { big: "x".repeat(270000) }]],
    ["'edit',$4,$5,$6,'{}'", ["x".repeat(2001), camera, mask]],
    ["'edit','',$4,$5,'{}'", [camera, mask]],
    ["'paint','x',$4,$5,'{}'", [camera, mask]],
  ];
  for (const [args, params] of bad)
    await expectFailure(db, `select public.ai_create_job($1,$2,null,$3,${args},'mock','openview-mock-tint','1K')`, [v.id, scene, key(), ...params], /Invalid/);
  await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','x',$4,$5,'{}','mock','openview-mock-tint','1K')", [v.id, uid(99), key(), camera, mask], /not part of this design/);
  await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','x',$4,$5,$6,'mock','openview-mock-tint','1K')", [v.id, scene, key(), camera, mask, [scene]], /Invalid reference/);
  await expectFailure(db, "select public.ai_create_job($1,$2,null,'short','edit','x',$3,$4,'{}','mock','openview-mock-tint','1K')", [v.id, scene, camera, mask], /Invalid request key/);
  // Remove needs no prompt text.
  const removal = await one<{ id: string }>("select public.ai_create_job($1,$2,null,$3,'remove','',$4,$5,'{}','mock','openview-mock-tint','1K')", [v.id, scene, key(), camera, mask]);
  expect(removal.id).toBeTruthy();
});

scenario("executor functions are service-only and the claimed payload carries original paths, never other clients'", async () => {
  const v = await variation();
  const j = await job(v.id);
  for (const actor of [op, { sub: owner, aal: "aal2" as const }, "anon" as const]) {
    await actAs(db, actor);
    await expectFailure(db, "select public.ai_claim_job(null,120)", [], /permission denied|Service executor only/);
    await expectFailure(db, "select public.ai_complete_job($1,null,'{}',0,null)", [j.id], /permission denied|Service executor only/);
  }
  await asService();
  const claimed = await claim<{ runnable: boolean; source: { originalPath: string; originalFilename: string }; references: { sceneId: string }[]; job: { stage: string; mask: unknown } }>(j.id);
  expect(claimed.runnable).toBe(true);
  expect(claimed.job.stage).toBe("preparing");
  expect(claimed.job.mask).toEqual(mask);
  expect(claimed.source).toMatchObject({ originalPath: `${tenant}/${space}/${asset}/original`, originalFilename: "USquare_Edited-08.jpg" });
  expect(claimed.references.map((r) => r.sceneId)).toEqual([scene2]);
  // Already claimed: not handed out twice.
  expect(await claim(j.id)).toBeNull();
});

scenario("revocation before dispatch releases the reservation; revocation during generation stores nothing", async () => {
  const v = await variation();
  const first = await job(v.id);
  const second = await job(v.id);
  await asService();
  await claim(second.id);
  await one("select public.ai_mark_dispatched($1,$2,300)", [second.id, tok(second.id)]);
  await actAsDatabaseOwner(db);
  await db.query("update public.operator_assignments set revoked_at=now() where operator_id=$1", [operator]);
  await asService();
  const revoked = await claim<{ runnable: boolean; job: { error_code: string; cost_status: string } }>(first.id);
  expect(revoked).toMatchObject({ runnable: false, job: { error_code: "authorization_revoked", cost_status: "released" } });
  const output = await stored(second.id);
  await asService();
  const late = await one<{ stored: boolean; job: { status: string; error_code: string; cost_status: string; actual_usd: number } }>(
    "select public.ai_complete_job($1,$3,$2,0.05,'gen-9')", [second.id, output, tok(second.id)]);
  expect(late).toMatchObject({ stored: false, job: { status: "failed", error_code: "authorization_revoked", cost_status: "actual" } });
  expect(Number(late.job.actual_usd)).toBe(0.05);
  await actAsDatabaseOwner(db);
  expect((await db.query("select count(*)::int as n from app_private.ai_outputs")).rows[0]).toEqual({ n: 0 });
});

scenario("staff removal also stops dispatch at the last checkpoint", async () => {
  const v = await variation();
  const j = await job(v.id);
  await asService();
  await claim(j.id);
  await actAsDatabaseOwner(db);
  await db.query("update public.operator_assignments set expires_at=now()-interval '1 second', created_at=now()-interval '1 day' where operator_id=$1", [operator]);
  await asService();
  const result = await one<{ dispatch: boolean; job: { cost_status: string } }>("select public.ai_mark_dispatched($1,$2,300)", [j.id, tok(j.id)]);
  expect(result).toMatchObject({ dispatch: false, job: { cost_status: "released" } });
});

scenario("cancellation distinguishes queued work from dispatched, possibly billed work", async () => {
  const v = await variation();
  const queued = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  const sent = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  await actAs(db, op);
  expect(await one("select public.ai_cancel_job($1)", [queued.id])).toMatchObject({ status: "cancelled", cost_status: "released" });
  await asService();
  await claim(sent.id);
  await one("select public.ai_mark_dispatched($1,$2,300)", [sent.id, tok(sent.id)]);
  await actAs(db, op);
  expect(await one("select public.ai_cancel_job($1)", [sent.id])).toMatchObject({ status: "dispatched", cancel_requested: true, cost_status: "reserved" });
  const state = await one<{ budget: { committedUsd: number } }>("select public.ai_space_state($1)", [space]);
  expect(Number(state.budget.committedUsd)).toBeCloseTo(0.1644, 6);
  const output = await stored(sent.id);
  await asService();
  const done = await one<{ stored: boolean; job: { status: string; cost_status: string } }>("select public.ai_complete_job($1,$3,$2,null,'gen-x')", [sent.id, output, tok(sent.id)]);
  expect(done).toMatchObject({ stored: false, job: { status: "cancelled", cost_status: "unknown" } });
  // A client role cannot cancel operator work.
  await actAs(db, { sub: owner, aal: "aal2" });
  await expectFailure(db, "select public.ai_cancel_job($1)", [sent.id], /Not allowed/);
});

scenario("unknown charges stay reserved until reconciled; expired leases never re-dispatch", async () => {
  const v = await variation();
  const a = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  const b = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  await asService();
  await claim(a.id);
  await one("select public.ai_mark_dispatched($1,$2,300)", [a.id, tok(a.id)]);
  await claim(b.id);
  await actAsDatabaseOwner(db);
  await db.query("update app_private.ai_jobs set lease_expires_at=now()-interval '1 second'");
  await asService();
  expect(await claim(null)).toMatchObject({ runnable: true, job: { id: b.id, attempts: 2 } });
  await actAsDatabaseOwner(db);
  const lost = (await db.query<{ status: string; cost_status: string; error_code: string }>("select status,cost_status,error_code from app_private.ai_jobs where id=$1", [a.id])).rows[0];
  expect(lost).toEqual({ status: "failed", cost_status: "unknown", error_code: "lease_expired_after_dispatch" });
  await actAs(db, op);
  let state = await one<{ budget: { committedUsd: number } }>("select public.ai_space_state($1)", [space]);
  expect(Number(state.budget.committedUsd)).toBeCloseTo(0.1644 * 2, 6);
  await asService();
  await one("select public.ai_reconcile_cost($1,0.131)", [a.id]);
  await expectFailure(db, "select public.ai_reconcile_cost($1,0.2)", [a.id], /No unknown charge/);
  await actAs(db, op);
  state = await one("select public.ai_space_state($1)", [space]);
  expect(Number(state.budget.committedUsd)).toBeCloseTo(0.131 + 0.1644, 6);
  // Retries are bounded before dispatch.
  await actAsDatabaseOwner(db);
  await db.query("update app_private.ai_jobs set attempts=3, lease_expires_at=now()-interval '1 second' where id=$1", [b.id]);
  await asService();
  await claim(null);
  await actAsDatabaseOwner(db);
  expect((await db.query("select status,cost_status,error_code from app_private.ai_jobs where id=$1", [b.id])).rows[0])
    .toEqual({ status: "failed", cost_status: "released", error_code: "retries_exhausted" });
});

scenario("failures before dispatch release; after dispatch stay unknown unless a charge is reported", async () => {
  const v = await variation();
  const a = await job(v.id);
  const b = await job(v.id);
  await asService();
  await claim(a.id);
  expect(await one("select public.ai_fail_job($1,$2,'source_unavailable','Original missing',null)", [a.id, tok(a.id)])).toMatchObject({ cost_status: "released" });
  await claim(b.id);
  await one("select public.ai_mark_dispatched($1,$2,300)", [b.id, tok(b.id)]);
  expect(await one("select public.ai_fail_job($1,$2,'invalid_output','Bad image',null)", [b.id, tok(b.id)])).toMatchObject({ cost_status: "unknown", status: "failed" });
});

scenario("results are only stored under the job's own paths after the objects exist", async () => {
  const v = await variation();
  const j = await job(v.id);
  await asService();
  await claim(j.id);
  await one("select public.ai_mark_dispatched($1,$2,300)", [j.id, tok(j.id)]);
  const output = await stored(j.id);
  await asService();
  for (const bad of [
    { ...output, masterPath: `${tenant}/${space}/ai/${j.id}/../x/master.png` },
    { ...output, patchPath: `${foreign}/${foreignSpace}/ai/${j.id}/patch.png` },
    { ...output, viewerPath: output.viewerPath.replace(j.id, uid(77)) },
  ])
    await expectFailure(db, "select public.ai_complete_job($1,$3,$2,0,null)", [j.id, bad, tok(j.id)], /Invalid output paths/);
  // A second job whose patch upload never happened.
  await actAs(db, op);
  const missing = await job(v.id);
  await asService();
  await claim(missing.id);
  await one("select public.ai_mark_dispatched($1,$2,300)", [missing.id, tok(missing.id)]);
  await actAsDatabaseOwner(db);
  const prefix = `${tenant}/${space}/ai/${missing.id}/`;
  for (const name of ["master.png", "viewer.jpg"])
    await db.query("insert into storage.objects(bucket_id,name) values('tenant-media',$1)", [prefix + name]);
  await asService();
  await expectFailure(db, "select public.ai_complete_job($1,$3,$2,0,null)",
    [missing.id, { ...output, masterPath: prefix + "master.png", patchPath: prefix + "patch.png", viewerPath: prefix + "viewer.jpg" }, tok(missing.id)], /Stored result missing/);
});

scenario("apply, approve, accept quality and publish are separate, exact-revision, audited steps", async () => {
  const v = await variation();
  // Two alternatives generated from the same (original) base.
  const first = await job(v.id);
  const second = await job(v.id);
  const done = await runToSuccess(first.id);
  const alternative = await runToSuccess(second.id);
  expect(done.stored && alternative.stored).toBe(true);
  await actAs(db, op);
  await expectFailure(db, "select public.ai_apply_output($1,$2,7)", [v.id, done.output.id], /Design changed/);
  const applied = await one<{ revision: number; status: string }>("select public.ai_apply_output($1,$2,0)", [v.id, done.output.id]);
  expect(applied).toMatchObject({ revision: 1, status: "draft" });
  // The alternative was made from the older base: applying it would silently
  // discard the first edit, so it is refused.
  await expectFailure(db, "select public.ai_apply_output($1,$2,1)", [v.id, alternative.output.id], /older version/);
  // New work must start from the current head.
  await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','x',$4,$5,'{}','mock','openview-mock-tint','1K')", [v.id, scene, key(), camera, mask], /scene changed/);

  // Operators cannot approve; editors cannot approve; reviewers approve an exact revision.
  for (const actor of [op, { sub: editor, aal: "aal2" as const }]) {
    await actAs(db, actor);
    await expectFailure(db, "select public.ai_approve_variation($1,1)", [v.id], /Not allowed/);
  }
  await actAs(db, { sub: reviewer });
  await expectFailure(db, "select public.ai_approve_variation($1,0)", [v.id], /Design changed/);
  expect(await one("select public.ai_approve_variation($1,1)", [v.id])).toMatchObject({ status: "approved", approved_revision: 1 });

  // Clients cannot publish; mock results never publish.
  for (const actor of [{ sub: owner, aal: "aal2" as const }, { sub: reviewer, aal: "aal2" as const }, { sub: operator, aal: "aal1" as const }]) {
    await actAs(db, actor);
    await expectFailure(db, "select public.ai_publish_variation($1,1)", [v.id], /Not allowed/);
  }
  await actAs(db, op);
  await expectFailure(db, "select public.ai_publish_variation($1,1)", [v.id], /Mock results cannot be published/);
  await expectFailure(db, "select public.ai_accept_quality($1,'Looks fine')", [done.output.id], /Mock results/);
  await actAsDatabaseOwner(db);
  expect((await db.query("select count(*)::int as n from app_private.ai_releases")).rows[0]).toEqual({ n: 0 });
});

scenario("real-provider results publish only after approval of that revision and explicit quality acceptance", async () => {
  const v = await variation();
  const j = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "2K"] });
  const done = await runToSuccess(j.id, 0.1352);
  await actAs(db, op);
  await one("select public.ai_apply_output($1,$2,0)", [v.id, done.output.id]);
  await actAs(db, { sub: reviewer });
  await one("select public.ai_approve_variation($1,1)", [v.id]);
  await actAs(db, op);
  // Fixture output is below the source's angular density.
  await expectFailure(db, "select public.ai_publish_variation($1,1)", [v.id], /Accept the flagged image quality/);
  await expectFailure(db, "select public.ai_accept_quality($1,' ')", [done.output.id], /Describe/);
  await one("select public.ai_accept_quality($1,'Inspected seams, poles and bed geometry at 100%')", [done.output.id]);
  const release = await one<{ variation_revision: number; document: unknown }>("select public.ai_publish_variation($1,1)", [v.id]);
  expect(release).toMatchObject({ variation_revision: 1, document: tourDoc });
  await actAsDatabaseOwner(db);
  // The live tour is untouched; the audit trail records each step.
  expect((await db.query("select revision from public.space_tours where space_id=$1", [space])).rows[0]).toEqual({ revision: 3 });
  const actions = (await db.query<{ action: string }>("select action from public.audit_events where action like 'ai.%' or action like 'service.ai.%' order by id")).rows.map((r) => r.action);
  for (const action of ["ai.variation.created", "ai.job.created", "service.ai.job.succeeded", "ai.output.applied", "ai.variation.approved", "ai.output.quality_accepted", "ai.variation.published"])
    expect(actions).toContain(action);
  // Published designs are read-only.
  await actAs(db, op);
  await expectFailure(db, "select public.ai_create_job($1,$2,$3,$4,'edit','x',$5,$6,'{}','mock','openview-mock-tint','1K')", [v.id, scene, done.output.id, key(), camera, mask], /read-only/);
});

scenario("operator AI rollback refuses while AI records remain", async () => {
  await actAsDatabaseOwner(db);
  const rollback = (await sqlFiles("rollback")).find((f) => f.name.includes("operator_ai"))!;
  await expectExecFailure(db, rollback.sql, /Operator AI data remains/);
  expect((await db.query("select count(*)::int as n from app_private.ai_budgets")).rows[0]).toEqual({ n: 1 });
});

it("operator AI rollback removes only its own objects when empty, then re-applies", () =>
  inTransaction(db, async () => {
    await actAsDatabaseOwner(db);
    const rollback = (await sqlFiles("rollback")).find((f) => f.name.includes("operator_ai"))!;
    await db.exec(rollback.sql);
    expect((await db.query("select to_regclass('app_private.ai_jobs') is null as gone, to_regclass('public.space_tours') is not null as kept")).rows[0]).toEqual({ gone: true, kept: true });
    expect((await db.query("select count(*)::int as n from pg_proc where proname like 'ai\\_%'")).rows[0]).toEqual({ n: 0 });
    const migration = (await sqlFiles("migrations")).find((f) => f.name.includes("operator_ai"))!;
    await db.exec(migration.sql);
    expect((await db.query("select count(*)::int as n from app_private.ai_models")).rows[0]).toEqual({ n: 12 });
  }));

// ---------------------------------------------------------------------------
// Review R1-R3 regressions. Deterministic interleavings on ONE simulator
// connection: they prove the fencing rules, not real multi-connection timing.
// ---------------------------------------------------------------------------

async function expectCode(sql: string, params: unknown[], code: string) {
  await db.exec("savepoint expect_code");
  let caught: { code?: string } | null = null;
  try {
    await db.query(sql, params);
  } catch (error) {
    caught = error as { code?: string };
  }
  await db.exec("rollback to savepoint expect_code");
  expect(caught?.code, sql).toBe(code);
}
async function expireLeases() {
  await actAsDatabaseOwner(db);
  await db.query("update app_private.ai_jobs set lease_expires_at = now() - interval '1 second' where lease_expires_at is not null");
}
async function jobState(id: string) {
  await actAsDatabaseOwner(db);
  return (await db.query<Record<string, unknown>>("select status, cost_status, actual_usd, attempts, error_code, output_id from app_private.ai_jobs where id=$1", [id])).rows[0];
}
async function applyHead(variationId: string, outputId: string) {
  await actAs(db, op);
  const state = await one<{ variations: { id: string; revision: number }[] }>("select public.ai_space_state($1)", [space]);
  const current = state.variations.find((x) => x.id === variationId)!;
  return one<{ revision: number }>("select public.ai_apply_output($1,$2,$3)", [variationId, outputId, current.revision]);
}

scenario("R1: a stale claimant cannot read, extend, dispatch, fail or finalize its replacement's claim", async () => {
  const v = await variation();
  const j = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  await asService();
  await claim(j.id);
  const stale = tok(j.id)!;
  await expireLeases();
  await asService();
  await claim(j.id); // worker B takes over under a NEW token
  const current = tok(j.id)!;
  expect(current).not.toBe(stale);
  const staleCalls: [string, unknown[]][] = [
    ["select public.ai_job_status($1,$2)", [j.id, stale]],
    ["select public.ai_job_progress($1,$2,'blending',300)", [j.id, stale]],
    ["select public.ai_mark_dispatched($1,$2,300)", [j.id, stale]],
    ["select public.ai_fail_job($1,$2,'source_mismatch','stale',null)", [j.id, stale]],
    ["select public.ai_complete_job($1,$2,null,0.5,'stale')", [j.id, stale]],
    ["select public.ai_fail_job($1,null,'source_mismatch','no token',null)", [j.id]],
  ];
  for (const [sql, params] of staleCalls) {
    await asService();
    await expectCode(sql, params, "PT410");
  }
  expect(await jobState(j.id)).toMatchObject({ status: "claimed", attempts: 2, cost_status: "reserved" });
  // B dispatches; the stale worker's late preparation failure still has no effect.
  await asService();
  await one("select public.ai_mark_dispatched($1,$2,300)", [j.id, current]);
  for (const [sql, params] of staleCalls) {
    await asService();
    await expectCode(sql, params, "PT410");
  }
  expect(await jobState(j.id)).toMatchObject({ status: "dispatched", cost_status: "reserved" });
  // B's paid result is stored with its exact cost.
  const output = await stored(j.id);
  await asService();
  const done = await one<{ stored: boolean; job: { status: string; cost_status: string; actual_usd: number } }>(
    "select public.ai_complete_job($1,$2,$3,0.1344,'gen-b')", [j.id, current, output]);
  expect(done).toMatchObject({ stored: true, job: { status: "succeeded", cost_status: "actual" } });
  expect(Number(done.job.actual_usd)).toBe(0.1344);
  // The claim token never reaches the browser.
  await actAs(db, op);
  const state = await one<{ jobs: Record<string, unknown>[] }>("select public.ai_space_state($1)", [space]);
  expect(JSON.stringify(state)).not.toContain(current);
  expect(state.jobs.every((x) => !("claim_token" in x))).toBe(true);
});

scenario("R1: after an ambiguous dispatch only the original claimant reports late; the cost stays unknown until then", async () => {
  const v = await variation();
  const a = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  const b = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  await asService();
  await claim(a.id);
  await one("select public.ai_mark_dispatched($1,$2,300)", [a.id, tok(a.id)]);
  await claim(b.id);
  await one("select public.ai_mark_dispatched($1,$2,300)", [b.id, tok(b.id)]);
  await expireLeases();
  await asService();
  expect(await claim(null)).toBeNull(); // dispatched work is never re-claimed
  expect(await jobState(a.id)).toMatchObject({ status: "failed", cost_status: "unknown", error_code: "lease_expired_after_dispatch" });
  await actAs(db, op);
  let state = await one<{ budget: { committedUsd: number } }>("select public.ai_space_state($1)", [space]);
  expect(Number(state.budget.committedUsd)).toBeCloseTo(0.1644 * 2, 6);
  // An unrelated token is refused.
  await asService();
  await expectCode("select public.ai_complete_job($1,$2,null,0.1,'x')", [a.id, "e0000000-0000-4000-8000-000000000000"], "PT410");
  // A's paid result arrives late and is stored; B reports only its charge.
  const output = await stored(a.id);
  await asService();
  const late = await one<{ stored: boolean; job: { status: string; cost_status: string } }>(
    "select public.ai_complete_job($1,$2,$3,0.131,'gen-late')", [a.id, tok(a.id), output]);
  expect(late).toMatchObject({ stored: true, job: { status: "succeeded", cost_status: "actual" } });
  expect(await one("select public.ai_fail_job($1,$2,'provider_failed','late failure',0.02)", [b.id, tok(b.id)])).toMatchObject({ status: "failed", cost_status: "actual" });
  await actAs(db, op);
  state = await one("select public.ai_space_state($1)", [space]);
  expect(Number(state.budget.committedUsd)).toBeCloseTo(0.131 + 0.02, 6);
});

async function stackEdits(v: { id: string }, count: number) {
  const heads: string[] = [];
  for (let i = 0; i < count; i++) {
    await actAs(db, op);
    const j = await job(v.id, { base: heads.at(-1) ?? null });
    const done = await runToSuccess(j.id, 0, { patchX: 10 * i });
    await applyHead(v.id, done.output.id);
    heads.push(done.output.id);
  }
  return heads;
}

function slowScenario(name: string, run: () => Promise<void>) {
  it(name, () => inTransaction(db, async () => { await seed(); await run(); }), 300000);
}

slowScenario("R2: the next edit receives every one of 27 earlier applied edits, oldest first", async () => {
  const v = await variation();
  const heads = await stackEdits(v, 27);
  await actAs(db, op);
  const next = await job(v.id, { base: heads.at(-1)! });
  await asService();
  const claimed = await claim<{ runnable: boolean; baseDepth: number; basePatches: { id: string; patchX: number }[] }>(next.id);
  expect(claimed.runnable).toBe(true);
  expect(claimed.baseDepth).toBe(27);
  expect(claimed.basePatches.map((p) => p.id)).toEqual(heads);
  expect(claimed.basePatches.map((p) => p.patchX)).toEqual(heads.map((_, i) => 10 * i));
});

scenario("R2: an inconsistent or cyclic history fails closed instead of truncating", async () => {
  const v = await variation();
  const heads = await stackEdits(v, 3);
  const corruptions: [string, unknown[]][] = [
    ["update app_private.ai_outputs set chain_depth = 7 where id = $1", [heads[1]]], // depth disagrees
    ["update app_private.ai_outputs set base_output_id = $2, chain_depth = 4 where id = $1", [heads[0], heads[2]]], // cycle
  ];
  for (const [corrupt, params] of corruptions) {
    await actAsDatabaseOwner(db);
    await db.exec("savepoint corrupt");
    // Bypass the row checks only to simulate damaged data.
    await db.exec("alter table app_private.ai_outputs drop constraint if exists ai_outputs_check");
    await db.exec("alter table app_private.ai_outputs drop constraint if exists ai_outputs_chain_depth_check");
    await db.query(corrupt, params);
    await actAs(db, op);
    await expectCode("select public.ai_create_job($1,$2,$3,$4,'edit','x',$5,$6,'{}','mock','openview-mock-tint','1K')",
      [v.id, scene, heads[2], key(), camera, mask], "55000");
    // A job queued before the damage is refused at claim, with nothing charged.
    await actAsDatabaseOwner(db);
    const queued = (await db.query<{ id: string }>(
      "insert into app_private.ai_jobs(tenant_id,space_id,variation_id,scene_id,source_asset_id,base_output_id,created_by,idempotency_key,kind,prompt,camera,mask,provider,model,resolution,output_px,estimated_usd,reserved_usd) values($1,$2,$3,$4,$5,$6,$7,$8,'edit','x',$9,$10,'mock','openview-mock-tint','1K',1024,0,0) returning id",
      [tenant, space, v.id, scene, asset, heads[2], operator, key(), camera, mask])).rows[0];
    await asService();
    expect(await claim(queued.id)).toMatchObject({ runnable: false, job: { error_code: "base_unreconstructable", cost_status: "released" } });
    await actAsDatabaseOwner(db);
    await db.exec("rollback to savepoint corrupt");
  }
});

slowScenario("R2: work past the supported depth is refused before it is accepted", async () => {
  const v = await variation();
  const heads = await stackEdits(v, 100);
  await actAs(db, op);
  await expectCode("select public.ai_create_job($1,$2,$3,$4,'edit','x',$5,$6,'{}','mock','openview-mock-tint','1K')",
    [v.id, scene, heads.at(-1), key(), camera, mask], "54000");
  await actAsDatabaseOwner(db);
  expect((await db.query("select count(*)::int as n from app_private.ai_jobs where status='queued'")).rows[0]).toEqual({ n: 0 });
});

scenario("R3: a real generation cannot build on a mock result", async () => {
  const v = await variation();
  const [mockHead] = await stackEdits(v, 1);
  await actAs(db, op);
  await expectFailure(db, "select public.ai_create_job($1,$2,$3,$4,'edit','x',$5,$6,'{}','openrouter','google/gemini-3-pro-image','1K')",
    [v.id, scene, mockHead, key(), camera, mask], /cannot build on a mock/);
});

scenario("R3: mock pixels anywhere in the applied ancestry block publication", async () => {
  const v = await variation();
  const [mockHead] = await stackEdits(v, 1);
  // Simulate pre-existing mixed history (the creation guard now blocks it):
  // a non-mock, high-quality child recorded over a mock base.
  await actAs(db, op);
  const child = await job(v.id, { base: mockHead });
  const done = await runToSuccess(child.id, 0.13, { patchPxPerDegree: 40 });
  await actAsDatabaseOwner(db);
  await db.query("update app_private.ai_outputs set is_mock = false where id = $1", [done.output.id]);
  const applied = await applyHead(v.id, done.output.id);
  await actAs(db, { sub: reviewer });
  await one("select public.ai_approve_variation($1,$2)", [v.id, applied.revision]);
  await actAs(db, op);
  await expectFailure(db, "select public.ai_publish_variation($1,$2)", [v.id, applied.revision], /mock edits underneath/);
  await actAsDatabaseOwner(db);
  expect((await db.query("select count(*)::int as n from app_private.ai_releases")).rows[0]).toEqual({ n: 0 });
});

scenario("R3: a low-quality ancestor still needs acceptance under a high-quality child; approval binds the exact revision", async () => {
  const v = await variation();
  await actAs(db, op);
  const low = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  const lowDone = await runToSuccess(low.id, 0.134); // fixture: 12.8 px/deg < 22.2 source -> flagged
  await applyHead(v.id, lowDone.output.id);
  await actAs(db, op);
  const high = await job(v.id, { base: lowDone.output.id, model: ["openrouter", "google/gemini-3-pro-image", "4K"] });
  const highDone = await runToSuccess(high.id, 0.24, { patchPxPerDegree: 45 });
  const applied = await applyHead(v.id, highDone.output.id);
  await actAsDatabaseOwner(db);
  expect((await db.query("select below_source_density, below_target from app_private.ai_outputs where id=$1", [highDone.output.id])).rows[0])
    .toEqual({ below_source_density: false, below_target: false });
  // Approval of an older revision does not count.
  await actAs(db, { sub: reviewer });
  await expectFailure(db, "select public.ai_approve_variation($1,$2)", [v.id, applied.revision - 1], /Design changed/);
  await one("select public.ai_approve_variation($1,$2)", [v.id, applied.revision]);
  await actAs(db, op);
  await expectFailure(db, "select public.ai_publish_variation($1,$2)", [v.id, applied.revision], /every contributing edit/);
  await one("select public.ai_accept_quality($1,'Inspected the earlier 1K edit at 100%: seams and geometry acceptable')", [lowDone.output.id]);
  const release = await one<{ variation_revision: number; scene_outputs: Record<string, string> }>("select public.ai_publish_variation($1,$2)", [v.id, applied.revision]);
  expect(release).toMatchObject({ variation_revision: applied.revision, scene_outputs: { [scene]: highDone.output.id } });
  // Originals and the live tour are untouched by publication.
  await actAsDatabaseOwner(db);
  expect((await db.query("select revision, document from public.space_tours where space_id=$1", [space])).rows[0]).toEqual({ revision: 3, document: tourDoc });
  expect((await db.query("select count(*)::int as n from public.space_assets where id = $1 and status='ready' and sha256 = $2", [asset, "a".repeat(64)])).rows[0]).toEqual({ n: 1 });
});

// R4: reconciliation is authoritative once an actual charge is known. These
// interleavings use synthetic output records and never contact a provider.
async function expiredPaidJob() {
  const v = await variation();
  const j = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "4K"] });
  expect(Number(j.reserved_usd)).toBe(0.27);
  await asService();
  await claim(j.id);
  await one("select public.ai_mark_dispatched($1,$2,300)", [j.id, tok(j.id)]);
  await expireLeases();
  await asService();
  expect(await claim(null)).toBeNull();
  expect(await jobState(j.id)).toMatchObject({ status: "failed", cost_status: "unknown", actual_usd: null });
  return j;
}
async function committedUsd() {
  await actAs(db, op);
  const state = await one<{ budget: { committedUsd: number } }>("select public.ai_space_state($1)", [space]);
  return Number(state.budget.committedUsd);
}
async function costAudit(jobId: string) {
  await actAsDatabaseOwner(db);
  return (await db.query<{ action: string; metadata: Record<string, unknown> }>(
    "select action, details as metadata from public.audit_events where target_id=$1 and action like 'service.ai.%' order by id", [jobId],
  )).rows;
}
for (const reconciled of [0.77, 0]) {
  for (const reported of [null, 0, 0.25, 1.1]) {
    for (const transition of ["completion", "failure"] as const) {
      scenario(`R4: late ${transition} preserves reconciled ${reconciled} when worker reports ${reported ?? "unknown"}`, async () => {
        const j = await expiredPaidJob();
        await asService();
        await one("select public.ai_reconcile_cost($1,$2)", [j.id, reconciled]);
        expect(await committedUsd()).toBeCloseTo(reconciled, 6);
        const output = transition === "completion" ? await stored(j.id) : null;
        await asService();
        const result = transition === "completion"
          ? await one<{ stored: boolean; output: { id: string }; job: Record<string, unknown> }>(
            "select public.ai_complete_job($1,$2,$3,$4,'gen-r4')", [j.id, tok(j.id), output, reported])
          : { job: await one<Record<string, unknown>>(
            "select public.ai_fail_job($1,$2,'provider_failed','late report',$3)", [j.id, tok(j.id), reported]) };
        expect(result.job).toMatchObject({ cost_status: "actual" });
        expect(Number(result.job.actual_usd)).toBe(reconciled);
        expect(await committedUsd()).toBeCloseTo(reconciled, 6);
        expect(Number((await jobState(j.id)).actual_usd)).toBe(reconciled);
        await actAsDatabaseOwner(db);
        const outputs = (await db.query<{ n: number }>("select count(*)::int as n from app_private.ai_outputs where job_id=$1", [j.id])).rows[0].n;
        expect(outputs).toBe(transition === "completion" ? 1 : 0);
        if (transition === "completion") {
          expect(result).toMatchObject({ stored: true, job: { status: "succeeded", output_id: expect.any(String) } });
        } else {
          expect(result.job).toMatchObject({ status: "failed", error_code: "lease_expired_after_dispatch" });
        }
        const audit = await costAudit(j.id);
        const reconciliation = audit.find(a => a.action === "service.ai.cost.reconciled")!;
        expect(Number(reconciliation.metadata.actual_usd)).toBe(reconciled);
        const report = audit.filter(a => a.action === "service.ai.cost.reported").at(-1)!;
        expect(report.metadata).toMatchObject({ source: transition === "completion" ? "completion" : "late_failure", cost_status: "actual", precedence: "existing_actual", cost_conflict: reported !== null && reported !== reconciled });
        expect(Number(report.metadata.actual_usd)).toBe(reconciled);
        expect(report.metadata.reported_actual_usd === null ? null : Number(report.metadata.reported_actual_usd)).toBe(reported);
        if (transition === "completion") {
          const succeeded = audit.find(a => a.action === "service.ai.job.succeeded")!;
          expect(succeeded.metadata.cost_status).toBe("actual");
          expect(Number(succeeded.metadata.actual_usd)).toBe(reconciled);
        }
      });
    }
  }
}
for (const transition of ["completion", "failure"] as const) {
  scenario(`R4: late ${transition} without any known charge retains the conservative reservation`, async () => {
    const j = await expiredPaidJob();
    const output = transition === "completion" ? await stored(j.id) : null;
    await asService();
    if (transition === "completion") await one("select public.ai_complete_job($1,$2,$3,null,'gen-unknown')", [j.id, tok(j.id), output]);
    else await one("select public.ai_fail_job($1,$2,'provider_failed','unknown',null)", [j.id, tok(j.id)]);
    expect(await jobState(j.id)).toMatchObject({ cost_status: "unknown", actual_usd: null });
    expect(await committedUsd()).toBeCloseTo(0.27, 6);
    const report = (await costAudit(j.id)).filter(a => a.action === "service.ai.cost.reported").at(-1)!;
    expect(report.metadata).toMatchObject({ actual_usd: null, reported_actual_usd: null, cost_status: "unknown", precedence: "unknown", cost_conflict: false });
  });
}

scenario("Seedream Flash reserves both supported tiers and rejects unsupported 4K", async () => {
  const v = await variation();
  for (const resolution of ["1K", "2K"]) {
    const created = await job(v.id, { model: ["openrouter", "bytedance-seed/seedream-5-0-flash", resolution] });
    expect(Number(created.reserved_usd)).toBeCloseTo(0.048, 6);
  }
  expect(await committedUsd()).toBeCloseTo(0.096, 6);
  await expectFailure(db, "select public.ai_create_job($1,$2,null,$3,'edit','x',$4,$5,'{}','openrouter','bytedance-seed/seedream-5-0-flash','4K')",
    [v.id, scene, key(), camera, mask], /Unknown or disabled model/);
});

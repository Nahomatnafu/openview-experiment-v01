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
async function stored(jobId: string, ext = "png") {
  await actAsDatabaseOwner(db);
  const prefix = `${tenant}/${space}/ai/${jobId}/`;
  for (const name of [`master.${ext}`, "patch.png", "viewer.jpg"])
    await db.query("insert into storage.objects(bucket_id,name) values('tenant-media',$1)", [prefix + name]);
  return {
    masterPath: prefix + `master.${ext}`, masterSha256: "b".repeat(64), masterContentType: "image/png", masterWidth: 1024,
    masterHeight: 1024, patchPath: prefix + "patch.png", patchX: 100, patchY: 200, patchWidth: 400, patchHeight: 300,
    viewerPath: prefix + "viewer.jpg", equirectWidth: 8000, equirectHeight: 4000, sourcePxPerDegree: 22.2, patchPxPerDegree: 12.8,
  };
}
async function runToSuccess(jobId: string, cost: number | null = 0) {
  await asService();
  await one("select public.ai_claim_job($1,120)", [jobId]);
  await one("select public.ai_mark_dispatched($1,300)", [jobId]);
  const output = await stored(jobId);
  await asService();
  return one<{ stored: boolean; output: { id: string }; job: { status: string; cost_status: string } }>(
    "select public.ai_complete_job($1,$2,$3,'gen-123')", [jobId, output, cost]);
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
    await expectFailure(db, "select public.ai_complete_job($1,'{}',0,null)", [j.id], /permission denied|Service executor only/);
  }
  await asService();
  const claim = await one<{ runnable: boolean; source: { originalPath: string; originalFilename: string }; references: { sceneId: string }[]; job: { stage: string; mask: unknown } }>(
    "select public.ai_claim_job($1,120)", [j.id]);
  expect(claim.runnable).toBe(true);
  expect(claim.job.stage).toBe("preparing");
  expect(claim.job.mask).toEqual(mask);
  expect(claim.source).toMatchObject({ originalPath: `${tenant}/${space}/${asset}/original`, originalFilename: "USquare_Edited-08.jpg" });
  expect(claim.references.map((r) => r.sceneId)).toEqual([scene2]);
  // Already claimed: not handed out twice.
  expect(await one("select public.ai_claim_job($1,120)", [j.id])).toBeNull();
});

scenario("revocation before dispatch releases the reservation; revocation during generation stores nothing", async () => {
  const v = await variation();
  const first = await job(v.id);
  const second = await job(v.id);
  await asService();
  await one("select public.ai_claim_job($1,120)", [second.id]);
  await one("select public.ai_mark_dispatched($1,300)", [second.id]);
  await actAsDatabaseOwner(db);
  await db.query("update public.operator_assignments set revoked_at=now() where operator_id=$1", [operator]);
  await asService();
  const revoked = await one<{ runnable: boolean; job: { error_code: string; cost_status: string } }>("select public.ai_claim_job($1,120)", [first.id]);
  expect(revoked).toMatchObject({ runnable: false, job: { error_code: "authorization_revoked", cost_status: "released" } });
  const output = await stored(second.id);
  await asService();
  const late = await one<{ stored: boolean; job: { status: string; error_code: string; cost_status: string; actual_usd: number } }>(
    "select public.ai_complete_job($1,$2,0.05,'gen-9')", [second.id, output]);
  expect(late).toMatchObject({ stored: false, job: { status: "failed", error_code: "authorization_revoked", cost_status: "actual" } });
  expect(Number(late.job.actual_usd)).toBe(0.05);
  await actAsDatabaseOwner(db);
  expect((await db.query("select count(*)::int as n from app_private.ai_outputs")).rows[0]).toEqual({ n: 0 });
});

scenario("staff removal also stops dispatch at the last checkpoint", async () => {
  const v = await variation();
  const j = await job(v.id);
  await asService();
  await one("select public.ai_claim_job($1,120)", [j.id]);
  await actAsDatabaseOwner(db);
  await db.query("update public.operator_assignments set expires_at=now()-interval '1 second', created_at=now()-interval '1 day' where operator_id=$1", [operator]);
  await asService();
  const result = await one<{ dispatch: boolean; job: { cost_status: string } }>("select public.ai_mark_dispatched($1,300)", [j.id]);
  expect(result).toMatchObject({ dispatch: false, job: { cost_status: "released" } });
});

scenario("cancellation distinguishes queued work from dispatched, possibly billed work", async () => {
  const v = await variation();
  const queued = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  const sent = await job(v.id, { model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  await actAs(db, op);
  expect(await one("select public.ai_cancel_job($1)", [queued.id])).toMatchObject({ status: "cancelled", cost_status: "released" });
  await asService();
  await one("select public.ai_claim_job($1,120)", [sent.id]);
  await one("select public.ai_mark_dispatched($1,300)", [sent.id]);
  await actAs(db, op);
  expect(await one("select public.ai_cancel_job($1)", [sent.id])).toMatchObject({ status: "dispatched", cancel_requested: true, cost_status: "reserved" });
  const state = await one<{ budget: { committedUsd: number } }>("select public.ai_space_state($1)", [space]);
  expect(Number(state.budget.committedUsd)).toBeCloseTo(0.1644, 6);
  const output = await stored(sent.id);
  await asService();
  const done = await one<{ stored: boolean; job: { status: string; cost_status: string } }>("select public.ai_complete_job($1,$2,null,'gen-x')", [sent.id, output]);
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
  await one("select public.ai_claim_job($1,120)", [a.id]);
  await one("select public.ai_mark_dispatched($1,300)", [a.id]);
  await one("select public.ai_claim_job($1,120)", [b.id]);
  await actAsDatabaseOwner(db);
  await db.query("update app_private.ai_jobs set lease_expires_at=now()-interval '1 second'");
  await asService();
  expect(await one("select public.ai_claim_job(null,120)")).toMatchObject({ runnable: true, job: { id: b.id, attempts: 2 } });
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
  await one("select public.ai_claim_job(null,120)");
  await actAsDatabaseOwner(db);
  expect((await db.query("select status,cost_status,error_code from app_private.ai_jobs where id=$1", [b.id])).rows[0])
    .toEqual({ status: "failed", cost_status: "released", error_code: "retries_exhausted" });
});

scenario("failures before dispatch release; after dispatch stay unknown unless a charge is reported", async () => {
  const v = await variation();
  const a = await job(v.id);
  const b = await job(v.id);
  await asService();
  await one("select public.ai_claim_job($1,120)", [a.id]);
  expect(await one("select public.ai_fail_job($1,'source_unavailable','Original missing',null)", [a.id])).toMatchObject({ cost_status: "released" });
  await one("select public.ai_claim_job($1,120)", [b.id]);
  await one("select public.ai_mark_dispatched($1,300)", [b.id]);
  expect(await one("select public.ai_fail_job($1,'invalid_output','Bad image',null)", [b.id])).toMatchObject({ cost_status: "unknown", status: "failed" });
});

scenario("results are only stored under the job's own paths after the objects exist", async () => {
  const v = await variation();
  const j = await job(v.id);
  await asService();
  await one("select public.ai_claim_job($1,120)", [j.id]);
  await one("select public.ai_mark_dispatched($1,300)", [j.id]);
  const output = await stored(j.id);
  await asService();
  for (const bad of [
    { ...output, masterPath: `${tenant}/${space}/ai/${j.id}/../x/master.png` },
    { ...output, patchPath: `${foreign}/${foreignSpace}/ai/${j.id}/patch.png` },
    { ...output, viewerPath: output.viewerPath.replace(j.id, uid(77)) },
  ])
    await expectFailure(db, "select public.ai_complete_job($1,$2,0,null)", [j.id, bad], /Invalid output paths/);
  // A second job whose patch upload never happened.
  await actAs(db, op);
  const missing = await job(v.id);
  await asService();
  await one("select public.ai_claim_job($1,120)", [missing.id]);
  await one("select public.ai_mark_dispatched($1,300)", [missing.id]);
  await actAsDatabaseOwner(db);
  const prefix = `${tenant}/${space}/ai/${missing.id}/`;
  for (const name of ["master.png", "viewer.jpg"])
    await db.query("insert into storage.objects(bucket_id,name) values('tenant-media',$1)", [prefix + name]);
  await asService();
  await expectFailure(db, "select public.ai_complete_job($1,$2,0,null)",
    [missing.id, { ...output, masterPath: prefix + "master.png", patchPath: prefix + "patch.png", viewerPath: prefix + "viewer.jpg" }], /Stored result missing/);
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
    expect((await db.query("select count(*)::int as n from app_private.ai_models")).rows[0]).toEqual({ n: 10 });
  }));

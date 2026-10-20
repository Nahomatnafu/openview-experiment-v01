import { createHash } from "node:crypto";
import sharp from "sharp";
import { afterAll, beforeAll, expect, it } from "vitest";
import { applyPatch } from "../../src/lib/operator-ai/composite";
import { perspective } from "../../src/lib/operator-ai/geometry";
import { runExecutorOnce, type ExecutorService } from "../../src/lib/operator-ai/executor.server";
import { mockProvider, ProviderError, type ImageProvider } from "../../src/lib/operator-ai/providers.server";
import { ServiceError } from "../../src/lib/operator-ai/service.server";
import { actAs, actAsDatabaseOwner, inTransaction, openTestDatabase, type TestDatabase } from "./database";

// The real executor against the real migration SQL (PGlite simulator) with an
// in-memory object store and a synthetic panorama. No provider network calls;
// no property photographs. Not evidence of real Supabase/Storage behavior.

let db: TestDatabase;
let panorama: Buffer;
let panoramaRaw: Buffer;
const W = 1024, H = 512;

beforeAll(async () => {
  db = await openTestDatabase();
  const raw = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      raw[i] = (x * 255) / W;
      raw[i + 1] = (y * 255) / H;
      raw[i + 2] = (x + y) % 256;
    }
  panorama = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
  panoramaRaw = await sharp(panorama).raw().toBuffer();
}, 60000);
afterAll(async () => {
  await db?.close();
});

const uid = (n: number) => "d0000000-0000-4000-8000-" + String(n).padStart(12, "0");
const operator = uid(1), admin = uid(2), tenant = uid(10), space = uid(20), asset = uid(30), scene = uid(40), scene2 = uid(41), asset2 = uid(31);
const op = { sub: operator, aal: "aal2" as const };
const originalPath = `${tenant}/${space}/${asset}/original`;
const camera = { yaw: 30, pitch: -10, fov: 80 };
const mask = { strokes: [{ mode: "add", radius: 0.12, points: [[0.45, 0.5], [0.55, 0.5]] }], feather: 12 };

let objects: Map<string, Buffer>;
// Each simulated request runs alone, like a PostgREST transaction, so two
// interleaved workers on the single simulator connection cannot mix statements.
let requestChain: Promise<unknown> = Promise.resolve();
function exclusive<T>(run: () => Promise<T>): Promise<T> {
  const next = requestChain.then(run, run);
  requestChain = next.catch(() => undefined);
  return next;
}
const service: ExecutorService = {
  rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
    return exclusive(() => rawRpc<T>(name, args));
  },
  async download(path: string) {
    const bytes = objects.get(path);
    if (!bytes) throw new ServiceError("source_unavailable", "missing");
    return bytes;
  },
  upload(path: string, bytes: Buffer) {
    return exclusive(async () => {
      if (objects.has(path)) throw new ServiceError("storage_conflict", "exists");
      objects.set(path, bytes);
      await actAsDatabaseOwner(db);
      await db.query("insert into storage.objects(bucket_id,name) values('tenant-media',$1)", [path]);
    });
  },
};
async function rawRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  {
    const keys = Object.keys(args);
    const sql = `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")}) as result`;
    await actAs(db, "service_role");
    await db.exec("savepoint rpc");
    try {
      const rows = (await db.query<{ result: T }>(sql, keys.map((k) => args[k]))).rows;
      await db.exec("release savepoint rpc");
      return rows[0].result;
    } catch (error) {
      await db.exec("rollback to savepoint rpc");
      throw new ServiceError(String((error as { code?: string }).code ?? "rpc_failed"), (error as Error).message);
    } finally {
      await actAsDatabaseOwner(db);
    }
  }
}
/** Direct SQL from a test step, serialized with the workers. */
const sql = <T = Record<string, unknown>>(text: string, params: unknown[] = []) =>
  exclusive(async () => { await actAsDatabaseOwner(db); return (await db.query<T>(text, params)).rows; });

async function seed() {
  objects = new Map([[originalPath, panorama], [`${tenant}/${space}/${asset2}/viewer.jpg`, await sharp(panorama).jpeg().toBuffer()]]);
  await actAsDatabaseOwner(db);
  for (const id of [operator, admin]) await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())", [id, id + "@example.test"]);
  await db.query("insert into public.tenants(id,name) values($1,'Exec')", [tenant]);
  await db.query("insert into public.spaces(id,tenant_id,name) values($1,$2,'Room')", [space, tenant]);
  await db.query("insert into public.platform_staff(user_id,role) values($1,'operator'),($2,'admin')", [operator, admin]);
  await db.query("insert into public.operator_assignments(tenant_id,operator_id,reason,expires_at) values($1,$2,'exec',now()+interval '1 day')", [tenant, operator]);
  const sha = createHash("sha256").update(panorama).digest("hex");
  for (const [id, name, path] of [[asset, "Pano-01.png", originalPath], [asset2, "Pano-02.png", `${tenant}/${space}/${asset2}/original`]])
    await db.query(
      "insert into public.space_assets(id,tenant_id,space_id,original_filename,content_type,declared_bytes,original_path,status,width,height,sha256,viewer_path,thumbnail_path) values($1::uuid,$2::uuid,$3::uuid,$4,'image/png',$5,$6,'ready',$7,$8,$9,$2::text||'/'||$3::text||'/'||$1::text||'/viewer.jpg','t/'||$1::text)",
      [id, tenant, space, name, panorama.length, path, W, H, sha],
    );
  await db.query("insert into public.space_tours(space_id,tenant_id,revision,document) values($1,$2,1,$3)", [space, tenant, {
    scenes: [
      { id: scene, name: "One", originalFilename: "Pano-01.png", order: 0, assetId: asset },
      { id: scene2, name: "Two", originalFilename: "Pano-02.png", order: 1, assetId: asset2 },
    ],
    connections: [],
  }]);
  await actAs(db, { sub: admin, aal: "aal2" });
  await db.query("select public.ai_set_budget($1,10,1,3)", [tenant]);
  await actAsDatabaseOwner(db);
}

function scenario(name: string, run: () => Promise<void>, timeout = 120000) {
  it(name, () => inTransaction(db, async () => { await seed(); await run(); }), timeout);
}

let n = 0;
async function queue(options: { base?: string | null; variation?: string; model?: [string, string, string]; camera?: typeof camera; mask?: typeof mask } = {}) {
  await actAs(db, op);
  const variation = options.variation ?? (await db.query<{ v: { id: string } }>("select public.ai_create_variation($1,'Design',1) as v", [space])).rows[0].v.id;
  const [provider, model, resolution] = options.model ?? ["mock", "openview-mock-tint", "1K"];
  const job = (await db.query<{ j: { id: string } }>(
    "select public.ai_create_job($1,$2,$3,$4,'edit','Make the wall blue',$5,$6,$7,$8,$9,$10) as j",
    [variation, scene, options.base ?? null, "exec-key-" + String(++n).padStart(10, "0"), options.camera ?? camera, options.mask ?? mask, [scene2], provider, model, resolution],
  )).rows[0].j;
  await actAsDatabaseOwner(db);
  return { variation, jobId: job.id };
}
async function jobRow(id: string) {
  await actAsDatabaseOwner(db);
  return (await db.query<Record<string, unknown>>("select status, stage, cost_status, actual_usd, error_code, output_id from app_private.ai_jobs where id=$1", [id])).rows[0];
}
const providerOf = (provider: ImageProvider) => () => provider;

scenario("mock job: stages run in order, originals stay byte-identical and only masked pixels change", async () => {
  const { jobId } = await queue();
  const seen: unknown[] = [];
  const recording: ImageProvider = { id: "mock", generate: async (request) => {
    seen.push(request.images.map((i) => i.role), request.prompt.includes("red area"), (await jobRow(jobId)).stage);
    return mockProvider.generate(request);
  } };
  const outcome = await runExecutorOnce({ service, provider: providerOf(recording) });
  expect(outcome).toMatchObject({ status: "succeeded", jobId });
  expect(seen).toEqual([["target", "guide", "reference"], true, "generating"]);
  expect(objects.get(originalPath)!.equals(panorama)).toBe(true);
  const prefix = `${tenant}/${space}/ai/${jobId}/`;
  for (const name of ["master.png", "patch.png", "viewer.jpg"]) expect(objects.has(prefix + name)).toBe(true);
  expect(await jobRow(jobId)).toMatchObject({ status: "succeeded", stage: "stored", cost_status: "actual" });
  await actAsDatabaseOwner(db);
  const output = (await db.query<{ is_mock: boolean; patch_x: number; patch_y: number; patch_width: number; patch_height: number; equirect_width: number; below_target: boolean }>(
    "select is_mock, patch_x, patch_y, patch_width, patch_height, equirect_width, below_target from app_private.ai_outputs where job_id=$1", [jobId])).rows[0];
  expect(output).toMatchObject({ is_mock: true, equirect_width: W, below_target: true });
  // Rebuild: original + patch. Pixels with zero alpha are byte-identical.
  const tile = await sharp(objects.get(prefix + "patch.png")!).raw().toBuffer({ resolveWithObject: true });
  expect(tile.info).toMatchObject({ width: output.patch_width, height: output.patch_height, channels: 4 });
  const rebuilt = Buffer.from(panoramaRaw);
  const changed = applyPatch(rebuilt, W, H, { x: output.patch_x, y: output.patch_y, width: output.patch_width, height: output.patch_height, rgba: tile.data });
  expect(changed).toBeGreaterThan(0);
  const touched = new Set<number>();
  for (let row = 0; row < tile.info.height; row++)
    for (let col = 0; col < tile.info.width; col++)
      if (tile.data[(row * tile.info.width + col) * 4 + 3]) touched.add((output.patch_y + row) * W + ((output.patch_x + col) % W));
  let untouchedDiffs = 0;
  for (let p = 0; p < W * H; p++)
    if (!touched.has(p) && (rebuilt[p * 3] !== panoramaRaw[p * 3] || rebuilt[p * 3 + 1] !== panoramaRaw[p * 3 + 1] || rebuilt[p * 3 + 2] !== panoramaRaw[p * 3 + 2])) untouchedDiffs++;
  expect(untouchedDiffs).toBe(0);
  expect(touched.size).toBeLessThan(W * H * 0.1);
  const viewer = await sharp(objects.get(prefix + "viewer.jpg")!).metadata();
  expect([viewer.width, viewer.height]).toEqual([W, H]); // never enlarged
  // Nothing left to do.
  expect(await runExecutorOnce({ service, provider: providerOf(mockProvider) })).toEqual({ status: "idle" });
});

scenario("an edit of an applied result rebuilds the scene from original + earlier patches", async () => {
  const first = await queue();
  const done = await runExecutorOnce({ service, provider: providerOf(mockProvider) });
  if (done.status !== "succeeded") throw new Error(JSON.stringify(done));
  await actAs(db, op);
  await db.query("select public.ai_apply_output($1,$2,0)", [first.variation, done.outputId]);
  const second = await queue({ variation: first.variation, base: done.outputId });
  let targetMean = 0;
  const inspecting: ImageProvider = { id: "mock", generate: async (request) => {
    const stats = await sharp(request.images[0].png).stats();
    targetMean = stats.channels[2].mean; // mock tint lowered blue inside the first edit
    return mockProvider.generate(request);
  } };
  expect(await runExecutorOnce({ service, provider: providerOf(inspecting) })).toMatchObject({ status: "succeeded", jobId: second.jobId });
  // The same crop from the bare original: the second job must have seen the
  // first edit (tint lowers blue), not the original.
  const bare = perspective(panoramaRaw, W, H, 3, camera, 1024);
  const bareStats = await sharp(Buffer.from(bare), { raw: { width: 1024, height: 1024, channels: 3 } }).stats();
  expect(targetMean).toBeLessThan(bareStats.channels[2].mean - 2);
  await actAsDatabaseOwner(db);
  expect((await db.query("select base_output_id from app_private.ai_outputs where job_id=$1", [second.jobId])).rows[0]).toEqual({ base_output_id: done.outputId });
});

scenario("a provider rejection is recorded as not billed; an unreachable provider stays unknown and reserved", async () => {
  const rejected = await queue({ model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  const failing: ImageProvider = { id: "openrouter", generate: async () => { throw new ProviderError("provider_rejected", "The AI provider returned 400.", true, 0); } };
  expect(await runExecutorOnce({ service, provider: providerOf(failing) })).toMatchObject({ status: "failed", code: "provider_rejected", costStatus: "actual" });
  expect(await jobRow(rejected.jobId)).toMatchObject({ status: "failed", cost_status: "actual" });
  expect(Number((await jobRow(rejected.jobId)).actual_usd)).toBe(0);

  const lost = await queue({ model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  const unreachable: ImageProvider = { id: "openrouter", generate: async () => { throw new ProviderError("provider_unreachable", "No response.", false); } };
  expect(await runExecutorOnce({ service, provider: providerOf(unreachable) })).toMatchObject({ status: "failed", costStatus: "unknown" });
  expect(await jobRow(lost.jobId)).toMatchObject({ cost_status: "unknown", actual_usd: null });
  await actAs(db, op);
  const state = (await db.query<{ s: { budget: { committedUsd: number } } }>("select public.ai_space_state($1) as s", [space])).rows[0].s;
  expect(Number(state.budget.committedUsd)).toBeCloseTo(0.1644, 6);
});

scenario("invalid provider output is rejected before anything is stored", async () => {
  for (const bytes of [Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), await sharp({ create: { width: 1024, height: 1024, channels: 3, background: "#808080" } }).png().toBuffer(), await sharp({ create: { width: 1024, height: 600, channels: 3, background: "#123456" } }).png().toBuffer()]) {
    const { jobId } = await queue();
    const bad: ImageProvider = { id: "mock", generate: async () => ({ bytes, declaredType: "image/png", actualUsd: 0.01, requestId: "r" }) };
    expect(await runExecutorOnce({ service, provider: providerOf(bad) })).toMatchObject({ status: "failed", code: "invalid_output", costStatus: "actual" });
    expect([...objects.keys()].some((k) => k.includes(jobId))).toBe(false);
  }
});

scenario("cancellation or revocation during generation stores nothing but records the charge", async () => {
  const cancelled = await queue();
  const cancelling: ImageProvider = { id: "mock", generate: async (request) => {
    await actAs(db, op);
    await db.query("select public.ai_cancel_job($1)", [cancelled.jobId]);
    await actAsDatabaseOwner(db);
    return { ...(await mockProvider.generate(request)), actualUsd: 0.02 };
  } };
  expect(await runExecutorOnce({ service, provider: providerOf(cancelling) })).toEqual({ status: "cancelled", jobId: cancelled.jobId });
  expect(await jobRow(cancelled.jobId)).toMatchObject({ status: "cancelled", cost_status: "actual", output_id: null });
  expect([...objects.keys()].some((k) => k.includes(cancelled.jobId))).toBe(false);

  const revoked = await queue();
  const revoking: ImageProvider = { id: "mock", generate: async (request) => {
    await actAsDatabaseOwner(db);
    await db.query("update public.operator_assignments set revoked_at=now() where operator_id=$1", [operator]);
    return mockProvider.generate(request);
  } };
  expect(await runExecutorOnce({ service, provider: providerOf(revoking) })).toMatchObject({ status: "failed", code: "authorization_revoked" });
  expect(await jobRow(revoked.jobId)).toMatchObject({ status: "failed", error_code: "authorization_revoked", output_id: null });
  expect([...objects.keys()].some((k) => k.includes(revoked.jobId))).toBe(false);
});

scenario("a tampered original is refused before any provider call", async () => {
  const { jobId } = await queue();
  objects.set(originalPath, Buffer.concat([panorama, Buffer.from([0])]));
  let called = false;
  const watching: ImageProvider = { id: "mock", generate: async (r) => { called = true; return mockProvider.generate(r); } };
  expect(await runExecutorOnce({ service, provider: providerOf(watching) })).toMatchObject({ status: "failed", code: "source_mismatch", costStatus: "released" });
  expect(called).toBe(false);
  expect(await jobRow(jobId)).toMatchObject({ cost_status: "released" });
});

scenario("an unconfigured provider fails before dispatch and releases the reservation", async () => {
  const { jobId } = await queue({ model: ["openrouter", "google/gemini-3-pro-image", "1K"] });
  expect(await runExecutorOnce({ service, provider: () => null })).toMatchObject({ status: "failed", code: "provider_unavailable", costStatus: "released" });
  expect(await jobRow(jobId)).toMatchObject({ status: "failed", cost_status: "released" });
});

// ---------------------------------------------------------------------------
// Review R1-R3 regressions: deterministic interleavings of two executor runs
// on one simulator connection (requests serialized). They prove fencing
// rules; they are not a real multi-connection concurrency run.
// ---------------------------------------------------------------------------

const realModel: [string, string, string] = ["openrouter", "google/gemini-3-pro-image", "1K"];
const paid = (usd: number, tag: string): ImageProvider => ({
  id: "openrouter",
  generate: async (request) => ({ ...(await mockProvider.generate(request)), actualUsd: usd, requestId: tag }),
});
function gate() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { open, opened };
}
/** Worker A's view of storage: its read of the original stalls until released. */
function stallingService(stalled: () => void, resume: Promise<void>, bytes: () => Buffer): ExecutorService {
  return {
    ...service,
    async download(path, limit) {
      if (path !== originalPath) return service.download(path, limit);
      stalled();
      await resume;
      return bytes();
    },
  };
}
const expireLease = (jobId: string) => sql("update app_private.ai_jobs set lease_expires_at = now() - interval '1 second' where id = $1", [jobId]);

scenario("R1: a stale worker's preparation failure cannot touch its replacement's dispatched paid job", async () => {
  const { jobId } = await queue({ model: realModel });
  const aStalled = gate(), aResume = gate();
  let aProviderCalls = 0;
  // A reads a damaged original, so on resuming it reports a source failure.
  const a = runExecutorOnce({
    service: stallingService(aStalled.open, aResume.opened, () => Buffer.concat([panorama, Buffer.from([1])])),
    provider: () => ({ id: "openrouter", generate: async (r) => { aProviderCalls++; return paid(1, "a").generate(r); } }),
  });
  await aStalled.opened;
  await expireLease(jobId);
  let aOutcome: unknown;
  // B claims and dispatches; while B's paid generation is in flight, A resumes and fails.
  const b = await runExecutorOnce({
    service,
    provider: () => ({ id: "openrouter", generate: async (r) => {
      expect((await jobRow(jobId)).status).toBe("dispatched");
      aResume.open();
      aOutcome = await a;
      expect((await jobRow(jobId)).status).toBe("dispatched"); // A changed nothing
      return paid(0.1344, "gen-b").generate(r);
    } }),
  });
  expect(aOutcome).toEqual({ status: "lost", jobId });
  expect(aProviderCalls).toBe(0);
  expect(b).toMatchObject({ status: "succeeded", jobId });
  const row = await jobRow(jobId);
  expect(row).toMatchObject({ status: "succeeded", cost_status: "actual", output_id: (b as { outputId: string }).outputId });
  expect(Number(row.actual_usd)).toBe(0.1344);
});

scenario("R1: a stale worker resuming after its replacement's paid result never reaches the provider", async () => {
  const { jobId } = await queue({ model: realModel });
  const aStalled = gate(), aResume = gate();
  let aProviderCalls = 0;
  const a = runExecutorOnce({
    service: stallingService(aStalled.open, aResume.opened, () => panorama), // valid bytes this time
    provider: () => ({ id: "openrouter", generate: async (r) => { aProviderCalls++; return paid(1, "a").generate(r); } }),
  });
  await aStalled.opened;
  await expireLease(jobId);
  const b = await runExecutorOnce({ service, provider: () => paid(0.1344, "gen-b") });
  expect(b).toMatchObject({ status: "succeeded", jobId });
  const objectsAfterB = [...objects.keys()].sort();
  aResume.open();
  expect(await a).toEqual({ status: "lost", jobId });
  expect(aProviderCalls).toBe(0);
  expect([...objects.keys()].sort()).toEqual(objectsAfterB);
  const row = await jobRow(jobId);
  expect(row).toMatchObject({ status: "succeeded", cost_status: "actual" });
  expect(Number(row.actual_usd)).toBe(0.1344);
});

scenario("R1: if the lease lapses mid-generation, the original worker's late paid result is still stored with its exact cost", async () => {
  const { jobId } = await queue({ model: realModel });
  const outcome = await runExecutorOnce({
    service,
    provider: () => ({ id: "openrouter", generate: async (r) => {
      await expireLease(jobId);
      // Another scheduled run sweeps leases: dispatched work is never re-sent.
      expect(await runExecutorOnce({ service, provider: () => paid(9, "never") })).toEqual({ status: "idle" });
      expect(await jobRow(jobId)).toMatchObject({ status: "failed", cost_status: "unknown", error_code: "lease_expired_after_dispatch" });
      return paid(0.131, "gen-late").generate(r);
    } }),
  });
  expect(outcome).toMatchObject({ status: "succeeded", jobId });
  const row = await jobRow(jobId);
  expect(row).toMatchObject({ status: "succeeded", cost_status: "actual", error_code: null });
  expect(Number(row.actual_usd)).toBe(0.131);
});

// Paints near-pure blue (with slight texture so it is not "blank"): every
// synthetic original pixel has green ~127 at the horizon, so a vanished edit
// cannot hide by coincidence.
const marker: ImageProvider = {
  id: "mock",
  generate: async (request) => {
    const s = request.outputPx, raw = Buffer.alloc(s * s * 3);
    for (let i = 0; i < s * s; i++) { raw[i * 3] = 10; raw[i * 3 + 1] = 10; raw[i * 3 + 2] = 240 + (i % 8); }
    return { bytes: await sharp(raw, { raw: { width: s, height: s, channels: 3 } }).png().toBuffer(), declaredType: "image/png", actualUsd: 0, requestId: "marker" };
  },
};

scenario("R2: 27 disjoint applied edits all survive into the next edit", async () => {
  const yawFor = (i: number) => -175 + i * 12.9;
  const small = { strokes: [{ mode: "add", radius: 0.08, points: [[0.5, 0.5]] }], feather: 4 };
  let variation: string | undefined;
  let head: string | null = null;
  const patchPaths: string[] = [];
  for (let i = 0; i < 27; i++) {
    const queued = await queue({ variation, base: head, camera: { yaw: yawFor(i), pitch: 0, fov: 30 }, mask: small });
    variation = queued.variation;
    const done = await runExecutorOnce({ service, provider: providerOf(marker) });
    if (done.status !== "succeeded") throw new Error(JSON.stringify(done));
    await actAs(db, op);
    await db.query("select public.ai_apply_output($1,$2,$3)", [variation, done.outputId, i]);
    await actAsDatabaseOwner(db);
    head = done.outputId;
    patchPaths.push(`${tenant}/${space}/ai/${queued.jobId}/patch.png`);
  }
  // The 28th edit must rebuild from the original plus all 27 patches.
  const last = await queue({ variation, base: head, camera: { yaw: yawFor(27), pitch: 0, fov: 30 }, mask: small });
  const downloaded: string[] = [];
  const watching: ExecutorService = { ...service, download: async (path, limit) => { downloaded.push(path); return service.download(path, limit); } };
  const final = await runExecutorOnce({ service: watching, provider: providerOf(marker) });
  expect(final).toMatchObject({ status: "succeeded", jobId: last.jobId });
  expect(downloaded.filter((p) => p.endsWith("/patch.png"))).toEqual(patchPaths);
  // Every one of the 28 edited regions is visible in the final panorama.
  const viewer = await sharp(objects.get(`${tenant}/${space}/ai/${last.jobId}/viewer.jpg`)!).raw().toBuffer({ resolveWithObject: true });
  expect([viewer.info.width, viewer.info.height]).toEqual([W, H]);
  const regionDiff = (yaw: number) => {
    const cx = Math.floor(((((yaw / 360 + 0.5) % 1) + 1) % 1) * W), cy = H / 2;
    let sum = 0, n = 0;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const i = ((cy + dy) * W + ((cx + dx + W) % W)) * 3;
        for (let k = 0; k < 3; k++) sum += Math.abs(viewer.data[i + k] - panoramaRaw[i + k]);
        n++;
      }
    return sum / n;
  };
  const diffs = Array.from({ length: 28 }, (_, i) => regionDiff(yawFor(i)));
  for (const [i, d] of diffs.entries()) expect(d, `edit ${i} at yaw ${yawFor(i)}`).toBeGreaterThan(60);
  // ...and an untouched direction still matches the original (JPEG tolerance).
  expect(regionDiff(yawFor(0) - 6.45)).toBeLessThan(8);
}, 600000);

scenario("R3: a paid job on a mock-edited scene is refused before it can be claimed", async () => {
  const first = await queue();
  const done = await runExecutorOnce({ service, provider: providerOf(mockProvider) });
  if (done.status !== "succeeded") throw new Error(JSON.stringify(done));
  await actAs(db, op);
  await db.query("select public.ai_apply_output($1,$2,0)", [first.variation, done.outputId]);
  await expect(queue({ variation: first.variation, base: done.outputId, model: realModel })).rejects.toThrow(/cannot build on a mock/);
});

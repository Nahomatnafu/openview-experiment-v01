import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { VerifiedRequestSession } from "../platform/session-contract";
import { catalog } from "./catalog";
import { availability, executorAuthorized, readAiConfig, type AiServerConfig } from "./config.server";
import { createAiHandler } from "./http.server";
import { detectRasterType } from "./output.server";
import { OPENROUTER_IMAGES_URL, openRouterProvider, ProviderError } from "./providers.server";
import { mapDatabaseError } from "./repository.server";

const space = "11111111-1111-4111-8111-111111111111";
const variation = "22222222-2222-4222-8222-222222222222";
const scene = "33333333-3333-4333-8333-333333333333";
const secret = "s".repeat(40);
const operatorSession: VerifiedRequestSession = { userId: "44444444-4444-4444-8444-444444444444", aal: "aal2", accessToken: "header.payload.sig", expiresAt: Date.now() / 1000 + 600 };
const ready: AiServerConfig = { provider: "mock", openRouterKey: null, executorSecret: secret, scheduler: "manual", serviceKey: "service" };
const supabase = { url: "https://example.supabase.co", publishableKey: "pk" };

function setup(options: { session?: VerifiedRequestSession | null; ai?: Partial<AiServerConfig>; error?: { code: string; message?: string } } = {}) {
  const call = vi.fn(async (name: string, args: Record<string, unknown>) => {
    if (options.error) throw mapDatabaseError(options.error);
    return { name, args };
  });
  const repo = {
    call: call as never,
    spaceState: vi.fn(async () => ({ canGenerate: true, outputs: [{ id: "o1", viewer_path: "t/s/ai/j/viewer.jpg" }] })),
    tour: vi.fn(async () => ({ revision: 2, document: { scenes: [], connections: [] }, assets: [{ id: "a1", viewer_path: "t/s/a1/viewer.jpg", original_filename: "x.jpg" }] })),
    signedUrl: vi.fn(async (path: string) => `https://example.supabase.co/storage/v1/object/sign/tenant-media/${path}?token=t`),
  };
  const runExecutor = vi.fn(async () => ({ status: "idle" as const }));
  const handler = createAiHandler({
    getSession: async () => (options.session === undefined ? operatorSession : options.session),
    supabase,
    ai: { ...ready, ...options.ai },
    repository: () => repo as never,
    runExecutor,
  });
  return { handler, call, repo, runExecutor };
}

const jobBody = {
  variationId: variation, sceneId: scene, expectedBaseOutputId: null, idempotencyKey: "abcdefghij0123456789",
  kind: "edit", prompt: "Replace the chair", camera: { yaw: 10, pitch: 0, fov: 80 },
  mask: { strokes: [{ mode: "add", radius: 0.1, points: [[0.5, 0.5]] }], feather: 8 },
  referenceSceneIds: [], provider: "mock", model: "openview-mock-tint", resolution: "1K",
};
function post(path: string, data: unknown, headers: Record<string, string> = { origin: "https://app.test" }) {
  return new Request(`https://app.test/api/operator/ai/${path}`, {
    method: "POST",
    headers: { host: "app.test", "content-type": "application/json", ...headers },
    body: JSON.stringify(data),
  });
}

describe("operator AI API", () => {
  it("requires a verified session and answers JSON 401, never a login page", async () => {
    const { handler, call } = setup({ session: null });
    const response = await handler(new Request(`https://app.test/api/operator/ai/spaces/${space}`));
    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toMatch(/json/);
    expect(response.headers.get("cache-control")).toMatch(/no-store/);
    expect(call).not.toHaveBeenCalled();
  });

  it("refuses cross-site and Origin-less mutations", async () => {
    const { handler, call } = setup();
    const attempts: Record<string, string>[] = [{ origin: "https://evil.test" }, { origin: "http://app.test" }, {}, { origin: "null" }];
    for (const headers of attempts) {
      const response = await handler(post("jobs", jobBody, headers));
      expect(response.status).toBe(403);
    }
    expect(call).not.toHaveBeenCalled();
  });

  it("requires MFA in the app for operator mutations; the client approval path does not", async () => {
    const { handler, call } = setup({ session: { ...operatorSession, aal: "aal1" } });
    for (const [path, data] of [["jobs", jobBody], [`spaces/${space}/variations`, { name: "x", expectedTourRevision: 1 }], [`variations/${variation}/publish`, { expectedRevision: 1 }]] as const) {
      const response = await handler(post(path, data));
      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe("mfa_required");
    }
    expect(call).not.toHaveBeenCalled();
    const approve = await handler(post(`variations/${variation}/approve`, { expectedRevision: 3 }));
    expect(approve.status).toBe(200);
    expect(call).toHaveBeenCalledWith("ai_approve_variation", { p_variation: variation, p_expected_revision: 3 });
  });

  it("refuses to queue without a durable executor and explains why", async () => {
    for (const ai of [{ executorSecret: null }, { scheduler: null }, { serviceKey: null }, { provider: "disabled" as const }]) {
      const { handler, call } = setup({ ai });
      const response = await handler(post("jobs", jobBody));
      expect(response.status).toBe(503);
      expect((await response.json()).error.message).toMatch(/executor|disabled/);
      expect(call).not.toHaveBeenCalled();
    }
  });

  it("validates the selection, view and model on the server before the database", async () => {
    const { handler, call } = setup();
    const bad = [
      { ...jobBody, mask: { strokes: [], feather: 8 } },
      { ...jobBody, camera: { yaw: 0, pitch: 0, fov: 300 } },
      { ...jobBody, model: "made-up/model" },
      { ...jobBody, prompt: "x".repeat(2001) },
      { ...jobBody, kind: "edit", prompt: "  " },
      { ...jobBody, idempotencyKey: "short" },
      { ...jobBody, referenceSceneIds: ["https://evil.test/image.png"] },
      { ...jobBody, sceneId: "../../etc" },
    ];
    for (const data of bad) expect((await handler(post("jobs", data))).status).toBe(400);
    expect(call).not.toHaveBeenCalled();
    const real = await handler(post("jobs", { ...jobBody, provider: "openrouter", model: "google/gemini-3-pro-image", resolution: "2K" }));
    expect(real.status).toBe(503); // real generation not enabled on this server
    const ok = await handler(post("jobs", jobBody));
    expect(ok.status).toBe(200);
    expect(call).toHaveBeenCalledWith("ai_create_job", expect.objectContaining({ p_provider: "mock", p_model: "openview-mock-tint", p_resolution: "1K", p_scene: scene }));
  });

  it("queues Seedream Flash supported tiers only when real generation is configured", async () => {
    const { handler, call } = setup({ ai: { provider: "openrouter", openRouterKey: "fixture-only" } });
    for (const resolution of ["1K", "2K"]) {
      expect((await handler(post("jobs", { ...jobBody, provider: "openrouter", model: "bytedance-seed/seedream-5-0-flash", resolution }))).status).toBe(200);
      expect(call).toHaveBeenLastCalledWith("ai_create_job", expect.objectContaining({ p_provider: "openrouter", p_model: "bytedance-seed/seedream-5-0-flash", p_resolution: resolution }));
    }
    call.mockClear();
    expect((await handler(post("jobs", { ...jobBody, provider: "openrouter", model: "bytedance-seed/seedream-5-0-flash", resolution: "4K" }))).status).toBe(400);
    expect(call).not.toHaveBeenCalled();
    const mockOnly = setup();
    expect((await mockOnly.handler(post("jobs", { ...jobBody, provider: "openrouter", model: "bytedance-seed/seedream-5-0-flash" }))).status).toBe(503);
    expect(mockOnly.call).not.toHaveBeenCalled();
  });

  it("bounds request bodies and requires JSON", async () => {
    const { handler } = setup();
    expect((await handler(post("jobs", { ...jobBody, prompt: "x".repeat(400 * 1024) }))).status).toBe(413);
    const text = new Request("https://app.test/api/operator/ai/jobs", { method: "POST", headers: { host: "app.test", origin: "https://app.test", "content-type": "text/plain" }, body: "{}" });
    expect((await handler(text)).status).toBe(415);
  });

  it("maps database decisions to truthful statuses", async () => {
    for (const [code, status] of [["42501", 403], ["PT409", 409], ["54000", 409], ["22023", 400], ["XX000", 503]] as const) {
      const { handler } = setup({ error: { code, message: "Monthly AI budget would be exceeded" } });
      expect((await handler(post(`jobs/${variation}/cancel`, {}))).status).toBe(status);
    }
  });

  it("returns private short-lived links but never storage paths or tokens", async () => {
    const { handler } = setup();
    const response = await handler(new Request(`https://app.test/api/operator/ai/spaces/${space}`));
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(text).not.toContain("viewer_path");
    expect(text).not.toContain(operatorSession.accessToken);
    expect(JSON.parse(text)).toMatchObject({ availability: { canQueue: true }, viewerUrls: { a1: expect.stringContaining("/object/sign/") }, outputUrls: { o1: expect.any(String) } });
  });

  it("runs the executor only with the scheduler secret", async () => {
    for (const authorization of [undefined, "Bearer wrong", `Bearer ${secret}x`, secret]) {
      const { handler, runExecutor } = setup();
      const response = await handler(new Request("https://app.test/api/operator/ai/executor", { method: "POST", headers: authorization ? { authorization } : {} }));
      expect(response.status).toBe(401);
      expect(runExecutor).not.toHaveBeenCalled();
    }
    const { handler, runExecutor } = setup({ session: null });
    const response = await handler(new Request("https://app.test/api/operator/ai/executor", { method: "POST", headers: { authorization: `Bearer ${secret}` } }));
    expect(response.status).toBe(200);
    expect(runExecutor).toHaveBeenCalledWith(null);
  });
});

describe("configuration", () => {
  it("defaults to the mock provider and treats short secrets as absent", () => {
    expect(readAiConfig({})).toMatchObject({ provider: "mock", executorSecret: null, scheduler: null });
    expect(readAiConfig({ OPENVIEW_AI_EXECUTOR_SECRET: "short", OPENVIEW_AI_SCHEDULER: "cron-ish" })).toMatchObject({ executorSecret: null, scheduler: null });
    expect(availability(readAiConfig({ OPENVIEW_AI_PROVIDER: "openrouter" })).message).toMatch(/not configured/);
    expect(availability(ready).message).toMatch(/Manual executor/);
    expect(availability({ ...ready, scheduler: "vercel-cron" }).message).toMatch(/never be published/);
  });

  it("compares executor credentials exactly", () => {
    expect(executorAuthorized(`Bearer ${secret}`, secret)).toBe(true);
    expect(executorAuthorized(`Bearer ${secret.slice(1)}`, secret)).toBe(false);
    expect(executorAuthorized(`Bearer ${secret}`, null)).toBe(false);
  });
});

describe("OpenRouter adapter (no network)", () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
  const request = { model: "google/gemini-3-pro-image", resolution: "2K" as const, outputPx: 2048, prompt: "p", images: [{ role: "target" as const, png }] };

  it("posts only to the fixed endpoint with data-URL references and parses usage cost", async () => {
    const transport = vi.fn(async () => Response.json({ id: "gen-1", data: [{ b64_json: png.toString("base64"), media_type: "image/png" }], usage: { cost: 0.134 } }));
    const result = await openRouterProvider("key-123", transport as never).generate(request);
    expect(result).toMatchObject({ actualUsd: 0.134, requestId: "gen-1", declaredType: "image/png" });
    expect(result.bytes.equals(png)).toBe(true);
    const [url, init] = transport.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(OPENROUTER_IMAGES_URL);
    expect(init.redirect).toBe("error");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer key-123");
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({ model: request.model, resolution: "2K", aspect_ratio: "1:1", n: 1 });
    expect(sent.input_references[0].image_url.url.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("sends Seedream the target, mask guide and room reference in order and reads a JPEG charge", async () => {
    const jpeg = Buffer.from([255, 216, 255, 0]);
    const images = [{ role: "target" as const, png }, { role: "guide" as const, png: Buffer.from("guide") }, { role: "reference" as const, png: Buffer.from("room") }];
    const transport = vi.fn(async () => Response.json({ id: "seedream-fixture", data: [{ b64_json: jpeg.toString("base64"), media_type: "image/jpeg" }], usage: { cost: 0.018 } }));
    const result = await openRouterProvider("fixture-only", transport as never).generate({ ...request, model: "bytedance-seed/seedream-5-0-flash", images });
    const [url, init] = transport.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(OPENROUTER_IMAGES_URL);
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({ model: "bytedance-seed/seedream-5-0-flash", resolution: "2K", aspect_ratio: "1:1", n: 1 });
    expect(sent.input_references.map((ref: { image_url: { url: string } }) => ref.image_url.url)).toEqual(images.map(({ png }) => "data:image/png;base64," + png.toString("base64")));
    expect(result).toMatchObject({ actualUsd: 0.018, requestId: "seedream-fixture", declaredType: "image/jpeg" });
    expect(result.bytes.equals(jpeg)).toBe(true);
    expect(detectRasterType(result.bytes)).toBe("image/jpeg");
  });

  it("classifies failures: rejected (not billed) vs failed/unreachable (possibly billed)", async () => {
    const cases: [() => Promise<Response>, string, boolean][] = [
      [async () => Response.json({ error: "bad" }, { status: 400 }), "provider_rejected", true],
      [async () => Response.json({ error: "credit" }, { status: 402 }), "provider_credit", true],
      [async () => Response.json({ error: "boom" }, { status: 502 }), "provider_failed", false],
      [async () => { throw new TypeError("network"); }, "provider_unreachable", false],
      [async () => Response.json({ data: [] }), "invalid_output", false],
    ];
    for (const [transport, code, notBilled] of cases) {
      const error = await openRouterProvider("k", transport as never).generate(request).catch((e) => e);
      expect(error).toBeInstanceOf(ProviderError);
      expect(error).toMatchObject({ code, notBilled });
      expect(String(error.message)).not.toContain("k");
    }
  });
});

describe("catalog and outputs", () => {
  it("mirrors the database price list exactly", () => {
    const sql = readFileSync("supabase/migrations/20261020000000_operator_ai.sql", "utf8");
    const rows = [...sql.matchAll(/\('(mock|openrouter)', '([^']+)', '(1K|2K|4K)', (\d+), ([\d.]+), ([\d.]+),/g)]
      .map((m) => ({ provider: m[1], model: m[2], resolution: m[3], outputPx: Number(m[4]), estimateUsd: Number(m[5]), reserveUsd: Number(m[6]) }));
    expect(rows).toEqual(catalog.map(({ provider, model, resolution, outputPx, estimateUsd, reserveUsd }) => ({ provider, model, resolution, outputPx, estimateUsd, reserveUsd })));
  });

  it("identifies rasters by their bytes, not their label", () => {
    expect(detectRasterType(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(detectRasterType(Buffer.from("<html></html>"))).toBeNull();
    expect(detectRasterType(Buffer.from([255, 216, 255, 0]))).toBe("image/jpeg");
  });
});

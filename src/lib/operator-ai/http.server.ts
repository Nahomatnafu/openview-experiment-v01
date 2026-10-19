import type { VerifiedRequestSession } from "../platform/session-contract";
import type { SupabaseConfig } from "../supabase/config";
import { isSameOriginMutation } from "../auth/http";
import { catalog, findModel, unavailableModels } from "./catalog";
import { availability, executorAuthorized, type AiServerConfig } from "./config.server";
import { validateCamera } from "./geometry";
import { MaskError, validateMask } from "./mask";
import { AiError, AiRepository } from "./repository.server";
import type { ExecutorOutcome } from "./executor.server";

// Framework-independent handlers for /api/operator/ai/**. Route files only
// bind these to Next.

export const noStore = {
  "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

export interface AiHttpDeps {
  getSession(request: Request): Promise<VerifiedRequestSession | null>;
  supabase: SupabaseConfig | null;
  ai: AiServerConfig;
  repository?: (session: VerifiedRequestSession, config: SupabaseConfig) => Pick<AiRepository, "call" | "spaceState" | "tour" | "signedUrl">;
  runExecutor?: (jobId: string | null) => Promise<ExecutorOutcome>;
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function uuid(value: unknown, what = "identifier"): string {
  if (typeof value !== "string" || !uuidPattern.test(value)) throw new AiError(400, "invalid", `Invalid ${what}.`);
  return value;
}
function revision(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > 2147483646) throw new AiError(400, "invalid", "Invalid revision.");
  return value as number;
}

const BODY_LIMIT = 300 * 1024;
async function body(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    throw new AiError(415, "json_required", "Send a JSON request.");
  if (Number(request.headers.get("content-length")) > BODY_LIMIT) throw new AiError(413, "too_large", "The request is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new AiError(400, "invalid", "Missing request data.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > BODY_LIMIT) {
      await reader.cancel();
      throw new AiError(413, "too_large", "The request is too large.");
    }
    chunks.push(value);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch {
    throw new AiError(400, "invalid", "Invalid request data.");
  }
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: noStore });
}

/** Operator-only routes also require MFA in the app; the database checks it again. */
function requireOperatorSession(session: VerifiedRequestSession) {
  if (session.aal !== "aal2") throw new AiError(403, "mfa_required", "Verify with your authenticator to use AI editing.");
}

export function createAiHandler(deps: AiHttpDeps) {
  return async (request: Request): Promise<Response> => {
    try {
      const url = new URL(request.url);
      const parts = url.pathname.split("/").filter(Boolean); // api, operator, ai, ...
      if (parts[0] !== "api" || parts[1] !== "operator" || parts[2] !== "ai") throw new AiError(404, "not_found", "Not found.");
      const route = parts.slice(3);
      if (request.method !== "GET" && request.method !== "POST") throw new AiError(405, "method_not_allowed", "Unsupported operation.");

      // ---- Executor: scheduler-authenticated, not a user session -------------
      if (route[0] === "executor") {
        if (request.method !== "POST") throw new AiError(405, "method_not_allowed", "Unsupported operation.");
        if (!executorAuthorized(request.headers.get("authorization"), deps.ai.executorSecret))
          throw new AiError(401, "unauthorized", "Executor credential required.");
        if (!deps.runExecutor) throw new AiError(503, "unavailable", availability(deps.ai).message);
        const data = request.headers.get("content-length") && request.headers.get("content-type") ? await body(request) : {};
        const outcome = await deps.runExecutor(data.jobId === undefined ? null : uuid(data.jobId, "job"));
        return json(outcome);
      }

      const session = await deps.getSession(request);
      if (!session) throw new AiError(401, "unauthenticated", "Sign in to continue.");
      if (request.method === "POST" && !isSameOriginMutation(request))
        throw new AiError(403, "origin_denied", "This request must come from OpenView.");
      if (!deps.supabase) throw new AiError(503, "configuration", "Sign-in is not configured on this server.");
      const repo = (deps.repository ?? ((s, c) => new AiRepository(s, c)))(session, deps.supabase);
      const available = availability(deps.ai);

      // GET spaces/:spaceId — editor or review state
      if (request.method === "GET" && route[0] === "spaces" && route.length === 2) {
        const spaceId = uuid(route[1], "space");
        const state = await repo.spaceState(spaceId);
        const tour = await repo.tour(spaceId);
        const viewerUrls: Record<string, string | null> = {};
        for (const asset of tour.assets as { id: string; viewer_path: string | null }[])
          if (asset.viewer_path) viewerUrls[asset.id] = await repo.signedUrl(asset.viewer_path);
        const outputUrls: Record<string, string | null> = {};
        for (const output of (state.outputs as { id: string; viewer_path: string }[]) ?? [])
          outputUrls[output.id] = await repo.signedUrl(output.viewer_path);
        // Storage keys stay server-side; the browser gets short-lived links.
        const outputs = ((state.outputs as Record<string, unknown>[]) ?? []).map((o) =>
          Object.fromEntries(Object.entries(o).filter(([k]) => !k.endsWith("_path"))));
        return json({
          state: { ...state, outputs },
          tour: { revision: tour.revision, document: tour.document, assets: (tour.assets as Record<string, unknown>[]).map(({ viewer_path: _path, ...rest }) => (void _path, rest)) },
          viewerUrls,
          outputUrls,
          availability: available,
          catalog: state.canGenerate ? catalog : [],
          unavailableModels: state.canGenerate ? unavailableModels : [],
          linksExpireAt: Date.now() + 300_000,
        });
      }
      if (request.method !== "POST") throw new AiError(404, "not_found", "Not found.");

      // Client approval (review.approve) — the only non-operator mutation.
      if (route[0] === "variations" && route.length === 3 && route[2] === "approve") {
        const data = await body(request);
        return json(await repo.call("ai_approve_variation", { p_variation: uuid(route[1], "design"), p_expected_revision: revision(data.expectedRevision) }));
      }

      requireOperatorSession(session);
      if (route[0] === "spaces" && route.length === 3 && route[2] === "variations") {
        const data = await body(request);
        if (typeof data.name !== "string" || !data.name.trim() || data.name.length > 200) throw new AiError(400, "invalid", "Name the design.");
        return json(await repo.call("ai_create_variation", { p_space: uuid(route[1], "space"), p_name: data.name, p_expected_tour_revision: revision(data.expectedTourRevision) }));
      }
      if (route[0] === "jobs" && route.length === 1) {
        if (!available.canQueue) throw new AiError(503, "generation_unavailable", available.message);
        const data = await body(request);
        if (data.kind !== "edit" && data.kind !== "remove") throw new AiError(400, "invalid", "Choose Generate or Remove.");
        if (typeof data.prompt !== "string" || data.prompt.length > 2000 || (data.kind === "edit" && !data.prompt.trim()))
          throw new AiError(400, "invalid", "Describe the change (up to 2000 characters).");
        if (typeof data.idempotencyKey !== "string" || !/^[A-Za-z0-9_-]{16,80}$/.test(data.idempotencyKey))
          throw new AiError(400, "invalid", "Invalid request key.");
        const model = findModel(String(data.provider), String(data.model), String(data.resolution));
        if (!model) throw new AiError(400, "invalid", "Choose a listed model.");
        if (model.provider !== "mock" && deps.ai.provider !== "openrouter") throw new AiError(503, "generation_unavailable", "Real AI generation is not enabled on this server. Only the mock provider is available.");
        if (model.provider === "mock" && deps.ai.provider === "disabled") throw new AiError(503, "generation_unavailable", available.message);
        const refs = data.referenceSceneIds ?? [];
        if (!Array.isArray(refs) || refs.length > 4) throw new AiError(400, "invalid", "Choose up to four reference views.");
        let camera, mask;
        try {
          camera = validateCamera(data.camera);
          mask = validateMask(data.mask);
        } catch (error) {
          throw new AiError(400, "invalid", error instanceof Error ? error.message : "Invalid selection.");
        }
        return json(await repo.call("ai_create_job", {
          p_variation: uuid(data.variationId, "design"),
          p_scene: uuid(data.sceneId, "scene"),
          p_expected_base_output: data.expectedBaseOutputId == null ? null : uuid(data.expectedBaseOutputId, "base result"),
          p_idempotency_key: data.idempotencyKey,
          p_kind: data.kind,
          p_prompt: data.prompt,
          p_camera: camera,
          p_mask: mask,
          p_reference_scenes: refs.map((r) => uuid(r, "reference view")),
          p_provider: model.provider,
          p_model: model.model,
          p_resolution: model.resolution,
        }));
      }
      if (route[0] === "jobs" && route.length === 3 && route[2] === "cancel")
        return json(await repo.call("ai_cancel_job", { p_job: uuid(route[1], "job") }));
      if (route[0] === "variations" && route.length === 3 && route[2] === "apply") {
        const data = await body(request);
        return json(await repo.call("ai_apply_output", { p_variation: uuid(route[1], "design"), p_output: uuid(data.outputId, "result"), p_expected_revision: revision(data.expectedRevision) }));
      }
      if (route[0] === "variations" && route.length === 3 && route[2] === "publish") {
        const data = await body(request);
        return json(await repo.call("ai_publish_variation", { p_variation: uuid(route[1], "design"), p_expected_revision: revision(data.expectedRevision) }));
      }
      if (route[0] === "outputs" && route.length === 3 && route[2] === "accept-quality") {
        const data = await body(request);
        if (typeof data.note !== "string" || !data.note.trim() || data.note.length > 500) throw new AiError(400, "invalid", "Describe what you inspected (up to 500 characters).");
        return json(await repo.call("ai_accept_quality", { p_output: uuid(route[1], "result"), p_note: data.note }));
      }
      throw new AiError(404, "not_found", "Not found.");
    } catch (error) {
      if (error instanceof AiError) return json({ error: { code: error.code, message: error.message } }, error.status);
      if (error instanceof MaskError) return json({ error: { code: "invalid", message: error.message } }, 400);
      return json({ error: { code: "unavailable", message: "The AI request failed. Nothing was confirmed." } }, 503);
    }
  };
}

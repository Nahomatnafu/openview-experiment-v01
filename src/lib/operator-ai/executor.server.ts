import { createHash } from "node:crypto";
import sharp from "sharp";
import { applyPatch, buildPatch, guideImage } from "./composite";
import { cropPixelsPerDegree, equirectPixelsPerDegree, perspective, validateCamera } from "./geometry";
import { buildMask, validateMask } from "./mask";
import { OutputError, validateGeneratedImage } from "./output.server";
import { ProviderError, type ImageProvider } from "./providers.server";
import { ServiceError } from "./service.server";

// One durable job step. Called by the authenticated executor endpoint, which
// a scheduler invokes; state lives in the database, so a crash leaves a job
// whose lease expires and is resolved honestly by the next claim (retried
// before dispatch, never re-dispatched after).

const SOURCE_LIMIT = 50 * 1024 * 1024;
const PATCH_LIMIT = 50 * 1024 * 1024;
export const CLAIM_LEASE_SECONDS = 240;
export const DISPATCH_LEASE_SECONDS = 600;

interface ClaimedJob {
  id: string;
  kind: "edit" | "remove";
  prompt: string;
  camera: unknown;
  mask: unknown;
  provider: string;
  model: string;
  resolution: "1K" | "2K" | "4K";
  output_px: number;
  tenant_id: string;
  space_id: string;
}

interface Claim {
  runnable: boolean;
  /** Fencing token: required on every later transition of this claim. */
  claimToken?: string;
  baseDepth?: number;
  job: ClaimedJob & { status: string; error_code?: string };
  source?: { originalPath: string; width: number; height: number; sha256: string; originalFilename: string };
  basePatches?: { id: string; patchPath: string; patchX: number; patchY: number; patchWidth: number; patchHeight: number; equirectWidth: number; equirectHeight: number }[];
  references?: { sceneId: string; viewerPath: string }[];
}

export type ExecutorOutcome =
  | { status: "idle" }
  | { status: "refused"; jobId: string; reason: string }
  | { status: "succeeded"; jobId: string; outputId: string }
  | { status: "cancelled"; jobId: string }
  | { status: "failed"; jobId: string; code: string; costStatus: "released" | "unknown" | "actual" }
  /** Another claim now owns the job; this worker changed nothing further. */
  | { status: "lost"; jobId: string };

/** PostgREST error code for a fenced (stale) claim. */
export const CLAIM_LOST = "PT410";
const isClaimLost = (error: unknown) => error instanceof ServiceError && error.code === CLAIM_LOST;

/** The subset of ServiceClient the executor uses (tests back it with real SQL). */
export interface ExecutorService {
  rpc<T = unknown>(name: string, args: Record<string, unknown>): Promise<T>;
  download(path: string, limit: number): Promise<Buffer>;
  upload(path: string, bytes: Buffer, contentType: string): Promise<void>;
}

export interface ExecutorDeps {
  service: ExecutorService;
  provider: (jobProvider: string) => ImageProvider | null;
  /** Abort the provider call before the function's own time limit. */
  providerTimeoutMs?: number;
}

export function buildPrompt(kind: "edit" | "remove", request: string, referenceCount: number): string {
  const references = referenceCount
    ? ` Images 3 to ${referenceCount + 2} are other photographed views of the SAME room; use them only to keep objects, materials and colors consistent. Do not copy their camera angle.`
    : "";
  const change = kind === "remove"
    ? "Remove the object(s) inside the red area and reconstruct what would naturally be behind them: floor, wall, baseboards and shadows continuing the surrounding room."
    : `Requested change inside the red area: ${request}`;
  return (
    "Image 1 is a real perspective photograph cropped from a 360° panorama. Image 2 is an editing guide: its red area marks the ONLY region you may change; it is not a design reference." +
    references +
    ` ${change} Preserve the exact camera, framing, lens, straight lines, scale, lighting and every unselected object. ` +
    "Integrate the result with correct perspective, contact shadows, reflections and occlusion. Keep new geometry and its shadows inside the red area and leave its border close to the original for blending. " +
    "Return ONE full square image matching image 1 with NO red overlay, no labels, borders, collage, cutout or transparency."
  );
}

async function decodeRgb(bytes: Buffer, width: number, height: number): Promise<Buffer> {
  const image = sharp(bytes, { limitInputPixels: 80_000_000, failOn: "error" });
  const meta = await image.metadata();
  if (meta.width !== width || meta.height !== height) throw new ServiceError("source_mismatch", "The original's dimensions changed.");
  return image.removeAlpha().toColourspace("srgb").raw().toBuffer();
}

export async function runExecutorOnce(deps: ExecutorDeps, jobId: string | null = null): Promise<ExecutorOutcome> {
  const claim = await deps.service.rpc<Claim | null>("ai_claim_job", { p_job: jobId, p_lease_seconds: CLAIM_LEASE_SECONDS });
  if (!claim) return { status: "idle" };
  const job = claim.job;
  if (!claim.runnable) return { status: "refused", jobId: job.id, reason: job.error_code ?? "not_runnable" };
  const claimToken = claim.claimToken;
  if (!claimToken) throw new ServiceError("invalid_claim", "The claim carried no ownership token.");
  // Every worker transition presents this claim's token.
  const call = <T,>(name: string, args: Record<string, unknown>) => deps.service.rpc<T>(name, { p_job: job.id, p_claim: claimToken, ...args });

  let dispatched = false;
  // After dispatch the job is never re-claimed, so this token stays the only
  // owner; a lease that lapsed mid-generation only stops stage updates.
  // ai_complete_job remains the authoritative fenced check.
  const stage = async (name: "validating" | "blending") => {
    try {
      await call("ai_job_progress", { p_stage: name, p_lease_seconds: 300 });
    } catch (error) {
      if (!isClaimLost(error)) throw error;
    }
  };
  let actualUsd: number | null = null;
  const fail = async (code: string, message: string): Promise<ExecutorOutcome> => {
    const failed = await call<{ cost_status: "released" | "unknown" | "actual" }>("ai_fail_job", {
      p_code: code, p_message: message, p_actual_usd: dispatched ? actualUsd : null,
    });
    return { status: "failed", jobId: job.id, code, costStatus: failed.cost_status };
  };

  try {
    // ---- Preparing (nothing billable yet) --------------------------------
    const provider = deps.provider(job.provider);
    if (!provider) return await fail("provider_unavailable", "This provider is not configured on the server.");
    const source = claim.source!;
    const camera = validateCamera(job.camera);
    const mask = buildMask(validateMask(job.mask));
    const original = await deps.service.download(source.originalPath, SOURCE_LIMIT);
    if (createHash("sha256").update(original).digest("hex") !== source.sha256)
      return await fail("source_mismatch", "The original no longer matches its verified checksum.");
    // The full ancestry must be present: never rebuild from a partial list.
    if ((claim.basePatches ?? []).length !== (claim.baseDepth ?? 0))
      return await fail("base_unreconstructable", "The edit history for this scene is incomplete. Nothing was charged.");
    const width = source.width, height = source.height;
    const rgb = await decodeRgb(original, width, height);
    for (const base of claim.basePatches ?? []) {
      if (base.equirectWidth !== width || base.equirectHeight !== height) return await fail("base_mismatch", "An earlier result does not match this original.");
      const tile = await sharp(await deps.service.download(base.patchPath, PATCH_LIMIT)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      if (tile.info.width !== base.patchWidth || tile.info.height !== base.patchHeight || tile.info.channels !== 4)
        return await fail("base_mismatch", "An earlier result's patch is damaged.");
      applyPatch(rgb, width, height, { x: base.patchX, y: base.patchY, width: base.patchWidth, height: base.patchHeight, rgba: tile.data });
    }
    const size = job.output_px;
    const crop = perspective(rgb, width, height, 3, camera, size);
    const toPng = (data: Uint8Array | Uint8ClampedArray, s: number) => sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width: s, height: s, channels: 3 } }).png().toBuffer();
    const images: { role: "target" | "guide" | "reference"; png: Buffer }[] = [
      { role: "target", png: await toPng(crop, size) },
      { role: "guide", png: await toPng(guideImage(crop, size, 3, mask), size) },
    ];
    for (const ref of claim.references ?? [])
      images.push({ role: "reference", png: await sharp(await deps.service.download(ref.viewerPath, SOURCE_LIMIT)).resize({ width: 2048, withoutEnlargement: true }).png().toBuffer() });

    // ---- Last checkpoint, then the possibly billable call ----------------
    const gate = await call<{ dispatch: boolean; job: { error_code?: string } }>("ai_mark_dispatched", { p_lease_seconds: DISPATCH_LEASE_SECONDS });
    if (!gate.dispatch) return { status: "refused", jobId: job.id, reason: gate.job.error_code ?? "not_dispatched" };
    dispatched = true;
    let result;
    try {
      result = await provider.generate({
        model: job.model,
        resolution: job.resolution,
        outputPx: size,
        prompt: buildPrompt(job.kind, job.prompt, images.length - 2),
        images,
        signal: AbortSignal.timeout(deps.providerTimeoutMs ?? 200_000),
      });
    } catch (error) {
      if (error instanceof ProviderError) {
        actualUsd = error.notBilled ? (error.actualUsd ?? 0) : error.actualUsd;
        return await fail(error.code, error.message);
      }
      throw error;
    }
    actualUsd = result.actualUsd;

    // ---- Discard cancelled or no-longer-authorized work before storing ----
    const status = await call<{ cancel_requested: boolean; status: string; authorized: boolean }>("ai_job_status", {});
    if (status.cancel_requested || (status.status !== "dispatched" && !(status.status === "failed" && (status as { error_code?: string }).error_code === "lease_expired_after_dispatch")) || !status.authorized) {
      // Records the charge and the outcome; stores no output.
      const closed = await call<{ job: { status: string; error_code?: string; cost_status: "released" | "unknown" | "actual" } }>(
        "ai_complete_job", { p_output: null, p_actual_usd: actualUsd, p_provider_request_id: result.requestId });
      return closed.job.status === "cancelled"
        ? { status: "cancelled", jobId: job.id }
        : { status: "failed", jobId: job.id, code: closed.job.error_code ?? "not_stored", costStatus: closed.job.cost_status };
    }

    // ---- Validate, blend through the feathered mask, store ---------------
    await stage("validating");
    const output = await validateGeneratedImage(result.bytes, size);
    await stage("blending");
    const patch = buildPatch(width, height, camera, output.rgb, output.width, 3, mask);
    if (patch.touched === 0) return await fail("empty_patch", "The selection did not map onto the panorama.");
    applyPatch(rgb, width, height, patch);
    const patchPng = await sharp(Buffer.from(patch.rgba.buffer, patch.rgba.byteOffset, patch.rgba.byteLength), { raw: { width: patch.width, height: patch.height, channels: 4 } })
      .png({ compressionLevel: 9 }).toBuffer();
    if (patchPng.length > PATCH_LIMIT) return await fail("patch_too_large", "The edited area is too large to store losslessly. Select a smaller area.");
    // Viewing derivative: existing rule (≤ 4096 wide, JPEG q92 4:4:4, never enlarged).
    const viewer = await sharp(rgb, { raw: { width, height, channels: 3 }, limitInputPixels: 80_000_000 })
      .resize({ width: Math.min(width, 4096), withoutEnlargement: true })
      .jpeg({ quality: 92, chromaSubsampling: "4:4:4" }).toBuffer();
    const prefix = `${job.tenant_id}/${job.space_id}/ai/${job.id}/`;
    const masterPath = `${prefix}master.${output.extension}`;
    await deps.service.upload(masterPath, result.bytes, output.contentType);
    await deps.service.upload(`${prefix}patch.png`, patchPng, "image/png");
    await deps.service.upload(`${prefix}viewer.jpg`, viewer, "image/jpeg");
    const done = await call<{ stored: boolean; output?: { id: string }; job: { status: string } }>("ai_complete_job", {
      p_output: {
        masterPath, masterSha256: output.sha256, masterContentType: output.contentType,
        masterWidth: output.width, masterHeight: output.height,
        patchPath: `${prefix}patch.png`, patchX: patch.x, patchY: patch.y, patchWidth: patch.width, patchHeight: patch.height,
        viewerPath: `${prefix}viewer.jpg`, equirectWidth: width, equirectHeight: height,
        sourcePxPerDegree: Number(equirectPixelsPerDegree(width).toFixed(3)),
        patchPxPerDegree: Number(cropPixelsPerDegree(output.width, camera.fov).toFixed(3)),
      },
      p_actual_usd: actualUsd,
      p_provider_request_id: result.requestId,
    });
    if (!done.stored) return { status: done.job.status === "cancelled" ? "cancelled" : "refused", jobId: job.id, reason: done.job.status } as ExecutorOutcome;
    return { status: "succeeded", jobId: job.id, outputId: done.output!.id };
  } catch (error) {
    // Ownership moved to another claim: make no further changes at all.
    if (isClaimLost(error)) return { status: "lost", jobId: job.id };
    const code = error instanceof OutputError || error instanceof ServiceError ? error.code : "executor_error";
    const message = error instanceof OutputError ? error.message
      : error instanceof Error && error.name === "MaskError" ? error.message
      : dispatched ? "Generation failed after the request was sent. The provider may have charged." : "Preparation failed. Nothing was charged.";
    try {
      return await fail(code.replace(/[^a-z_]/g, "_").slice(0, 60) || "executor_error", message);
    } catch (failError) {
      if (isClaimLost(failError)) return { status: "lost", jobId: job.id };
      // The lease will expire and the next claim records the outcome honestly.
      return { status: "failed", jobId: job.id, code, costStatus: dispatched ? "unknown" : "released" };
    }
  }
}

import { createHash } from "node:crypto";
import sharp from "sharp";
import type { ProviderMode } from "./config.server";

// Server-only image providers. The executor sends exactly these inputs and
// never fetches a caller-supplied URL. Keys are never logged or returned.

export interface ProviderImage {
  role: "target" | "guide" | "reference";
  png: Buffer;
}

export interface GenerateRequest {
  model: string;
  resolution: "1K" | "2K" | "4K";
  outputPx: number;
  prompt: string;
  images: ProviderImage[];
  signal?: AbortSignal;
}

export interface GenerateResult {
  bytes: Buffer;
  /** Provider-declared type; the executor verifies the real bytes regardless. */
  declaredType: string | null;
  /** Provider-reported charge in USD, or null when not reported. */
  actualUsd: number | null;
  requestId: string | null;
}

export class ProviderError extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** True only when the provider documents that nothing was billed. */
    readonly notBilled: boolean,
    readonly actualUsd: number | null = null,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export interface ImageProvider {
  readonly id: "mock" | "openrouter";
  generate(request: GenerateRequest): Promise<GenerateResult>;
}

/** Test provider: a deterministic tinted copy of the target. No network, no cost. */
export const mockProvider: ImageProvider = {
  id: "mock",
  async generate(request) {
    const target = request.images.find((i) => i.role === "target");
    if (!target) throw new ProviderError("invalid_request", "Missing target image.", true, 0);
    const bytes = await sharp(target.png)
      .resize(request.outputPx, request.outputPx, { fit: "fill" })
      .tint({ r: 255, g: 170, b: 90 })
      .png()
      .toBuffer();
    return { bytes, declaredType: "image/png", actualUsd: 0, requestId: "mock-" + createHash("sha256").update(bytes).digest("hex").slice(0, 16) };
  },
};

export const OPENROUTER_IMAGES_URL = "https://openrouter.ai/api/v1/images";
const MAX_RESPONSE_BYTES = 120 * 1024 * 1024;

async function readLimited(response: Response): Promise<string> {
  if (!response.body) return "";
  if (Number(response.headers.get("content-length")) > MAX_RESPONSE_BYTES) {
    await response.body.cancel();
    throw new ProviderError("response_too_large", "The provider response was too large.", false);
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new ProviderError("response_too_large", "The provider response was too large.", false);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * OpenRouter Images API (POST /api/v1/images): model, prompt,
 * input_references as base64 data URLs, resolution tier, aspect ratio.
 * Response data[].b64_json, media_type, usage.cost (USD) when reported.
 */
export function openRouterProvider(apiKey: string, transport: typeof fetch = fetch): ImageProvider {
  return {
    id: "openrouter",
    async generate(request) {
      let response: Response;
      try {
        response = await transport(OPENROUTER_IMAGES_URL, {
          method: "POST",
          headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json", "x-title": "OpenView operator editor" },
          body: JSON.stringify({
            model: request.model,
            prompt: request.prompt,
            input_references: request.images.map((image) => ({
              type: "image_url",
              image_url: { url: "data:image/png;base64," + image.png.toString("base64") },
            })),
            resolution: request.resolution,
            aspect_ratio: "1:1",
            n: 1,
          }),
          redirect: "error",
          cache: "no-store",
          signal: request.signal,
        });
      } catch {
        // The request may have reached the provider; it may still render and bill.
        throw new ProviderError("provider_unreachable", "The AI provider did not respond. It may still have charged.", false);
      }
      const text = await readLimited(response);
      let data: Record<string, unknown> | null = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      const usage = data?.usage as { cost?: unknown } | undefined;
      const cost = typeof usage?.cost === "number" && Number.isFinite(usage.cost) && usage.cost >= 0 ? usage.cost : null;
      if (!response.ok) {
        // OpenRouter documents that failed generations are not billed. A
        // client-side rejection (4xx) never produced an image; 5xx and
        // incomplete generations remain possibly billed until reconciled.
        const rejected = response.status >= 400 && response.status < 500;
        const code = response.status === 402 ? "provider_credit" : response.status === 429 ? "provider_rate_limited"
          : rejected ? "provider_rejected" : "provider_failed";
        throw new ProviderError(code, `The AI provider returned ${response.status}.`, rejected, rejected ? (cost ?? 0) : cost);
      }
      const first = Array.isArray(data?.data) ? (data!.data as Record<string, unknown>[])[0] : undefined;
      const b64 = typeof first?.b64_json === "string" ? first.b64_json : null;
      if (!b64 || !/^[A-Za-z0-9+/=\s]+$/.test(b64))
        throw new ProviderError("invalid_output", "The AI provider returned no image.", false, cost);
      return {
        bytes: Buffer.from(b64, "base64"),
        declaredType: typeof first?.media_type === "string" ? first.media_type : null,
        actualUsd: cost,
        requestId: typeof data?.id === "string" ? data.id.slice(0, 200) : null,
      };
    },
  };
}

export function providerFor(mode: ProviderMode, openRouterKey: string | null, jobProvider: string): ImageProvider | null {
  if (mode === "disabled") return null;
  if (jobProvider === "mock") return mockProvider;
  if (jobProvider === "openrouter" && mode === "openrouter" && openRouterKey) return openRouterProvider(openRouterKey);
  return null;
}

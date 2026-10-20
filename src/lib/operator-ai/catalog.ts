// Display mirror of app_private.ai_models (supabase/migrations/
// 20261020000000_operator_ai.sql). The database copy is authoritative for
// reservations; catalog.test.ts fails if the two disagree.
//
// Verified October 19, 2026 from primary sources:
// - OpenRouter image endpoint records, https://openrouter.ai/api/v1/images/models/<id>/endpoints
//   (Google: maximum output_image token price; Seedream: $0.018/output image,
//   free input images, 1K/2K and 1:1 supported; reserve adds $0.03 headroom).
// - Google Gemini API pricing, https://ai.google.dev/gemini-api/docs/pricing
//   (tokens and pixels per 1:1 output image at each resolution tier).
// Re-verify before enabling a model; prices and endpoints change.

export type Resolution = "1K" | "2K" | "4K";
export type ProviderId = "mock" | "openrouter";

export interface CatalogEntry {
  provider: ProviderId;
  model: string;
  label: string;
  resolution: Resolution;
  /** Native square output edge in pixels (1:1). */
  outputPx: number;
  estimateUsd: number;
  reserveUsd: number;
  notes: string;
}

const pro = "Nano Banana Pro (Gemini 3 Pro Image). Up to 14 reference images on OpenRouter; outputs carry a SynthID watermark.";
const flash = "Nano Banana 2 (Gemini 3.1 Flash Image). Up to 14 reference images; SynthID watermark.";
const seedream = "Seedream 5.0 Flash. Up to 14 references; 1K/2K only. Verified OpenRouter price $0.018/image, free image inputs; reservation includes a conservative $0.03 allowance.";
const flash21 = "Nano Banana 2.1 (Flash tier, released Oct 2026). Up to 14 reference images; SynthID watermark.";

export const catalog: CatalogEntry[] = [
  { provider: "mock", model: "openview-mock-tint", label: "Mock (no AI, test only)", resolution: "1K", outputPx: 1024, estimateUsd: 0, reserveUsd: 0, notes: "Deterministic tinted copy of the selection. Never publishable." },
  { provider: "openrouter", model: "google/gemini-3-pro-image", label: "Gemini 3 Pro Image", resolution: "1K", outputPx: 1024, estimateUsd: 0.1344, reserveUsd: 0.1644, notes: pro },
  { provider: "openrouter", model: "google/gemini-3-pro-image", label: "Gemini 3 Pro Image", resolution: "2K", outputPx: 2048, estimateUsd: 0.1344, reserveUsd: 0.1644, notes: pro },
  { provider: "openrouter", model: "google/gemini-3-pro-image", label: "Gemini 3 Pro Image", resolution: "4K", outputPx: 4096, estimateUsd: 0.24, reserveUsd: 0.27, notes: pro },
  { provider: "openrouter", model: "google/gemini-3.1-flash-image", label: "Gemini 3.1 Flash Image", resolution: "1K", outputPx: 1024, estimateUsd: 0.07392, reserveUsd: 0.10392, notes: flash },
  { provider: "openrouter", model: "google/gemini-3.1-flash-image", label: "Gemini 3.1 Flash Image", resolution: "2K", outputPx: 2048, estimateUsd: 0.11088, reserveUsd: 0.14088, notes: flash },
  { provider: "openrouter", model: "google/gemini-3.1-flash-image", label: "Gemini 3.1 Flash Image", resolution: "4K", outputPx: 4096, estimateUsd: 0.16632, reserveUsd: 0.19632, notes: flash },
  { provider: "openrouter", model: "google/gemini-nano-banana-2.1", label: "Nano Banana 2.1", resolution: "1K", outputPx: 1024, estimateUsd: 0.0336, reserveUsd: 0.0636, notes: flash21 },
  { provider: "openrouter", model: "google/gemini-nano-banana-2.1", label: "Nano Banana 2.1", resolution: "2K", outputPx: 2048, estimateUsd: 0.0504, reserveUsd: 0.0804, notes: flash21 },
  { provider: "openrouter", model: "google/gemini-nano-banana-2.1", label: "Nano Banana 2.1", resolution: "4K", outputPx: 4096, estimateUsd: 0.1134, reserveUsd: 0.1434, notes: flash21 },
  { provider: "openrouter", model: "bytedance-seed/seedream-5-0-flash", label: "Seedream 5.0 Flash", resolution: "1K", outputPx: 1024, estimateUsd: 0.018, reserveUsd: 0.048, notes: seedream },
  { provider: "openrouter", model: "bytedance-seed/seedream-5-0-flash", label: "Seedream 5.0 Flash", resolution: "2K", outputPx: 2048, estimateUsd: 0.018, reserveUsd: 0.048, notes: seedream },
];

/** Listed by the provider but not reservable: no documented per-image token count. */
export const unavailableModels = [
  { model: "openai/gpt-image-2", reason: "OpenRouter prices output per token but documents no tokens per image for each quality level, so a hard budget reservation cannot be computed." },
];

export function findModel(provider: string, model: string, resolution: string): CatalogEntry | null {
  return catalog.find((m) => m.provider === provider && m.model === model && m.resolution === resolution) ?? null;
}

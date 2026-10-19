// Browser client for /api/operator/ai. Errors carry the server's message;
// nothing here pretends a failed request succeeded.

export interface CatalogEntry {
  provider: "mock" | "openrouter";
  model: string;
  label: string;
  resolution: "1K" | "2K" | "4K";
  outputPx: number;
  estimateUsd: number;
  reserveUsd: number;
  notes: string;
}

export interface Job {
  id: string;
  variation_id: string;
  scene_id: string;
  kind: "edit" | "remove";
  prompt: string;
  provider: string;
  model: string;
  resolution: string;
  output_px: number;
  status: "queued" | "claimed" | "dispatched" | "succeeded" | "failed" | "cancelled";
  stage: "queued" | "preparing" | "generating" | "blending" | "validating" | "stored" | "failed" | "cancelled";
  stage_at: string;
  created_at: string;
  cancel_requested: boolean;
  error_code: string | null;
  error_message: string | null;
  estimated_usd: number;
  reserved_usd: number;
  actual_usd: number | null;
  cost_status: "reserved" | "actual" | "unknown" | "released";
  output_id: string | null;
  base_output_id: string | null;
}

export interface Output {
  id: string;
  job_id: string;
  variation_id: string;
  scene_id: string;
  base_output_id: string | null;
  master_width: number;
  master_height: number;
  master_content_type: string;
  equirect_width: number;
  equirect_height: number;
  source_px_per_degree: number;
  patch_px_per_degree: number;
  below_target: boolean;
  below_source_density: boolean;
  is_mock: boolean;
  model: string;
  created_at: string;
  qualityAccepted: boolean;
}

export interface Variation {
  id: string;
  name: string;
  status: "draft" | "approved" | "published";
  revision: number;
  approvedRevision: number | null;
  baseTourRevision: number;
  scenes: Record<string, string>;
  document: { scenes: Scene[] };
}

export interface Scene {
  id: string;
  name: string;
  originalFilename: string;
  order: number;
  assetId: string;
}

export interface EditorData {
  state: {
    tenantId: string;
    canGenerate: boolean;
    canPublish: boolean;
    budget: { monthlyLimitUsd: number; perJobLimitUsd: number; maxConcurrent: number; committedUsd: number; activeJobs: number } | null;
    variations: Variation[];
    outputs: Output[];
    jobs: Job[];
  };
  tour: { revision: number; document: { scenes: Scene[] }; assets: { id: string; width: number; height: number; original_filename: string }[] };
  viewerUrls: Record<string, string | null>;
  outputUrls: Record<string, string | null>;
  availability: { canQueue: boolean; message: string; provider: string; scheduler: string | null };
  catalog: CatalogEntry[];
  unavailableModels: { model: string; reason: string }[];
}

export class ApiError extends Error {}

async function request<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/operator/ai/${path}`, {
      method: init?.method ?? "GET",
      headers: init?.body === undefined ? undefined : { "content-type": "application/json" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("The connection failed. Nothing was confirmed; try again.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(data?.error?.message ?? `Request failed (${response.status}). Nothing was confirmed.`);
  return data as T;
}

export const aiApi = {
  load: (spaceId: string) => request<EditorData>(`spaces/${spaceId}`),
  createVariation: (spaceId: string, name: string, expectedTourRevision: number) =>
    request<{ id: string }>(`spaces/${spaceId}/variations`, { method: "POST", body: { name, expectedTourRevision } }),
  createJob: (body: Record<string, unknown>) => request<Job & { duplicate: boolean }>("jobs", { method: "POST", body }),
  cancelJob: (jobId: string) => request<Job>(`jobs/${jobId}/cancel`, { method: "POST", body: {} }),
  apply: (variationId: string, outputId: string, expectedRevision: number) =>
    request(`variations/${variationId}/apply`, { method: "POST", body: { outputId, expectedRevision } }),
  acceptQuality: (outputId: string, note: string) => request(`outputs/${outputId}/accept-quality`, { method: "POST", body: { note } }),
  publish: (variationId: string, expectedRevision: number) =>
    request(`variations/${variationId}/publish`, { method: "POST", body: { expectedRevision } }),
};

export function newRequestKey(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

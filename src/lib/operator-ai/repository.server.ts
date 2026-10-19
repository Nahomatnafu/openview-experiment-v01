import type { SupabaseClient } from "@supabase/supabase-js";
import type { VerifiedRequestSession } from "../platform/session-contract";
import { createUserJwtClient } from "../supabase/clients";
import type { SupabaseConfig } from "../supabase/config";
import { BUCKET } from "./service.server";

// Operator/reviewer data access. Every call runs as the verified caller's JWT,
// so the database's permission checks (ai.generate, review.approve,
// release.publish, space access) decide. No service credential here.

export class AiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = "AiError";
  }
}

interface PostgrestError {
  code?: string;
  message?: string;
}

/** Database exception texts are written for people and contain no secrets. */
export function mapDatabaseError(error: PostgrestError): AiError {
  const code = error.code ?? "";
  const message = (error.message ?? "").slice(0, 300);
  if (code === "42501") return new AiError(403, "not_allowed", "You do not have AI access to this space.");
  if (code === "PT409") return new AiError(409, "conflict", message || "This changed; reload before continuing.");
  if (code === "54000") return new AiError(409, "limit", message || "An AI limit was reached.");
  if (code === "22023" || code.startsWith("22")) return new AiError(400, "invalid", message || "Invalid request.");
  if (code === "PGRST301" || code === "PGRST303") return new AiError(401, "unauthenticated", "Sign in again.");
  return new AiError(503, "unavailable", "The AI service could not complete this request. Nothing was confirmed.");
}

export class AiRepository {
  private readonly client: SupabaseClient;

  constructor(readonly session: VerifiedRequestSession, private readonly config: SupabaseConfig) {
    if (typeof window !== "undefined") throw new Error("AI repository is server-only.");
    this.client = createUserJwtClient(config, session.accessToken);
  }

  async call<T>(name: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.client.rpc(name, args);
    if (error) throw mapDatabaseError(error);
    return data as T;
  }

  async spaceState(spaceId: string) {
    return this.call<Record<string, unknown>>("ai_space_state", { p_space: spaceId });
  }

  /** Current saved tour scenes with their verified viewer image paths (RLS-filtered). */
  async tour(spaceId: string) {
    const { data: tour, error } = await this.client.from("space_tours").select("revision, document").eq("space_id", spaceId).maybeSingle();
    if (error) throw mapDatabaseError(error);
    const { data: assets, error: assetError } = await this.client
      .from("space_assets").select("id, original_filename, width, height, viewer_path, status")
      .eq("space_id", spaceId).eq("status", "ready");
    if (assetError) throw mapDatabaseError(assetError);
    return { revision: (tour?.revision as number | undefined) ?? 0, document: tour?.document ?? { scenes: [], connections: [] }, assets: assets ?? [] };
  }

  /** Short-lived private link; Storage RLS checks the caller's media.read. */
  async signedUrl(path: string): Promise<string | null> {
    const { data, error } = await this.client.storage.from(BUCKET).createSignedUrl(path, 300);
    if (error || !data?.signedUrl) return null;
    const url = new URL(data.signedUrl);
    // Only links to this project's Storage are returned to the browser.
    return url.origin === new URL(this.config.url).origin ? url.toString() : null;
  }
}

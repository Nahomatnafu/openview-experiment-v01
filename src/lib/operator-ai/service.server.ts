// Narrow service-role client for the AI executor: the ai_* executor RPCs and
// private tenant-media object reads/writes. Every RPC rechecks the requesting
// operator in the database; this credential never stands in for that check.

export const BUCKET = "tenant-media";

export class ServiceError extends Error {
  constructor(readonly code: string, message: string, readonly status = 0) {
    super(message);
    this.name = "ServiceError";
  }
}

export interface ServiceConfig {
  url: string;
  serviceKey: string;
  fetch?: typeof fetch;
}

function encodePath(path: string): string {
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[A-Za-z0-9/._-]+$/.test(path) || path.split("/").some((p) => p === ".." || p === "."))
    throw new ServiceError("invalid_path", "Invalid storage path.");
  return path.split("/").map(encodeURIComponent).join("/");
}

export class ServiceClient {
  private readonly base: string;
  private readonly transport: typeof fetch;

  constructor(private readonly config: ServiceConfig) {
    if (typeof window !== "undefined") throw new Error("Service client is server-only.");
    const url = new URL(config.url);
    const local = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) || url.username || url.password || url.pathname !== "/")
      throw new ServiceError("configuration", "Storage is not configured.");
    if (!config.serviceKey) throw new ServiceError("configuration", "Storage is not configured.");
    this.base = url.origin;
    this.transport = config.fetch ?? ((input, init) => fetch(input, init));
  }

  private headers(extra: Record<string, string> = {}) {
    return { apikey: this.config.serviceKey, authorization: `Bearer ${this.config.serviceKey}`, ...extra };
  }

  async rpc<T = unknown>(name: string, args: Record<string, unknown>): Promise<T> {
    if (!/^ai_[a-z_]+$/.test(name)) throw new ServiceError("invalid_rpc", "Only AI executor functions are callable.");
    const response = await this.transport(`${this.base}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: this.headers({ "content-type": "application/json" }),
      body: JSON.stringify(args),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const code = String((data as { code?: unknown } | null)?.code ?? "");
      throw new ServiceError(code || "rpc_failed", `Database call ${name} failed.`, response.status);
    }
    return data as T;
  }

  async download(path: string, limit: number): Promise<Buffer> {
    const response = await this.transport(`${this.base}/storage/v1/object/authenticated/${BUCKET}/${encodePath(path)}`, {
      headers: this.headers(),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok || !response.body) throw new ServiceError("source_unavailable", "A stored image is unavailable.", response.status);
    if (Number(response.headers.get("content-length")) > limit) {
      await response.body.cancel();
      throw new ServiceError("source_too_large", "A stored image exceeds its limit.");
    }
    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > limit) {
        await reader.cancel();
        throw new ServiceError("source_too_large", "A stored image exceeds its limit.");
      }
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, total);
  }

  /** Immutable write: never overwrites an existing object. */
  async upload(path: string, bytes: Buffer, contentType: string): Promise<void> {
    const response = await this.transport(`${this.base}/storage/v1/object/${BUCKET}/${encodePath(path)}`, {
      method: "POST",
      headers: this.headers({ "content-type": contentType, "x-upsert": "false", "cache-control": "max-age=60" }),
      body: new Blob([new Uint8Array(bytes)], { type: contentType }),
      redirect: "error",
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) throw new ServiceError(response.status === 409 ? "storage_conflict" : "storage_failed", "The result could not be stored.", response.status);
  }
}

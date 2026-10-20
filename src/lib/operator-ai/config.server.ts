// Server-only configuration for operator AI. Nothing here is sent to the
// browser except the explanatory availability object.

export type ProviderMode = "mock" | "openrouter" | "disabled";
export const schedulers = ["vercel-cron", "supabase-cron", "qstash", "manual"] as const;
export type Scheduler = (typeof schedulers)[number];

export interface AiServerConfig {
  provider: ProviderMode;
  openRouterKey: string | null;
  executorSecret: string | null;
  scheduler: Scheduler | null;
  serviceKey: string | null;
}

export interface Availability {
  provider: ProviderMode;
  scheduler: Scheduler | null;
  canQueue: boolean;
  /** Plain-English reason generation is unavailable, or a caveat. */
  message: string;
}

export function readAiConfig(env: Record<string, string | undefined> = process.env): AiServerConfig {
  if (typeof window !== "undefined") throw new Error("AI configuration is server-only.");
  const provider = env.OPENVIEW_AI_PROVIDER ?? "mock";
  const scheduler = env.OPENVIEW_AI_SCHEDULER;
  const secret = env.OPENVIEW_AI_EXECUTOR_SECRET;
  return {
    provider: provider === "openrouter" || provider === "disabled" ? provider : "mock",
    openRouterKey: env.OPENROUTER_API_KEY || null,
    // A short secret is treated as absent.
    executorSecret: secret && secret.length >= 32 ? secret : null,
    scheduler: (schedulers as readonly string[]).includes(scheduler ?? "") ? (scheduler as Scheduler) : null,
    serviceKey: env.SUPABASE_SECRET_KEY || null,
  };
}

export function availability(config: AiServerConfig): Availability {
  const base = { provider: config.provider, scheduler: config.scheduler };
  if (config.provider === "disabled")
    return { ...base, canQueue: false, message: "AI generation is disabled on this server." };
  if (config.provider === "openrouter" && !config.openRouterKey)
    return { ...base, canQueue: false, message: "The AI provider is not configured on this server." };
  if (!config.executorSecret || !config.scheduler || !config.serviceKey)
    return {
      ...base,
      canQueue: false,
      message:
        "Generation is unavailable: no durable background executor is configured. Jobs must not run inside a web request, so nothing will be queued until a scheduler and executor are set up.",
    };
  if (config.scheduler === "manual")
    return { ...base, canQueue: true, message: "Manual executor: queued jobs run only when someone invokes the executor endpoint (development only)." };
  return { ...base, canQueue: true, message: config.provider === "mock" ? "Mock provider: results are test images and can never be published." : "" };
}

/** Constant-time bearer check for the executor endpoint. */
export function executorAuthorized(header: string | null, secret: string | null): boolean {
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const given = new TextEncoder().encode(header.slice(7));
  const expected = new TextEncoder().encode(secret);
  let diff = given.length ^ expected.length;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ (given[i] ?? 0);
  return diff === 0;
}

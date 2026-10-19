import { getVerifiedRequestSession } from "@/lib/auth/request-session";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { readAiConfig } from "@/lib/operator-ai/config.server";
import { runExecutorOnce } from "@/lib/operator-ai/executor.server";
import { createAiHandler } from "@/lib/operator-ai/http.server";
import { providerFor } from "@/lib/operator-ai/providers.server";
import { ServiceClient } from "@/lib/operator-ai/service.server";

export const runtime = "nodejs";
// The executor processes at most one job per invocation within this limit;
// the provider call is aborted earlier (see executor.server.ts).
export const maxDuration = 300;

function handle(request: Request) {
  const supabase = getSupabaseConfig();
  const ai = readAiConfig();
  const runExecutor =
    supabase && ai.serviceKey && ai.executorSecret
      ? (jobId: string | null) =>
          runExecutorOnce(
            {
              service: new ServiceClient({ url: supabase.url, serviceKey: ai.serviceKey! }),
              provider: (jobProvider) => providerFor(ai.provider, ai.openRouterKey, jobProvider),
            },
            jobId,
          )
      : undefined;
  return createAiHandler({ getSession: getVerifiedRequestSession, supabase, ai, runExecutor })(request);
}

export { handle as GET, handle as POST };

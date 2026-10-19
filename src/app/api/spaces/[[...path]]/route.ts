import { getVerifiedRequestSession } from '@/lib/auth/request-session';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { createCloudHandler } from '@/lib/cloud/http.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function handle(request: Request) {
    const config = getSupabaseConfig();
    return createCloudHandler({
        getSession: getVerifiedRequestSession,
        config: { url: config?.url ?? '', publishableKey: config?.publishableKey ?? '', serviceKey: process.env.SUPABASE_SECRET_KEY },
    })(request);
}
export { handle as GET, handle as POST, handle as PUT };

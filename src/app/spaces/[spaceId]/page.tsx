import { notFound } from 'next/navigation';
import { requireIdentity } from '@/lib/auth/page';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { requireUuid } from '@/lib/cloud/contracts';
import { CloudWorkspace } from '@/components/CloudWorkspace';

export default async function SpacePage({ params }: { params: Promise<{ spaceId: string }> }) {
    const { spaceId } = await params;
    await requireIdentity('/spaces/' + encodeURIComponent(spaceId));
    try { requireUuid(spaceId); } catch { notFound(); }
    const config = getSupabaseConfig()!;
    // Only browser-safe configuration crosses this boundary, never identity/JWT.
    return <CloudWorkspace spaceId={spaceId} storageUrl={config.url} publishableKey={config.publishableKey} />;
}

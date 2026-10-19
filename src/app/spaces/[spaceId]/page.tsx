import { notFound } from 'next/navigation';
import { requireIdentity } from '@/lib/auth/page';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { requireUuid } from '@/lib/cloud/contracts';
import { CloudWorkspace } from '@/components/CloudWorkspace';

export default async function SpacePage({ params, searchParams }: { params: Promise<{ spaceId: string }>; searchParams: Promise<{ sceneId?: string }> }) {
    const { spaceId } = await params;
    await requireIdentity('/spaces/' + encodeURIComponent(spaceId));
    try { requireUuid(spaceId); } catch { notFound(); }
    const config = getSupabaseConfig()!;
    // Only browser-safe configuration crosses this boundary, never identity/JWT.
    const query = await searchParams;
    let sceneId = '';
    try { if (query.sceneId) sceneId = requireUuid(query.sceneId); } catch { /* Unknown scene inputs fall back to the first authorized image. */ }
    return <CloudWorkspace spaceId={spaceId} storageUrl={config.url} publishableKey={config.publishableKey} initialSceneId={sceneId} />;
}

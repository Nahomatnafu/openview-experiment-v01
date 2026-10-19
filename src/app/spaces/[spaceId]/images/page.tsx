import { notFound } from 'next/navigation';
import { requireIdentity } from '@/lib/auth/page';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { requireUuid } from '@/lib/cloud/contracts';
import { CloudWorkspace } from '@/components/CloudWorkspace';

export default async function ImagesPage({ params }: { params: Promise<{ spaceId: string }> }) {
    const { spaceId } = await params;
    await requireIdentity('/spaces/' + encodeURIComponent(spaceId) + '/images');
    try { requireUuid(spaceId); } catch { notFound(); }
    const config = getSupabaseConfig()!;
    return <CloudWorkspace spaceId={spaceId} storageUrl={config.url} publishableKey={config.publishableKey} mode="images" />;
}

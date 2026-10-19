import Link from 'next/link';
import { requireIdentity } from '@/lib/auth/page';
import { listMemberships } from '@/lib/auth/account-data';
import { AuthShell, Notice, SignOutButton } from '@/lib/auth/ui/AuthShell';
import { getSupabaseConfig } from '@/lib/supabase/config';
import { CloudRepository } from '@/lib/cloud/repository.server';
import { SpaceDirectory } from '@/components/SpaceDirectory';

export default async function SpacesPage() {
    const identity = await requireIdentity('/spaces');
    const config = getSupabaseConfig()!;
    let result: { spaces: Awaited<ReturnType<CloudRepository['listSpaces']>>; memberships: Awaited<ReturnType<typeof listMemberships>> } | null = null;
    try {
        const [spaces, memberships] = await Promise.all([
            new CloudRepository(identity, config).listSpaces(),
            listMemberships(config, identity),
        ]);
        result = { spaces, memberships };
    } catch { /* A failed provider read is shown as a failure, never an empty account. */ }
    return <AuthShell title="Your spaces" lead="Private tours saved to your client account.">
        {result ? <SpaceDirectory initialSpaces={result.spaces} accounts={result.memberships.filter(m => m.role === 'owner')} /> :
            <Notice tone="error" text="Your spaces could not be loaded. Reload to retry." />}
        <p><Link href="/account">Your account</Link></p><SignOutButton />
    </AuthShell>;
}

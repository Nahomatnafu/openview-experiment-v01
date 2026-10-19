'use client';
import Link from 'next/link';
import { useState } from 'react';

interface Space { id: string; name: string; tenant_id: string }
export function SpaceDirectory({ initialSpaces, accounts }: {
    initialSpaces: Space[];
    accounts: { tenantId: string; tenantName: string }[];
}) {
    const [spaces, setSpaces] = useState(initialSpaces);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    async function create(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget, data = new FormData(form);
        setBusy(true); setError('');
        try {
            const response = await fetch('/api/spaces', {
                method: 'POST', credentials: 'same-origin', cache: 'no-store',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ tenantId: data.get('tenantId'), name: data.get('name') }),
            });
            const result = await response.json();
            if (!response.ok) throw Error(result.error?.message ?? 'Space was not confirmed saved.');
            setSpaces(current => [...current, result]); form.reset();
        } catch (e) { setError(e instanceof Error ? e.message : 'Space was not confirmed saved.'); }
        finally { setBusy(false); }
    }
    return <div>
        {error && <p role="alert">{error}</p>}
        <ul style={{ padding: 0, listStyle: 'none', display: 'grid', gap: 16, margin: '24px 0' }}>
            {spaces.map(space => <li key={space.id}><Link href={'/spaces/' + space.id}>{space.name} →</Link></li>)}
        </ul>
        {!spaces.length && <p>No spaces yet. Your account owner can create one.</p>}
        {accounts.length > 0 && <form onSubmit={create} style={{ margin: '24px 0' }}>
            <h2>Create a space</h2>
            <label htmlFor="client-account">Client account</label>
            <select id="client-account" name="tenantId" disabled={busy}>{accounts.map(a => <option key={a.tenantId} value={a.tenantId}>{a.tenantName}</option>)}</select>
            <label htmlFor="space-name">Space name</label>
            <input id="space-name" name="name" required maxLength={200} disabled={busy} placeholder="Room 101" />
            <button type="submit" disabled={busy} style={{ marginTop: 12 }}>{busy ? 'Creating…' : 'Create space'}</button>
        </form>}
    </div>;
}

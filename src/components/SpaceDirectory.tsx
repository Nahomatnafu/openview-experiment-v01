'use client';
import Link from 'next/link';
import { useState } from 'react';
import styles from './SpaceDirectory.module.css';

interface Space { id: string; name: string; tenant_id: string }
export function SpaceDirectory({ initialSpaces, accounts }: {
    initialSpaces: Space[];
    accounts: { tenantId: string; tenantName: string }[];
}) {
    const [spaces, setSpaces] = useState(initialSpaces);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [creating, setCreating] = useState(initialSpaces.length === 0);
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
            setSpaces(current => [...current, result]); form.reset(); setCreating(false);
        } catch (e) { setError(e instanceof Error ? e.message : 'Space was not confirmed saved.'); }
        finally { setBusy(false); }
    }
    return <div className={styles.directory}>
        {error && <p role="alert">{error}</p>}
        {spaces.length > 0 && <h2>Your saved tours</h2>}
        <ul className={styles.spaces}>
            {spaces.map(space => <li key={space.id} className={styles.space}>
                <span className={styles.account}>{accounts.find(a => a.tenantId === space.tenant_id)?.tenantName ?? 'Private space'}</span>
                <h3>{space.name}</h3>
                <Link className={styles.openTour} href={'/spaces/' + space.id} aria-label={'Open tour: ' + space.name}>Open tour <span aria-hidden="true">→</span></Link>
            </li>)}
        </ul>
        {!spaces.length && <p>{accounts.length ? 'Create your first space, then add your panorama images.' : 'No spaces yet. Your account owner can create one.'}</p>}
        {accounts.length > 0 && <>
            {spaces.length > 0 && <button className={styles.createToggle} type="button" aria-expanded={creating} aria-controls="create-space-form" onClick={() => setCreating(value => !value)}>
                {creating ? 'Cancel new space' : '+ Create another space'}
            </button>}
            <form id="create-space-form" onSubmit={create} className={styles.createForm} hidden={!creating}>
            <h2>Create a space</h2>
            <label htmlFor="client-account">Client account</label>
            <select id="client-account" name="tenantId" disabled={busy}>{accounts.map(a => <option key={a.tenantId} value={a.tenantId}>{a.tenantName}</option>)}</select>
            <label htmlFor="space-name">Space name</label>
            <input id="space-name" name="name" required maxLength={200} disabled={busy} placeholder="Room 101" />
            <button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create space'}</button>
            </form>
        </>}
    </div>;
}

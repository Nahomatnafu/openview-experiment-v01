'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Viewer } from './Viewer';
import { CloudApi } from '@/lib/cloud/client';
import type { CloudScene, CloudTourDocument, CloudTourSnapshot } from '@/lib/cloud/contracts';
import { DEFAULT_HOTSPOT_SIZE, hotspotSize, nudgePosition, type Connection, type Position } from '@/lib/model';
import './cloud-workspace.css';

interface AssetView { image: string; thumbnail: string; belowTargetResolution: boolean; width: number; height: number }
interface UnlinkedAsset { id: string; original_filename: string; width: number; height: number }
interface LoadedTour extends CloudTourSnapshot {
    space: { id: string; name: string };
    assets: Record<string, AssetView>;
    unlinkedAssets: UnlinkedAsset[];
    permissions: { canUpload: boolean; canEdit: boolean };
    viewLinksExpireAt: number;
}
interface Draft { id?: string; to: string; surface: 'floor' | 'wall'; size: number; position?: Position }
function message(e: unknown) { return e instanceof Error ? e.message : 'The change was not confirmed saved. Retry.'; }

export function CloudWorkspace({ spaceId, storageUrl, publishableKey }: { spaceId: string; storageUrl: string; publishableKey: string }) {
    const api = useMemo(() => new CloudApi(storageUrl, publishableKey), [storageUrl, publishableKey]);
    const [tour, setTour] = useState<LoadedTour | null>(null);
    const [sceneId, setSceneId] = useState('');
    const [error, setError] = useState('');
    const [status, setStatus] = useState('Opening cloud tour…');
    const [busy, setBusy] = useState(false);
    const [panel, setPanel] = useState(true);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [placing, setPlacing] = useState(false);
    const [editing, setEditing] = useState(false);
    const [nameDraft, setNameDraft] = useState<{ id: string; value: string } | null>(null);
    const input = useRef<HTMLInputElement>(null);
    const lock = useRef(false);
    const current = useRef<LoadedTour | null>(null);
    const draftRef = useRef(draft);
    useEffect(() => { draftRef.current = draft; }, [draft]);
    const replaceTour = useCallback((next: LoadedTour) => { current.current = next; setTour(next); }, []);
    const refresh = useCallback(async () => {
        const loaded: LoadedTour = await api.load(spaceId);
        replaceTour(loaded);
        setSceneId(id => loaded.scenes.some(s => s.id === id) ? id : loaded.scenes[0]?.id ?? '');
        return loaded;
    }, [api, spaceId, replaceTour]);

    useEffect(() => {
        let cancelled = false;
        lock.current = false;
        void api.load(spaceId).then((loaded: LoadedTour) => {
            if (cancelled) return;
            if (window.matchMedia('(max-width:760px)').matches) setPanel(false);
            replaceTour(loaded); setSceneId(loaded.scenes[0]?.id ?? '');
            setStatus(loaded.scenes.length ? 'Saved in your account' : 'Add your first panorama');
        }).catch(e => { if (!cancelled) { setError(message(e)); setStatus('Could not open this tour'); } });
        const timer = window.setInterval(() => {
            if (lock.current || !current.current) return;
            void api.load(spaceId).then((loaded: LoadedTour) => {
                if (cancelled) return;
                if (loaded.revision !== current.current?.revision) {
                    // Never discard a user's open edit when another device saves.
                    setError('This tour changed on another device. Reload before saving your next change.');
                    return;
                }
                replaceTour(loaded);
            }).catch(e => { if (!cancelled) setError('Private viewing links could not be refreshed. ' + message(e)); });
        }, 240000);
        const leave = (event: BeforeUnloadEvent) => {
            if (lock.current || draftRef.current) { event.preventDefault(); event.returnValue = ''; }
        };
        window.addEventListener('beforeunload', leave);
        return () => { cancelled = true; clearInterval(timer); window.removeEventListener('beforeunload', leave); };
    }, [api, spaceId, replaceTour]);

    const scenes = tour?.scenes.map(s => ({ ...s, ...tour.assets[s.assetId] })) ?? [];
    const scene = scenes.find(s => s.id === sceneId);
    const index = scenes.findIndex(s => s.id === sceneId);
    const canEdit = tour?.permissions.canEdit === true;
    const canUpload = tour?.permissions.canUpload === true;
    const sceneName = nameDraft?.id === sceneId ? nameDraft.value : scene?.name ?? '';

    function navigate(id: string) {
        if (lock.current || placing) return;
        if (draft && !window.confirm('Discard this unsaved connection edit?')) return;
        setSceneId(id); setDraft(null);
    }
    async function commit(document: CloudTourDocument, done?: () => void) {
        if (lock.current || !current.current) return;
        lock.current = true; setBusy(true); setError(''); setStatus('Saving to your account…');
        let confirmed = false;
        try {
            const saved: CloudTourSnapshot = await api.save(spaceId, current.current.revision, document);
            confirmed = true;
            replaceTour({ ...current.current, ...saved });
            done?.();
            await refresh();
            setStatus('Saved in your account');
        } catch (e) {
            setError((confirmed ? 'The save succeeded, but the updated view could not load. ' : 'Save not confirmed. ') + message(e));
            setStatus(confirmed ? 'Saved · viewing refresh needed' : 'Not saved — retry your change');
        } finally { lock.current = false; setBusy(false); }
    }
    async function upload(files: FileList | null) {
        if (!files?.length || !current.current || lock.current || !canUpload || !canEdit) return;
        lock.current = true; setBusy(true); setError(''); setDraft(null); setPlacing(false);
        const failures: string[] = [];
        let added = 0;
        try {
            for (const [i, file] of Array.from(files).entries()) {
                try {
                    const ready = await api.upload(spaceId, file, stage => {
                        const label = { reserving: 'Preparing', uploading: 'Uploading original', verifying: 'Verifying image', ready: 'Adding to tour' }[stage];
                        setStatus(`${label} ${i + 1}/${files.length} · ${file.name}`);
                    });
                    const latest = current.current!;
                    const nextScene: CloudScene = { id: crypto.randomUUID(), assetId: ready.assetId, originalFilename: file.name, name: file.name, order: latest.scenes.length };
                    const saved = await api.save(spaceId, latest.revision, { scenes: [...latest.scenes, nextScene], connections: latest.connections });
                    replaceTour({ ...latest, ...saved }); added++;
                    if (!latest.scenes.length) setSceneId(nextScene.id);
                } catch (e) {
                    failures.push(file.name + ': ' + message(e));
                    // A conflict or expired session needs a reload, not more uploads.
                    if ((e as { code?: string }).code === 'stale_revision' || (e as { status?: number }).status === 401) break;
                }
            }
            await refresh();
        } catch (e) { failures.push('Viewing refresh: ' + message(e)); }
        finally {
            if (failures.length) setError(failures.join(' · ') + ' Verified uploads not linked to the tour appear under “Recovered uploads” after a reload.');
            setStatus(added ? `${added} photo${added === 1 ? '' : 's'} saved in your account` : 'No new scene confirmed saved');
            lock.current = false; setBusy(false);
            if (input.current) input.current.value = '';
        }
    }
    function editConnection(id: string) {
        const link = tour?.connections.find(c => c.id === id);
        if (!link || !canEdit || busy || placing) return;
        setDraft({ id: link.id, to: link.to, surface: link.surface, size: hotspotSize(link), position: { yaw: link.yaw, pitch: link.pitch } }); setPanel(true);
    }
    const connections = useMemo(() => {
        if (!tour) return [];
        if (!draft?.position) return tour.connections;
        return [...tour.connections.filter(c => c.id !== draft.id), { id: draft.id ?? 'draft', from: sceneId, to: draft.to, surface: draft.surface, size: draft.size, ...draft.position }];
    }, [tour, draft, sceneId]);
    function saveConnection() {
        if (!tour || !draft?.position) return;
        const connection: Connection = { id: draft.id ?? crypto.randomUUID(), from: sceneId, to: draft.to, surface: draft.surface, size: draft.size, ...draft.position };
        void commit({ scenes: tour.scenes, connections: [...tour.connections.filter(c => c.id !== connection.id), connection] }, () => { setDraft(null); setPlacing(false); });
    }
    function addRecovered(asset: UnlinkedAsset) {
        if (!tour) return;
        void commit({ connections: tour.connections, scenes: [...tour.scenes, { id: crypto.randomUUID(), assetId: asset.id, name: asset.original_filename, originalFilename: asset.original_filename, order: tour.scenes.length }] });
    }
    return <div className="app cloud-app">
        <header className="header">
            <Link href="/spaces" className="brand"><span className="brand-icon">◉</span>OpenView<span className="version">CLOUD</span></Link>
            <div className="header-actions">
                <span className="save-status" role="status">{status}</span>
                <button onClick={() => setPanel(!panel)} aria-expanded={panel}>Scenes & connections</button>
                {canUpload && canEdit && <button className="primary" disabled={busy || !!draft} onClick={() => input.current?.click()}>+ Add images</button>}
                <Link href="/account">Account</Link>
            </div>
        </header>
        <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,image/webp" onChange={e => void upload(e.target.files)} />
        {error && <div className="cloud-error" role="alert">{error} <button disabled={busy} onClick={() => { if (!draft || window.confirm('Discard the unsaved edit and reload?')) window.location.reload(); }}>Reload tour</button></div>}
        {!tour ? <main className="cloud-loading"><h1>Opening your space</h1><p>{error ? 'Access may have ended, or the service is unavailable.' : 'Checking access and loading your photos…'}</p><Link href="/spaces">Back to spaces</Link></main> :
        <main className={'workspace' + (panel ? '' : ' panel-closed')}>
            {panel && <aside className="sidebar">
                <h2>{tour.space.name}</h2><p className="muted">Private · saved in your account</p>
                <div className="scene-list">{scenes.map(s => <button key={s.id} className={'scene-item' + (s.id === sceneId ? ' active' : '')} disabled={busy || placing} onClick={() => navigate(s.id)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.thumbnail} alt="" /><span>{s.name}</span>
                </button>)}</div>
                {scene && <section>
                    <label htmlFor="cloud-scene-name">Scene name</label><input id="cloud-scene-name" value={sceneName} maxLength={255} disabled={busy || !canEdit} onChange={e => setNameDraft({ id: sceneId, value: e.target.value })} />
                    <p className="muted cloud-filename">Original: {scene.originalFilename}</p>
                    {scene.belowTargetResolution && <p className="cloud-quality">Native {scene.width} × {scene.height}. Below the 4096 × 2048 viewing target; no enlargement applied.</p>}
                    {canEdit && <button disabled={busy || !sceneName.trim() || sceneName === scene.name} onClick={() => void commit({ connections: tour.connections, scenes: tour.scenes.map(s => s.id === sceneId ? { ...s, name: sceneName } : s) })}>Save name</button>}
                    <h3>Connections</h3>
                    {tour.connections.filter(c => c.from === sceneId).map(c => <div key={c.id} className="connection-row">
                        <button disabled={busy || placing || !canEdit} onClick={() => editConnection(c.id)}>{scenes.find(s => s.id === c.to)?.name}</button>
                        {canEdit && <button disabled={busy} aria-label={'Remove connection to ' + scenes.find(s => s.id === c.to)?.name} onClick={() => void commit({ scenes: tour.scenes, connections: tour.connections.filter(v => v.id !== c.id) }, () => setDraft(null))}>×</button>}
                    </div>)}
                    {canEdit && !draft && <button className="wide" disabled={busy || scenes.length < 2} onClick={() => setDraft({ to: scenes.find(s => s.id !== sceneId)!.id, surface: 'floor', size: DEFAULT_HOTSPOT_SIZE })}>+ Connect a scene</button>}
                    {draft && <div className="connection-form">
                        <h3>{draft.id ? 'Edit connection' : 'New connection'}</h3>
                        <label htmlFor="cloud-destination">Destination</label><select id="cloud-destination" value={draft.to} disabled={busy || placing} onChange={e => setDraft({ ...draft, to: e.target.value })}>{scenes.filter(s => s.id !== sceneId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                        <label htmlFor="cloud-surface">Hotspot style</label><select id="cloud-surface" value={draft.surface} disabled={busy} onChange={e => setDraft({ ...draft, surface: e.target.value as 'floor' | 'wall' })}><option value="floor">Kuula circle · floor</option><option value="wall">Kuula circle · wall</option></select>
                        <label htmlFor="cloud-size">Circle size · {draft.size}px</label><input id="cloud-size" type="range" min={24} max={96} step={2} value={draft.size} disabled={busy} onChange={e => setDraft({ ...draft, size: Number(e.target.value) })} />
                        {draft.position && <div className="hotspot-nudge" role="group" aria-label="Fine-tune hotspot position">{([['←', 'left', -1, 0], ['→', 'right', 1, 0], ['↑', 'up', 0, 1], ['↓', 'down', 0, -1]] as const).map(([label, direction, yaw, pitch]) => <button key={direction} aria-label={'Move hotspot ' + direction} disabled={busy || placing} onClick={() => setDraft({ ...draft, position: nudgePosition(draft.position!, yaw, pitch) })}>{label}</button>)}</div>}
                        <button className="wide" disabled={busy} onClick={() => { setPlacing(!placing); if (!placing && window.matchMedia('(max-width:760px)').matches) setPanel(false); }}>{placing ? 'Stop placing' : draft.position ? 'Reposition hotspot' : 'Choose hotspot position'}</button>
                        {draft.position && <button className="primary wide" disabled={busy} onClick={saveConnection}>{busy ? 'Saving…' : 'Save connection'}</button>}
                        <button className="wide" disabled={busy} onClick={() => { setDraft(null); setPlacing(false); }}>Cancel</button>
                    </div>}
                    {canEdit && <button className="remove-scene" disabled={busy || !!draft} onClick={() => { if (window.confirm('Remove this scene and its connections from the tour? The stored original is retained.')) void commit({ scenes: tour.scenes.filter(s => s.id !== sceneId), connections: tour.connections.filter(c => c.from !== sceneId && c.to !== sceneId) }); }}>Remove scene</button>}
                </section>}
                {canEdit && tour.unlinkedAssets.length > 0 && <section><h3>Recovered uploads</h3><p className="muted">Verified images not yet linked to this tour.</p>{tour.unlinkedAssets.map(a => <button key={a.id} className="wide" disabled={busy} onClick={() => addRecovered(a)}>Add {a.original_filename}</button>)}</section>}
                <p className="sidebar-footer">Originals are private and retained unchanged. AI editing is not enabled in this cloud editor yet.</p>
                <Link href="/spaces">← All spaces</Link>
            </aside>}
            <section className="viewer-shell" aria-label="Cloud walkthrough viewer">
                <div className="scene-heading"><div><span className="eyebrow">{placing ? 'Place your connection' : editing ? 'Tap a circle to edit' : 'Look around'}</span><h1>{scene?.name ?? tour.space.name}</h1></div><span className="scene-count">{scenes.length ? index + 1 : 0} / {scenes.length}</span></div>
                {placing && <div className="placement-banner" role="status">Drag to look around, then tap where the hotspot belongs. Or use “Place at center”.</div>}
                {scene ? <div className="panorama-wrap"><Viewer scenes={scenes} connections={connections} sceneId={sceneId} placing={placing && !busy} editing={editing && canEdit} onEdit={editConnection} onNavigate={navigate} onPlace={position => { setDraft(d => d ? { ...d, position } : d); setPlacing(false); setPanel(true); }} /></div> : <div className="cloud-empty"><h2>Add your room photos</h2><p>Use 2:1 JPEG, PNG or WebP panoramas. Originals stay private.</p>{canUpload && canEdit && <button className="primary" disabled={busy} onClick={() => input.current?.click()}>Upload images</button>}</div>}
                <footer className="viewer-footer"><span>Drag to look around · Tap a circle to walk</span><div>{canEdit && <button aria-pressed={editing} disabled={busy || placing} onClick={() => setEditing(!editing)}>{editing ? 'Done editing' : 'Edit hotspots'}</button>}<button aria-label="Previous scene" disabled={busy || placing || index <= 0} onClick={() => navigate(scenes[index - 1].id)}>←</button><button aria-label="Next scene" disabled={busy || placing || index < 0 || index >= scenes.length - 1} onClick={() => navigate(scenes[index + 1].id)}>→</button></div></footer>
            </section>
        </main>}
    </div>;
}

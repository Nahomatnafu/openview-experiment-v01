'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Viewer } from './Viewer';
import { Brand } from './Brand';
import { ViewerIcon } from './ViewerIcon';
import { CloudApi } from '@/lib/cloud/client';
import type { CloudScene, CloudTourDocument, CloudTourSnapshot } from '@/lib/cloud/contracts';
import { cloudViewScenes, type CloudAssetView } from '@/lib/cloud/view';
import { DEFAULT_HOTSPOT_SIZE, hotspotSize, nudgePosition, type Connection, type Position } from '@/lib/model';
import './cloud-workspace.css';

interface UnlinkedAsset { id: string; original_filename: string; width: number; height: number }
interface LoadedTour extends CloudTourSnapshot {
    space: { id: string; name: string };
    assets: Record<string, CloudAssetView>;
    unlinkedAssets: UnlinkedAsset[];
    permissions: { canUpload: boolean; canEdit: boolean };
    viewLinksExpireAt: number;
}
interface Draft { id?: string; to: string; surface: 'floor' | 'wall'; size: number; position?: Position }
function message(e: unknown) { return e instanceof Error ? e.message : 'The change was not confirmed saved. Retry.'; }

export function CloudWorkspace({ spaceId, storageUrl, publishableKey, mode = 'tour', initialSceneId = '' }: { spaceId: string; storageUrl: string; publishableKey: string; mode?: 'tour' | 'images'; initialSceneId?: string }) {
    const api = useMemo(() => new CloudApi(storageUrl, publishableKey), [storageUrl, publishableKey]);
    const [tour, setTour] = useState<LoadedTour | null>(null);
    const [sceneId, setSceneId] = useState('');
    const [error, setError] = useState('');
    const [status, setStatus] = useState('Opening cloud tour…');
    const [busy, setBusy] = useState(false);
    const [panel, setPanel] = useState(false);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [placing, setPlacing] = useState(false);
    const [editing, setEditing] = useState(false);
    const [nameDraft, setNameDraft] = useState<{ id: string; value: string } | null>(null);
    const input = useRef<HTMLInputElement>(null);
    const lock = useRef(false);
    const current = useRef<LoadedTour | null>(null);
    const draftRef = useRef(draft);
    const nameRef = useRef(nameDraft);
    useEffect(() => { draftRef.current = draft; }, [draft]);
    useEffect(() => { nameRef.current = nameDraft; }, [nameDraft]);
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
            replaceTour(loaded); setSceneId(loaded.scenes.some(s => s.id === initialSceneId) ? initialSceneId : loaded.scenes[0]?.id ?? '');
            setStatus(loaded.scenes.length ? 'Saved in your account' : 'Add your first panorama');
        }).catch(e => { if (!cancelled) { setError(message(e)); setStatus('Could not open this tour'); } });
        const renewLinks = () => {
            if (lock.current || !current.current) return;
            void api.load(spaceId).then((loaded: LoadedTour) => {
                if (cancelled || lock.current) return;
                if (loaded.revision < (current.current?.revision ?? 0)) return;
                if (loaded.revision !== current.current?.revision) {
                    // Never discard a user's open edit when another device saves.
                    setError('This tour changed on another device. Reload before saving your next change.');
                    return;
                }
                replaceTour(loaded);
            }).catch(e => { if (!cancelled) setError('Private viewing links could not be refreshed. ' + message(e)); });
        };
        const timer = window.setInterval(renewLinks, 240000);
        const visible = () => { if (document.visibilityState === 'visible') renewLinks(); };
        window.addEventListener('focus', renewLinks);
        document.addEventListener('visibilitychange', visible);
        const leave = (event: BeforeUnloadEvent) => {
            const name = nameRef.current;
            if (lock.current || draftRef.current || (name && name.value !== current.current?.scenes.find(s => s.id === name.id)?.name)) { event.preventDefault(); event.returnValue = ''; }
        };
        window.addEventListener('beforeunload', leave);
        return () => { cancelled = true; clearInterval(timer); window.removeEventListener('beforeunload', leave); window.removeEventListener('focus', renewLinks); document.removeEventListener('visibilitychange', visible); };
    }, [api, spaceId, replaceTour, initialSceneId]);

    const scenes = tour ? cloudViewScenes(tour.scenes, tour.assets) : [];
    const scene = scenes.find(s => s.id === sceneId);
    const index = scenes.findIndex(s => s.id === sceneId);
    const canEdit = tour?.permissions.canEdit === true;
    const canUpload = tour?.permissions.canUpload === true;
    const sceneName = nameDraft?.id === sceneId ? nameDraft.value : scene?.name ?? '';

    function navigate(id: string) {
        if (lock.current || placing) return;
        if (id === sceneId) return;
        if ((draft || (nameDraft && sceneName !== scene?.name)) && !window.confirm('Discard your unsaved edit?')) return;
        setSceneId(id); setDraft(null); setNameDraft(null);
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
                    const latest: LoadedTour = current.current!;
                    const nextScene: CloudScene = { id: crypto.randomUUID(), assetId: ready.assetId, originalFilename: file.name, name: file.name, order: latest.scenes.length };
                    const saved = await api.save(spaceId, latest.revision, { scenes: [...latest.scenes, nextScene], connections: latest.connections });
                    // The saved graph references a new asset whose private URLs
                    // aren't in `latest.assets`. Publish to React only after load
                    // resolves those URLs; otherwise cloudViewScenes must throw.
                    current.current = { ...latest, ...saved }; added++;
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
    function closeEditor() {
        if ((draft || (nameDraft && sceneName !== scene?.name)) && !window.confirm('Discard your unsaved edit?')) return;
        setDraft(null); setNameDraft(null); setPlacing(false); setPanel(false); setEditing(false);
    }
    function removeScene() {
        if (!tour || !window.confirm('Remove this scene and its connections from the tour? The stored original is retained.')) return;
        void commit({ scenes: tour.scenes.filter(s => s.id !== sceneId), connections: tour.connections.filter(c => c.from !== sceneId && c.to !== sceneId) });
    }
    function reorder(direction: number) {
        if (!tour) return;
        const ordered = [...tour.scenes], destination = index + direction;
        if (index < 0 || destination < 0 || destination >= ordered.length) return;
        [ordered[index], ordered[destination]] = [ordered[destination], ordered[index]];
        void commit({ connections: tour.connections, scenes: ordered.map((s, order) => ({ ...s, order })) });
    }
    return <div className={'app cloud-app' + (mode === 'images' ? ' image-manager' : '')} onClickCapture={event => {
        if (!(event.target as Element).closest('a')) return;
        if (busy || ((draft || (nameDraft && sceneName !== scene?.name)) && !window.confirm('Discard your unsaved edit and leave this page?'))) event.preventDefault();
    }}>
        <header className="header">
            <Brand />
            <nav className="header-actions" aria-label="Workspace">
                <Link className="workspace-button" href="/spaces">All spaces</Link>
                <Link className="workspace-button" href={mode === 'images' ? '/spaces/' + spaceId : '/spaces/' + spaceId + '/images'}><ViewerIcon name={mode === 'images' ? 'fullscreen' : 'images'} />{mode === 'images' ? 'View tour' : 'Manage images'}</Link>
                <Link className="workspace-button account-button" href="/account">Account</Link>
            </nav>
        </header>
        <input ref={input} type="file" hidden multiple accept="image/jpeg,image/png,image/webp" onChange={e => void upload(e.target.files)} />
        {error && <div className="cloud-error" role="alert">{error} <button disabled={busy} onClick={() => { if (!draft || window.confirm('Discard the unsaved edit and reload?')) window.location.reload(); }}>Reload tour</button></div>}
        {!tour ? <main className="cloud-loading"><h1>Opening your space</h1><p>{error ? 'Access may have ended, or the service is unavailable.' : 'Checking access and loading your photos…'}</p><Link className="workspace-button" href="/spaces">Back to spaces</Link></main> : mode === 'images' ?
        <main className="image-manager-content">
            <div className="manager-heading"><div><span className="eyebrow">IMAGE LIBRARY</span><h1>{tour.space.name}</h1><p>{scenes.length} panoramas · originals kept private and unchanged</p></div>
                {canUpload && canEdit && <button className="primary" disabled={busy} onClick={() => input.current?.click()}><ViewerIcon name="plus" />Add images</button>}
            </div>
            <p className="manager-status" role="status">{status}</p>
            <div className="manager-layout"><div className="image-grid">
                {scenes.map((s, i) => <article key={s.id} className={'image-card' + (s.id === sceneId ? ' selected' : '')}>
                    <button className="image-card-select" aria-label={'Select image: ' + s.name} aria-pressed={s.id === sceneId} disabled={busy} onClick={() => navigate(s.id)}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={s.thumbnail} alt="" /><span className="image-number">{String(i + 1).padStart(2, '0')}</span><strong>{s.name}</strong><span className="image-source">{s.originalFilename}</span>
                    </button>
                    <Link className="workspace-button" href={'/spaces/' + spaceId + '?sceneId=' + s.id}>Open in tour</Link>
                </article>)}
                {!scenes.length && <div className="cloud-empty"><h2>Add your first panorama</h2><p>Choose 2:1 JPEG, PNG or WebP images. Your original filenames are preserved.</p>{canUpload && canEdit && <button className="primary" disabled={busy} onClick={() => input.current?.click()}>Upload images</button>}</div>}
            </div>
            {scene && <aside className="image-details"><h2>Image details</h2>
                <label htmlFor="image-display-name">Display name</label><input id="image-display-name" value={sceneName} maxLength={255} disabled={busy || !canEdit} onChange={e => setNameDraft({ id: sceneId, value: e.target.value })} />
                <p className="cloud-filename">Original filename<strong>{scene.originalFilename}</strong></p><p className="muted">Native {scene.width} × {scene.height}</p>
                {scene.belowTargetResolution && <p className="cloud-quality">Below the 4096 × 2048 viewing target. No enlargement applied.</p>}
                {canEdit && <><button className="primary wide" disabled={busy || !sceneName.trim() || sceneName === scene.name} onClick={() => void commit({ connections: tour.connections, scenes: tour.scenes.map(s => s.id === sceneId ? { ...s, name: sceneName } : s) }, () => setNameDraft(null))}>Save name</button>
                <div className="image-order"><button disabled={busy || index <= 0} onClick={() => reorder(-1)}>Move earlier</button><button disabled={busy || index >= scenes.length - 1} onClick={() => reorder(1)}>Move later</button></div>
                <button className="remove-scene" disabled={busy} onClick={removeScene}>Remove from tour</button><p className="muted">Removing a scene keeps its stored original.</p></>}
            </aside>}
            </div>
            {canEdit && tour.unlinkedAssets.length > 0 && <section className="recovered-uploads"><h2>Recovered uploads</h2><p>These verified images have not been linked to the tour yet.</p>{tour.unlinkedAssets.map(a => <button key={a.id} disabled={busy} onClick={() => addRecovered(a)}>Add {a.original_filename}</button>)}</section>}
        </main> :
        <main className="tour-workspace">
            <div className="tour-stage">
                <div className="tour-visual">
                <div className="tour-titlebar"><div><span className="eyebrow">{tour.space.name}</span><h1>{scene?.name ?? 'Your walkthrough'}</h1></div><div className="tour-title-actions"><span className="scene-count">{scenes.length ? index + 1 : 0} / {scenes.length}</span>{canEdit && <button className={editing ? 'primary' : ''} disabled={busy} aria-expanded={panel} aria-controls="hotspot-editor" onClick={() => { if (panel) closeEditor(); else { setPanel(true); setEditing(true); } }}><ViewerIcon name="edit" />{panel ? 'Close editor' : 'Edit hotspots'}</button>}</div></div>
                <section className="tour-canvas" aria-label="Cloud walkthrough viewer">
                    {placing && <div className="placement-banner" role="status">Drag to look around, then tap the hotspot position or use Place at center.</div>}
                    {scene ? <Viewer scenes={scenes} connections={connections} sceneId={sceneId} placing={placing && !busy} editing={editing && canEdit} onEdit={editConnection} onNavigate={navigate} onRefreshImages={async () => { await refresh(); }} onPlace={position => { setDraft(d => d ? { ...d, position } : d); setPlacing(false); setPanel(true); }} /> : <div className="cloud-empty"><h2>Your tour starts here</h2><p>Add panorama images, then connect them with hotspots.</p><Link className="workspace-button primary" href={'/spaces/' + spaceId + '/images'}>Add images</Link></div>}
                </section>
                <nav className="tour-filmstrip" aria-label="Tour images">{scenes.map((s, i) => <button key={s.id} className={'filmstrip-item' + (s.id === sceneId ? ' active' : '')} aria-current={s.id === sceneId ? 'true' : undefined} aria-label={'View image ' + (i + 1) + ': ' + s.name} disabled={busy || placing} onClick={() => navigate(s.id)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={s.thumbnail} alt="" /><span>{s.name}</span>
                </button>)}</nav>
                <footer className="tour-statusbar"><span role="status">{status}</span><span>Drag to explore · Select a circle to walk</span></footer>
                </div>
                {!panel && <aside className="tour-context" aria-label="Tour details"><span className="eyebrow">YOUR SPACE</span><h2>{tour.space.name}</h2><p>{scenes.length} viewpoints</p>{scene && <><h3>{scene.name}</h3><p className="cloud-filename">Original filename<strong>{scene.originalFilename}</strong></p><p className="muted">Native {scene.width} × {scene.height}</p></>}<div className="tour-context-help"><h3>Explore the space</h3><p>Drag to look around. Select a white circle to walk, or choose an image below.</p><p>Use fullscreen for an uninterrupted view.</p></div></aside>}
                {panel && canEdit && <aside className="sidebar hotspot-editor" id="hotspot-editor" aria-label="Hotspot editor"><div className="drawer-heading"><div><span className="eyebrow">TOUR EDITOR</span><h2>Hotspots</h2></div><button aria-label="Close hotspot editor" onClick={closeEditor}><ViewerIcon name="close" /></button></div><p className="muted">Select a white circle to edit it, or connect this image to another viewpoint.</p>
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
                        {draft.position && <div className="hotspot-nudge" role="group" aria-label="Fine-tune hotspot position">{([['Left', 'left', -1, 0], ['Right', 'right', 1, 0], ['Up', 'up', 0, 1], ['Down', 'down', 0, -1]] as const).map(([label, direction, yaw, pitch]) => <button key={direction} aria-label={'Move hotspot ' + direction} disabled={busy || placing} onClick={() => setDraft({ ...draft, position: nudgePosition(draft.position!, yaw, pitch) })}>{label}</button>)}</div>}
                        <button className="wide" disabled={busy} onClick={() => { setPlacing(!placing); if (!placing && window.matchMedia('(max-width:760px)').matches) setPanel(false); }}>{placing ? 'Stop placing' : draft.position ? 'Reposition hotspot' : 'Choose hotspot position'}</button>
                        {draft.position && <button className="primary wide" disabled={busy} onClick={saveConnection}>{busy ? 'Saving…' : 'Save connection'}</button>}
                        <button className="wide" disabled={busy} onClick={() => { setDraft(null); setPlacing(false); }}>Cancel</button>
                    </div>}
                                    </section>}

                </aside>}
            </div>
        </main>}
    </div>;
}

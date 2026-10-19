import { createHash } from 'node:crypto';
import type { VerifiedRequestSession } from '../platform/session-contract';
import { CloudError, MAX_IMAGE_BYTES, requireUuid, requireRevision, validateCloudTour, imageDeclaration } from './contracts';
import { prepareCloudImage } from './image-quality.server';
export interface CloudConfig {
    url: string;
    publishableKey: string;
    serviceKey?: string;
    fetch?: typeof fetch;
}
interface Asset {
    id: string;
    space_id: string;
    tenant_id: string;
    created_by: string;
    original_filename: string;
    original_path: string;
    content_type: string;
    declared_bytes: number;
    status: 'pending' | 'ready';
    expires_at: string;
    sha256: string | null;
    viewer_path: string | null;
    thumbnail_path: string | null;
    width: number | null;
    height: number | null;
}
const BUCKET = 'tenant-media';
export class CloudRepository {
    private readonly transport: typeof fetch;
    private readonly base: string;
    constructor(private readonly session: VerifiedRequestSession, private readonly config: CloudConfig) {
        if (typeof window !== 'undefined')
            throw new Error('Cloud repositories are server-only.');
        requireUuid(session.userId);
        if (!session.accessToken || !Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now() / 1000 || !['aal1', 'aal2'].includes(session.aal))
            throw new CloudError(401, 'unauthenticated', 'Sign in to continue.');
        const url = new URL(config.url);
        if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/')
            throw new CloudError(503, 'configuration', 'Cloud storage is not configured.');
        if (!config.publishableKey)
            throw new CloudError(503, 'configuration', 'Cloud storage is not configured.');
        this.base = url.origin;
        this.transport = config.fetch ?? fetch;
    }
    private async request(path: string, method = 'GET', json?: unknown, privileged = false) {
        if (privileged && !this.config.serviceKey)
            throw new CloudError(503, 'configuration', 'Verified upload finalization is not configured.');
        const key = privileged ? this.config.serviceKey! : this.config.publishableKey;
        const response = await this.transport(this.base + path, { method, headers: { apikey: key, authorization: 'Bearer ' + (privileged ? key : this.session.accessToken), 'content-type': 'application/json', ...(method === 'POST' ? { prefer: 'return=representation' } : {}) }, body: json === undefined ? undefined : JSON.stringify(json), cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20000) });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
            const code = String(data?.code ?? data?.statusCode ?? '');
            if (response.status === 401)
                throw new CloudError(401, 'unauthenticated', 'Sign in again.');
            if ((code === 'PT409' || code === '40001'))
                throw new CloudError(409, 'stale_revision', 'This tour changed. Reload before saving.');
            if (code === '42501' || response.status === 403)
                throw new CloudError(403, 'not_allowed', 'You do not have access to this.');
            if (code.startsWith('22') || code === '54000')
                throw new CloudError(400, 'invalid_request', 'The image or tour request is invalid or exceeds its limits.');
            throw new CloudError(503, 'provider_error', 'The cloud request failed. Your change was not confirmed saved.');
        }
        return data;
    }
    private row<T>(value: T | T[]): T { const item = Array.isArray(value) ? value[0] : value; if (!item)
        throw new CloudError(404, 'not_found', 'This space or image is unavailable.'); return item; }
    private async asset(space: string, id: string): Promise<Asset> { const rows = await this.request('/rest/v1/space_assets?space_id=eq.' + requireUuid(space) + '&id=eq.' + requireUuid(id) + '&select=*'); return this.row<Asset>(rows); }
    private async signRead(path: string) { const data = await this.request('/storage/v1/object/sign/' + BUCKET + '/' + path.split('/').map(encodeURIComponent).join('/'), 'POST', { expiresIn: 300 }); if (typeof data?.signedURL !== 'string' || !data.signedURL.startsWith('/object/sign/' + BUCKET + '/'))
        throw new CloudError(503, 'provider_error', 'Could not prepare private viewing links.'); return this.base + '/storage/v1' + data.signedURL; }
    async listSpaces() { return this.request('/rest/v1/spaces?select=id,tenant_id,name,revision&order=name.asc'); }
    async createSpace(tenantId: string, name: string) { if (typeof name !== 'string' || !name.trim() || name.length > 200)
        throw new CloudError(400, 'invalid_name', 'Choose a space name.'); return this.row(await this.request('/rest/v1/spaces', 'POST', { tenant_id: requireUuid(tenantId), name: name.trim() })); }
    async loadTour(spaceId: string) {
        const id = requireUuid(spaceId);
        const space = this.row(await this.request('/rest/v1/spaces?id=eq.' + id + '&select=id,tenant_id,name'));
        const rows = await this.request('/rest/v1/space_tours?space_id=eq.' + id + '&select=revision,document');
        const saved = rows[0];
        const document = validateCloudTour(saved?.document ?? { scenes: [], connections: [] });
        const assets: Record<string, unknown> = {};
        for (const assetId of new Set(document.scenes.map(s => s.assetId))) {
            const a = await this.asset(id, assetId);
            if (a.status !== 'ready' || !a.viewer_path || !a.thumbnail_path)
                throw new CloudError(409, 'incomplete_asset', 'A tour image is incomplete. Reload or retry its upload.');
            assets[a.id] = { id: a.id, filename: a.original_filename, width: a.width, height: a.height, belowTargetResolution: (a.width ?? 0) < 4096, image: await this.signRead(a.viewer_path), thumbnail: await this.signRead(a.thumbnail_path) };
        }
        const [canUpload, canEdit, readyAssets] = await Promise.all([
            this.request('/rest/v1/rpc/has_space_permission', 'POST', { p_space: id, p_permission: 'media.write' }),
            this.request('/rest/v1/rpc/has_space_permission', 'POST', { p_space: id, p_permission: 'hotspot.write' }),
            this.request('/rest/v1/space_assets?space_id=eq.' + id + '&status=eq.ready&select=id,original_filename,width,height&order=created_at.asc'),
        ]);
        const linked = new Set(document.scenes.map(s => s.assetId));
        const unlinkedAssets = readyAssets.filter((a: { id: string }) => !linked.has(a.id));
        return { space, revision: saved?.revision ?? 0, ...document, assets, unlinkedAssets,
            permissions: { canUpload: canUpload === true, canEdit: canEdit === true }, viewLinksExpireAt: Date.now() + 300000 };
    }
    async saveTour(spaceId: string, revision: unknown, document: unknown) { return this.request('/rest/v1/rpc/save_space_tour', 'POST', { p_space: requireUuid(spaceId), p_expected_revision: requireRevision(revision), p_document: validateCloudTour(document) }); }
    async reserveUpload(spaceId: string, value: unknown) {
        const d = imageDeclaration(value);
        const a = this.row<Asset>(await this.request('/rest/v1/rpc/reserve_space_asset', 'POST', { p_space: requireUuid(spaceId), p_filename: d.filename, p_content_type: d.contentType, p_bytes: d.bytes }));
        const signed = await this.request('/storage/v1/object/upload/sign/' + BUCKET + '/' + a.original_path.split('/').map(encodeURIComponent).join('/'), 'POST', {});
        if (typeof signed?.url !== 'string' || !signed.url.startsWith('/object/upload/sign/' + BUCKET + '/'))
            throw new CloudError(503, 'provider_error', 'Could not prepare the private upload.');
        return { assetId: a.id, uploadUrl: this.base + '/storage/v1' + signed.url, contentType: a.content_type, expiresAt: a.expires_at };
    }
    private async download(path: string, limit: number) {
        const response = await this.transport(this.base + '/storage/v1/object/authenticated/' + BUCKET + '/' + path.split('/').map(encodeURIComponent).join('/'), { headers: { apikey: this.config.publishableKey, authorization: 'Bearer ' + this.session.accessToken }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000) });
        if (!response.ok || !response.body)
            throw new CloudError(response.status === 403 ? 403 : 409, 'upload_missing', 'The original upload is unavailable or access was revoked.');
        if (Number(response.headers.get('content-length')) > limit) {
            await response.body.cancel();
            throw new CloudError(400, 'image_size_mismatch', 'The upload exceeds its declared size.');
        }
        const reader = response.body.getReader();
        const chunks: Buffer[] = [];
        let count = 0;
        try {
            while (true) {
                const part = await reader.read();
                if (part.done)
                    break;
                count += part.value.length;
                if (count > limit) {
                    await reader.cancel();
                    throw new CloudError(400, 'image_size_mismatch', 'The upload exceeds its declared size.');
                }
                chunks.push(Buffer.from(part.value));
            }
        }
        finally {
            reader.releaseLock();
        }
        return Buffer.concat(chunks, count);
    }
    private async derivative(path: string, bytes: Buffer) {
        const key = this.config.serviceKey;
        if (!key)
            throw new CloudError(503, 'configuration', 'Verified upload finalization is not configured.');
        const response = await this.transport(this.base + '/storage/v1/object/' + BUCKET + '/' + path.split('/').map(encodeURIComponent).join('/'), { method: 'POST', headers: { apikey: key, authorization: 'Bearer ' + key, 'content-type': 'image/jpeg', 'cache-control': 'max-age=60', 'x-upsert': 'false' }, body: new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }), redirect: 'error', signal: AbortSignal.timeout(30000) });
        if (response.ok)
            return;
        const data = await response.json().catch(() => null);
        if (response.status === 409 || String(data?.statusCode) === '409' || data?.error === 'Duplicate') {
            const existing = await this.download(path, MAX_IMAGE_BYTES);
            if (createHash('sha256').update(existing).digest('hex') === createHash('sha256').update(bytes).digest('hex'))
                return;
            throw new CloudError(409, 'asset_conflict', 'A conflicting image version already exists.');
        }
        throw new CloudError(503, 'provider_error', 'The viewing image could not be stored. Upload was not confirmed complete.');
    }
    async finalizeUpload(spaceId: string, assetId: string) {
        const a = await this.asset(spaceId, assetId);
        if (a.created_by !== this.session.userId)
            throw new CloudError(403, 'not_allowed', 'Only the uploader can complete this upload.');
        const allowed = await this.request('/rest/v1/rpc/has_space_permission', 'POST', { p_space: requireUuid(spaceId), p_permission: 'media.write' });
        if (allowed !== true)
            throw new CloudError(403, 'not_allowed', 'Upload access was revoked.');
        if (a.status === 'ready')
            return { assetId: a.id, status: 'ready', width: a.width, height: a.height, belowTargetResolution: (a.width ?? 0) < 4096 };
        if (Date.parse(a.expires_at) <= Date.now())
            throw new CloudError(400, 'upload_expired', 'This upload intent expired. Start a new upload.');
        if (!this.config.serviceKey)
            throw new CloudError(503, 'configuration', 'Verified upload finalization is not configured.');
        const original = await this.download(a.original_path, Math.min(Number(a.declared_bytes), MAX_IMAGE_BYTES));
        const verified = await prepareCloudImage(original, a.content_type, Number(a.declared_bytes));
        const prefix = a.original_path.slice(0, -'/original'.length);
        await this.derivative(prefix + '/viewer.jpg', verified.viewer);
        await this.derivative(prefix + '/thumbnail.jpg', verified.thumbnail);
        await this.request('/rest/v1/rpc/complete_space_asset', 'POST', { p_asset: a.id, p_actor: this.session.userId, p_aal: this.session.aal, p_width: verified.width, p_height: verified.height, p_bytes: verified.bytes, p_sha256: verified.sha256, p_content_type: verified.contentType }, true);
        return { assetId: a.id, status: 'ready', width: verified.width, height: verified.height, belowTargetResolution: verified.belowTargetResolution };
    }
}

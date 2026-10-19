import { CloudError, imageDeclaration, requireUuid, requireRevision, validateCloudTour } from './contracts';
export type UploadStage = 'reserving' | 'uploading' | 'verifying' | 'ready';
export class CloudApi {
    private readonly transport: typeof fetch;
    constructor(private readonly storageUrl: string, private readonly publishableKey: string, transport: typeof fetch = fetch) {
        // Native browser fetch must not receive this CloudApi instance as its
        // Web IDL receiver (Node and arrow-function test transports allow it).
        this.transport = transport.bind(globalThis);
    }
    private async api(path: string, method = 'GET', value?: unknown, signal?: AbortSignal) { const response = await this.transport('/api/spaces' + path, { method, headers: value === undefined ? {} : { 'content-type': 'application/json' }, body: value === undefined ? undefined : JSON.stringify(value), credentials: 'same-origin', cache: 'no-store', signal }); const data = await response.json().catch(() => null); if (!response.ok)
        throw new CloudError(response.status, data?.error?.code ?? 'cloud_error', data?.error?.message ?? 'Cloud saving failed. Retry your change.'); return data; }
    list() { return this.api(''); }
    create(tenantId: string, name: string) { return this.api('', 'POST', { tenantId: requireUuid(tenantId), name }); }
    load(spaceId: string) { return this.api('/' + requireUuid(spaceId)); }
    save(spaceId: string, expectedRevision: number, document: unknown) { return this.api('/' + requireUuid(spaceId) + '/tour', 'PUT', { expectedRevision: requireRevision(expectedRevision), document: validateCloudTour(document) }); }
    async upload(spaceId: string, file: File, onStage: (stage: UploadStage) => void = () => { }, signal?: AbortSignal) {
        const id = requireUuid(spaceId), declaration = imageDeclaration({ filename: file.name, contentType: file.type, bytes: file.size });
        onStage('reserving');
        const intent = await this.api('/' + id + '/uploads', 'POST', declaration, signal);
        const assetId = requireUuid(intent.assetId);
        const target = new URL(intent.uploadUrl), allowed = new URL(this.storageUrl);
        if (target.protocol !== 'https:' || target.origin !== allowed.origin || !target.pathname.startsWith('/storage/v1/object/upload/sign/tenant-media/'))
            throw new CloudError(503, 'invalid_upload_url', 'The private upload destination is invalid.');
        onStage('uploading');
        const upload = await this.transport(target, { method: 'PUT', headers: { apikey: this.publishableKey, 'content-type': file.type, 'x-upsert': 'false' }, body: file, signal, redirect: 'error' });
        if (!upload.ok)
            throw new CloudError(409, 'upload_failed', 'Image upload failed. It has not been added to your tour.');
        onStage('verifying');
        const ready = await this.api('/' + id + '/uploads/' + assetId + '/finalize', 'POST', {}, signal);
        if (ready.status !== 'ready')
            throw new CloudError(409, 'upload_incomplete', 'Image verification is incomplete.');
        onStage('ready');
        return { ...ready, originalFilename: file.name };
    }
}

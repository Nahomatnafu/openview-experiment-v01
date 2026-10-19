import { expect, it, vi } from 'vitest';
import { CloudApi, type UploadStage } from './client';
const space = 'd0000000-0000-4000-8000-000000000001', asset = 'd0000000-0000-4000-8000-000000000002';
it('uploads original bytes directly and distinguishes verified image from a saved tour', async () => { const file = new File(['synthetic-original-bytes'], 'Exact_Original-08.jpg', { type: 'image/jpeg' }); const stages: UploadStage[] = []; let count = 0; const transport = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => { count++; if (count === 1)
    return Response.json({ assetId: asset, uploadUrl: 'https://storage.example.test/storage/v1/object/upload/sign/tenant-media/path?token=synthetic' }); if (count === 2) {
    expect(init?.body).toBe(file);
    expect(init?.method).toBe('PUT');
    expect(new Headers(init?.headers).get('x-upsert')).toBe('false');
    return Response.json({});
} return Response.json({ assetId: asset, status: 'ready', width: 4096, height: 2048 }); }); const api = new CloudApi('https://storage.example.test', 'synthetic-publishable', transport as typeof fetch); const result = await api.upload(space, file, stage => stages.push(stage)); expect(result.originalFilename).toBe(file.name); expect(stages).toEqual(['reserving', 'uploading', 'verifying', 'ready']); expect(count).toBe(3); });
it('does not send property bytes to a signed URL on another host', async () => { const transport = vi.fn(async () => Response.json({ assetId: asset, uploadUrl: 'https://foreign.example.test/storage/v1/object/upload/sign/tenant-media/path' })); await expect(new CloudApi('https://storage.example.test', 'synthetic', transport as typeof fetch).upload(space, new File(['x'], 'x.jpg', { type: 'image/jpeg' }))).rejects.toThrow('destination is invalid'); expect(transport).toHaveBeenCalledTimes(1); });
it('propagates failed cloud saves without reporting a local fallback success', async () => { const api = new CloudApi('https://storage.example.test', 'synthetic', vi.fn(async () => Response.json({ error: { code: 'stale_revision', message: 'Reload before saving' } }, { status: 409 })) as typeof fetch); await expect(api.save(space, 0, { scenes: [], connections: [] })).rejects.toMatchObject({ status: 409, code: 'stale_revision' }); });
it('preserves the global receiver required by native browser fetch', async () => {
    const browserFetch = function(this: unknown) {
        if (this !== globalThis) throw new TypeError('Illegal invocation');
        return Promise.resolve(Response.json([]));
    };
    const client = new CloudApi('https://staging.example.test', 'synthetic-publishable', browserFetch as typeof fetch);
    await expect(client.list()).resolves.toEqual([]);
});

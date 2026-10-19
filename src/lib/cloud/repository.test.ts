import { expect, it, vi } from 'vitest';
import { CloudRepository, type CloudConfig } from './repository.server';
import { createCloudHandler } from './http.server';
const userId = 'c0000000-0000-4000-8000-000000000001', spaceId = 'c0000000-0000-4000-8000-000000000002';
const session = { userId, aal: 'aal1' as const, accessToken: 'synthetic-user-token', expiresAt: Date.now() / 1000 + 300 };
const config: CloudConfig = { url: 'https://staging.example.test', publishableKey: 'synthetic-publishable', serviceKey: 'synthetic-server-secret' };
it('rejects malformed space names without attempting a database write', async () => {
    const createSpace = vi.fn();
    const handler = createCloudHandler({ getSession: async () => session, config, repository: () => ({ createSpace }) as unknown as CloudRepository });
    const response = await handler(new Request('https://app.example.test/api/spaces', {
        method: 'POST',
        headers: { origin: 'https://app.example.test', 'content-type': 'application/json' },
        body: JSON.stringify({ tenantId: userId, name: { unexpected: true } }),
    }));
    expect(response.status).toBe(400);
    expect(createSpace).not.toHaveBeenCalled();
});
it('uses the user token for cloud reads and writes, never the service key', async () => { const transport = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => { expect(new Headers(init?.headers).get('authorization')).toBe('Bearer synthetic-user-token'); expect(new Headers(init?.headers).get('apikey')).toBe('synthetic-publishable'); return Response.json([]); }); const repo = new CloudRepository(session, { ...config, fetch: transport as typeof fetch }); await repo.listSpaces(); await repo.saveTour(spaceId, 0, { scenes: [], connections: [] }); expect(transport).toHaveBeenCalledTimes(2); });
it('maps stale revisions to a visible conflict without provider or key leakage', async () => { const repo = new CloudRepository(session, { ...config, fetch: vi.fn(async () => Response.json({ code: '40001', message: 'private provider details synthetic-server-secret' }, { status: 400 })) as typeof fetch }); await expect(repo.saveTour(spaceId, 0, { scenes: [], connections: [] })).rejects.toMatchObject({ status: 409, code: 'stale_revision' }); });
it('does not accept expired identity or construct cloud authorization from the request body', async () => { expect(() => new CloudRepository({ ...session, expiresAt: 0 }, config)).toThrow('Sign in'); const factory = vi.fn(); const handler = createCloudHandler({ getSession: async () => null, config, repository: factory }); const response = await handler(new Request('https://app.example.test/api/spaces', { method: 'POST', headers: { origin: 'https://app.example.test', 'content-type': 'application/json' }, body: JSON.stringify({ userId, role: 'admin' }) })); expect(response.status).toBe(401); expect(factory).not.toHaveBeenCalled(); });
it('rejects cross-origin mutations before touching data and never caches identity responses', async () => { const factory = vi.fn(); const handler = createCloudHandler({ getSession: async () => session, config, repository: factory }); const response = await handler(new Request('https://app.example.test/api/spaces', { method: 'POST', headers: { origin: 'https://evil.example.test', 'content-type': 'application/json' }, body: '{}' })); expect(response.status).toBe(403); expect(factory).not.toHaveBeenCalled(); expect(response.headers.get('cache-control')).toBe('private, no-store'); });
it('reports provider failures as unsaved without exposing tokens', async () => { const repo = new CloudRepository(session, { ...config, fetch: vi.fn(async () => { throw Error('synthetic-server-secret'); }) as typeof fetch }); const handler = createCloudHandler({ getSession: async () => session, config, repository: () => repo }); const response = await handler(new Request('https://app.example.test/api/spaces')); expect(response.status).toBe(503); expect(await response.text()).not.toContain('synthetic-server-secret'); });

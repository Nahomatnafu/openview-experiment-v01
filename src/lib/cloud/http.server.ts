import { CloudRepository, type CloudConfig } from './repository.server';
import { CloudError, requireUuid } from './contracts';
import type { VerifiedRequestSession } from '../platform/session-contract';
interface Dependencies {
    getSession(request: Request): Promise<VerifiedRequestSession | null>;
    config: CloudConfig;
    repository?: (session: VerifiedRequestSession) => CloudRepository;
}
const headers = { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie, Authorization', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
async function body(request: Request) {
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
        throw new CloudError(415, 'json_required', 'Send a JSON request.');
    if (Number(request.headers.get('content-length')) > 2097152)
        throw new CloudError(413, 'too_large', 'This tour document is too large.');
    if (!request.body)
        throw new CloudError(400, 'invalid_json', 'Missing request data.');
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
        while (true) {
            const chunk = await reader.read();
            if (chunk.done)
                break;
            length += chunk.value.length;
            if (length > 2097152) {
                await reader.cancel();
                throw new CloudError(413, 'too_large', 'This tour document is too large.');
            }
            chunks.push(chunk.value);
        }
    }
    finally {
        reader.releaseLock();
    }
    try {
        const raw = new Uint8Array(length);
        let offset = 0;
        for (const chunk of chunks) {
            raw.set(chunk, offset);
            offset += chunk.length;
        }
        const value = JSON.parse(new TextDecoder().decode(raw));
        if (!value || typeof value !== 'object' || Array.isArray(value))
            throw Error();
        return value as Record<string, unknown>;
    }
    catch {
        throw new CloudError(400, 'invalid_json', 'Invalid request data.');
    }
}
export function createCloudHandler(deps: Dependencies) {
    return async (request: Request) => {
        try {
            const session = await deps.getSession(request);
            if (!session)
                throw new CloudError(401, 'unauthenticated', 'Sign in to continue.');
            const url = new URL(request.url);
            if (!['GET', 'POST', 'PUT'].includes(request.method))
                throw new CloudError(405, 'method_not_allowed', 'Unsupported operation.');
            if (request.method !== 'GET' && request.headers.get('origin') !== url.origin)
                throw new CloudError(403, 'origin_denied', 'This request must come from OpenView.');
            const parts = url.pathname.split('/').filter(Boolean);
            if (parts[0] !== 'api' || parts[1] !== 'spaces')
                throw new CloudError(404, 'not_found', 'Not found.');
            const repo = deps.repository?.(session) ?? new CloudRepository(session, deps.config);
            let result: unknown;
            if (parts.length === 2) {
                if (request.method === 'GET')
                    result = await repo.listSpaces();
                else if (request.method === 'POST') {
                    const data = await body(request);
                    if (typeof data.name !== 'string')
                        throw new CloudError(400, 'invalid_name', 'Enter a space name.');
                    result = await repo.createSpace(requireUuid(data.tenantId), data.name);
                }
                else
                    throw new CloudError(405, 'method_not_allowed', 'Unsupported operation.');
            }
            else {
                const id = requireUuid(parts[2]);
                if (parts.length === 3 && request.method === 'GET')
                    result = await repo.loadTour(id);
                else if (parts.length === 4 && parts[3] === 'tour' && request.method === 'PUT') {
                    const data = await body(request);
                    result = await repo.saveTour(id, data.expectedRevision, data.document);
                }
                else if (parts.length === 4 && parts[3] === 'uploads' && request.method === 'POST')
                    result = await repo.reserveUpload(id, await body(request));
                else if (parts.length === 6 && parts[3] === 'uploads' && parts[5] === 'finalize' && request.method === 'POST')
                    result = await repo.finalizeUpload(id, requireUuid(parts[4]));
                else
                    throw new CloudError(404, 'not_found', 'Not found.');
            }
            return Response.json(result, { headers });
        }
        catch (error) {
            const known = error instanceof CloudError;
            return Response.json({ error: { code: known ? error.code : 'cloud_unavailable', message: known ? error.message : 'The cloud request failed. Your change was not confirmed saved.' } }, { status: known ? error.status : 503, headers });
        }
    };
}

import type { Connection, Scene } from '../model';
import { validateTour } from '../model';
export interface CloudScene extends Scene {
    originalFilename: string;
    assetId: string;
}
export interface CloudTourDocument {
    scenes: CloudScene[];
    connections: Connection[];
}
export interface CloudTourSnapshot extends CloudTourDocument {
    revision: number;
}
export const MAX_IMAGE_BYTES = 50 * 1024 * 1024;
export const VIEWER_TARGET_WIDTH = 4096;
export class CloudError extends Error {
    constructor(public readonly status: number, public readonly code: string, message: string) { super(message); }
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function requireUuid(value: unknown): string {
    if (typeof value !== 'string' || !uuid.test(value))
        throw new CloudError(400, 'invalid_id', 'Invalid identifier.');
    return value;
}
function object(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value))
        throw new CloudError(400, 'invalid_document', 'Invalid tour document.');
    return value as Record<string, unknown>;
}
function keys(value: Record<string, unknown>, allowed: string[]) {
    if (Object.keys(value).some(key => !allowed.includes(key)))
        throw new CloudError(400, 'invalid_document', 'Unexpected tour fields.');
}
function text(value: unknown): string {
    if (typeof value !== 'string' || !value.trim() || value.length > 255)
        throw new CloudError(400, 'invalid_document', 'Use a name between 1 and 255 characters.');
    return value;
}
export function validateCloudTour(value: unknown): CloudTourDocument {
    const doc = object(value);
    keys(doc, ['scenes', 'connections']);
    if (!Array.isArray(doc.scenes) || !Array.isArray(doc.connections) || doc.scenes.length > 500 || doc.connections.length > 5000
        || new TextEncoder().encode(JSON.stringify(value)).length > 2 * 1024 * 1024)
        throw new CloudError(400, 'invalid_document', 'Invalid or oversized tour.');
    const scenes = doc.scenes.map(raw => {
        const s = object(raw);
        keys(s, ['id', 'name', 'originalFilename', 'order', 'assetId']);
        if (!Number.isSafeInteger(s.order) || Number(s.order) < 0)
            throw new CloudError(400, 'invalid_document', 'Invalid scene order.');
        return { id: requireUuid(s.id), name: text(s.name), originalFilename: text(s.originalFilename), order: Number(s.order), assetId: requireUuid(s.assetId) };
    });
    const connections = doc.connections.map(raw => {
        const c = object(raw);
        keys(c, ['id', 'from', 'to', 'yaw', 'pitch', 'surface', 'size']);
        if (typeof c.yaw !== 'number' || typeof c.pitch !== 'number' || (c.surface !== 'floor' && c.surface !== 'wall') || (c.size !== undefined && typeof c.size !== 'number'))
            throw new CloudError(400, 'invalid_document', 'Invalid connection.');
        return { id: requireUuid(c.id), from: requireUuid(c.from), to: requireUuid(c.to), yaw: c.yaw, pitch: c.pitch, surface: c.surface, ...(c.size !== undefined ? { size: c.size } : {}) } as Connection;
    });
    try {
        validateTour({ id: 'walkthrough', revision: 0, scenes, connections });
    }
    catch {
        throw new CloudError(400, 'invalid_document', 'Invalid scene or connection references.');
    }
    return { scenes, connections };
}
export function requireRevision(value: unknown): number {
    if (!Number.isSafeInteger(value) || Number(value) < 0 || Number(value) >= 2147483647)
        throw new CloudError(400, 'invalid_revision', 'Invalid tour revision.');
    return Number(value);
}
export function imageDeclaration(value: unknown) {
    const input = object(value);
    keys(input, ['filename', 'contentType', 'bytes']);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(String(input.contentType)) || !Number.isSafeInteger(input.bytes) || Number(input.bytes) < 1 || Number(input.bytes) > MAX_IMAGE_BYTES)
        throw new CloudError(400, 'invalid_image', 'Choose JPEG, PNG or WebP up to 50 MB.');
    return { filename: text(input.filename), contentType: String(input.contentType), bytes: Number(input.bytes) };
}

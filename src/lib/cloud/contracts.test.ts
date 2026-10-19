import { expect, it } from 'vitest';
import { validateCloudTour, requireRevision, imageDeclaration, CloudError } from './contracts';
const a = '10000000-0000-4000-8000-000000000001', b = '10000000-0000-4000-8000-000000000002';
const scenes = [{ id: a, assetId: a, name: 'Bedroom', originalFilename: 'USquare_Edited-08.jpg', order: 0 }, { id: b, assetId: b, name: 'Closet', originalFilename: 'USquare_Edited-09.jpg', order: 1 }];
const connection = { id: '10000000-0000-4000-8000-000000000003', from: a, to: b, yaw: 179.5, pitch: -35, surface: 'floor', size: 72 };
it('keeps exact filenames, independent scene labels and hotspot geometry/size', () => { const doc = { scenes, connections: [connection] }; expect(validateCloudTour(doc)).toEqual(doc); });
it('rejects foreign graph fields, malformed identifiers and dangling or invalid links', () => {
    for (const bad of [{ scenes, connections: [{ ...connection, to: '10000000-0000-4000-8000-000000000099' }] }, { scenes, connections: [{ ...connection, size: 999 }] }, { scenes, connections: [{ ...connection, yaw: NaN }] }, { scenes, connections: [], tenantId: a }, { scenes: [{ ...scenes[0], assetId: '../escape' }], connections: [] }])
        expect(() => validateCloudTour(bad)).toThrow(CloudError);
});
it('accepts bounded original image intents and rejects SVG, byte overflow and revision coercion', () => {
    expect(imageDeclaration({ filename: 'Exact_Name-08.jpg', contentType: 'image/jpeg', bytes: 25000000 }).filename).toBe('Exact_Name-08.jpg');
    for (const contentType of ['image/svg+xml', 'text/html'])
        expect(() => imageDeclaration({ filename: 'image.jpg', contentType, bytes: 100 })).toThrow(CloudError);
    expect(() => imageDeclaration({ filename: 'large.jpg', contentType: 'image/jpeg', bytes: 52428801 })).toThrow(CloudError);
    for (const value of ['0', -1, NaN, Infinity, 1.1, 2147483647])
        expect(() => requireRevision(value)).toThrow(CloudError);
});

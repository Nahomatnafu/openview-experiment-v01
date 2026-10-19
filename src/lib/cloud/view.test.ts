import { expect, it } from 'vitest';
import { cloudViewScenes } from './view';

it('keeps navigation scene identities distinct from stored image identities', () => {
    const scene = { id: 'scene-position', assetId: 'image-version', name: 'Bedroom', originalFilename: 'Original.jpg', order: 0 };
    const result = cloudViewScenes([scene], { 'image-version': { id: 'image-version', image: '/signed-view', thumbnail: '/signed-thumb', width: 11904, height: 5952, belowTargetResolution: false } });
    expect(result[0]).toMatchObject({ id: 'scene-position', assetId: 'image-version', originalFilename: 'Original.jpg', image: '/signed-view' });
    const link = { from: 'scene-position', to: 'other-position' };
    expect(result.some(s => s.id === link.from)).toBe(true);
});

it('refuses missing or mismatched image metadata rather than substituting a scene identity', () => {
    const scene = { id: 'scene-position', assetId: 'image-version', name: 'Bedroom', originalFilename: 'Original.jpg', order: 0 };
    expect(() => cloudViewScenes([scene], {})).toThrow('unavailable');
    expect(() => cloudViewScenes([scene], { 'image-version': { id: 'wrong-image', image: '/signed-view', thumbnail: '/signed-thumb', width: 2, height: 1, belowTargetResolution: true } })).toThrow('unavailable');
});

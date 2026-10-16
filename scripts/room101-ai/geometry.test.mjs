import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraForBox, cropToUv, uvToCrop, inPolygon, validatePolygon, perspective, composite } from './geometry.mjs';
test('perspective round-trip remains registered at different headings and near seam', () => { for (const box of [[.2, .3, .3, .6], [.9, .2, .99, .5], [.01, .4, .05, .7]]) {
    const c = cameraForBox(box);
    for (const p of [[.2, .2], [.5, .5], [.8, .8]]) {
        const q = uvToCrop(...cropToUv(...p, c), c);
        assert.ok(Math.abs(q[0] - p[0]) < 1e-10);
        assert.ok(Math.abs(q[1] - p[1]) < 1e-10);
    }
} });
test('composite cannot change any pixel outside the approved spherical polygon', () => { const w = 120, h = 60, base = Buffer.alloc(w * h * 3, 50), patch = Buffer.alloc(16 * 16 * 3, 200), c = cameraForBox([.35, .3, .55, .7]), poly = [[.3, .3], [.7, .3], [.65, .7], [.3, .6]]; const r = composite(base, w, h, patch, 16, 16, c, poly); assert.ok(r.changed > 0); let outside = 0; for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
        const p = uvToCrop((x + .5) / w, (y + .5) / h, c);
        if (!p || !inPolygon(...p, poly)) {
            outside++;
            assert.deepEqual(r.data.subarray((y * w + x) * 3, (y * w + x) * 3 + 3), base.subarray((y * w + x) * 3, (y * w + x) * 3 + 3));
        }
    } assert.ok(outside > w * h * .8); assert.ok(base.every(n => n === 50)); });
test('invalid and oversized selections are rejected', () => { for (const p of [[], [[NaN, .1], [.5, .2], [.7, .8]], [[0, 0], [1, 0], [1, 1], [0, 1]], [[.1, .1], [.1, .1], [.1, .1]]])
    assert.throws(() => validatePolygon(p)); });
test('perspective extraction preserves uniform color without edge gaps', () => { const b = Buffer.alloc(120 * 60 * 3, 99); const r = perspective(b, 120, 60, cameraForBox([.93, .3, .99, .7]), 32); assert.ok(r.every(x => x === 99)); });

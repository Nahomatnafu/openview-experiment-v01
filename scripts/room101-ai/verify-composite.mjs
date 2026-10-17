import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { buildMask, maskWeight } from './mask.mjs';
import { uvToCrop, inPolygon, perspective } from './geometry.mjs';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), dir = path.join(repo, 'private-fixtures/room101-white-chairs-v01/ai-editor'), raw = process.env.OPENVIEW_RAW_DIR || 'C:/Users/15073/Pictures/OpenView x Executive Suites/Raw';
const id = process.argv[2];
if (!/^[a-f0-9-]{36}$/.test(id || ''))
    throw Error('Supply the completed job UUID.');
const m = JSON.parse(await fs.readFile(path.join(dir, id + '-manifest.json'), 'utf8'));
const report = [];
for (const side of ['Right', 'Left']) {
    const src = await fs.readFile(path.join(raw, 'Room101_' + side + '.jpg'));
    assert.equal(createHash('sha256').update(src).digest('hex'), m.selection.views[side].sourceHash);
    const original = await sharp(src).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    const output = await sharp(path.join(dir, path.basename(m.views[side].master))).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([output.info.width, output.info.height], [11904, 5952]);
    const mask = m.masks?.[side] ? buildMask(m.masks[side]) : null;
    let outsideChanged = 0, insideChanged = 0;
    const { width: w, height: h } = original.info;
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 3;
            if (original.data[i] === output.data[i] && original.data[i + 1] === output.data[i + 1] && original.data[i + 2] === output.data[i + 2])
                continue;
            const p = uvToCrop((x + .5) / w, (y + .5) / h, m.selection.views[side].camera);
            if (p && p.every(v=>v>=0&&v<1) && (mask ? maskWeight(mask,...p)>0 : inPolygon(...p, m.polygons[side])))
                insideChanged++;
            else
                outsideChanged++;
        }
    assert.equal(outsideChanged, 0);
    assert.ok(insideChanged > 0);
    const crop = perspective(output.data, w, h, m.selection.views[side].camera);
    await sharp(crop, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toFile(path.join(dir, id + '-' + side + '-review.png'));
    report.push({ side, width: w, height: h, outsideChanged, insideChanged, originalHashUnchanged: true, masterBytes: (await fs.stat(path.join(dir, path.basename(m.views[side].master)))).size });
}
await fs.writeFile(path.join(dir, id + '-verification.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));

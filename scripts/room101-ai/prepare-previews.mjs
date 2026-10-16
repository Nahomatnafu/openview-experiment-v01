import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fixture = path.join(repo, 'private-fixtures/room101-white-chairs-v01');
const raw = process.env.OPENVIEW_RAW_DIR || 'C:/Users/15073/Pictures/OpenView x Executive Suites/Raw';
const results = [];
for (const side of ['Right', 'Left']) {
    const source = path.join(raw, 'Room101_' + side + '.jpg');
    for (const [width, quality] of [[4096, 88], [4096, 93], [7680, 90]]) {
        const buffer = await sharp(source).resize(width, width / 2).jpeg({ quality, chromaSubsampling: '4:4:4' }).toBuffer();
        results.push({ side, width, height: width / 2, quality, bytes: buffer.length });
        if (width === 4096 && quality === 93)
            await fs.writeFile(path.join(fixture, 'Room101_' + side + '_original_viewer_4096.jpg'), buffer);
    }
}
await fs.writeFile(path.join(fixture, 'compression-benchmark.json'), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));

// Explicit owner-test step, never an automatic production build hook.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const project = JSON.parse(await fs.readFile(path.join(root, '.vercel/project.json'), 'utf8'));
if (project.projectId !== 'prj_jYzs9kZvMNkaVdoA4360rv2ZZiLb')
    throw Error('Owner preview assets may only be staged for the dedicated protected preview project.');

for (const directory of ['downloads', 'usquare-layout']) {
    const source = path.join(root, 'private-fixtures/vercel-preview/.vercel/output/static', directory);
    const target = path.join(root, 'public', directory);
    await fs.cp(source, target, { recursive: true });
}
const index = path.join(root, 'public/downloads/index.html');
let html = await fs.readFile(index, 'utf8');
// Next canonicalizes /downloads/ to /downloads; retain relative file links.
if (!html.includes('<base ')) html = html.replace('<head>', '<head><base href="/downloads/">');
await fs.writeFile(index, html);
console.log('Owner previews staged in Git-ignored folders. Verify all-deployment Vercel Authentication before uploading.');

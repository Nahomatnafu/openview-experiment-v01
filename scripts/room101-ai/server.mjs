import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, createHash } from 'node:crypto';
import sharp from 'sharp';
import { buildMask, maskWeight } from './mask.mjs';
import { validateLinks } from './phone-server.mjs';
import { cameraForBox, uvToCrop, perspective, composite, validatePolygon, clamp } from './geometry.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const fixture = path.join(repo, 'private-fixtures/room101-white-chairs-v01');
const dataDir = path.join(fixture, 'ai-editor');
await fs.mkdir(dataDir, { recursive: true });
const rawDir = process.env.OPENVIEW_RAW_DIR || 'C:/Users/15073/Pictures/OpenView x Executive Suites/Raw';
const envFile = process.env.OPENVIEW_ENV_FILE || path.resolve(repo, '../..', '.env.local');
const env = await fs.readFile(envFile, 'utf8').catch(() => '');
const key = process.env.OPENROUTER_API_KEY || env.match(/^OPENROUTER_API_KEY=(.*)$/m)?.[1].trim().replace(/^['"]|['"]$/g, '');
const port = Number(process.env.PORT || 3013), token = randomUUID(), SIDES = ['Right', 'Left'];
const DETECTOR = 'google/gemini-4-argon', EDITOR = 'openai/gpt-image-2.5-sunburst';
let busy = false;
async function readJson(file, fallback) { try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
}
catch (e) {
    if (e.code === 'ENOENT')
        return fallback;
    throw e;
} }
async function atomic(file, value) { const tmp = file + '.' + randomUUID() + '.tmp'; await fs.writeFile(tmp, JSON.stringify(value, null, 2)); await fs.rename(tmp, file); }
let ledger = await readJson(path.join(dataDir, 'budget.json'), { cap: 10, spent: 0.267657, reservations: [], calls: [] });
let catalog = await readJson(path.join(dataDir, 'variations.json'), { revision: 0, variations: [] });
let jobs = await readJson(path.join(dataDir, 'jobs.json'), {});
for (const j of Object.values(jobs))
    if (j.status === 'running') {
        j.status = 'failed';
        j.message = 'Server restarted. Any reserved cost remains held; inspect provider activity before retrying.';
    }
await atomic(path.join(dataDir, 'jobs.json'), jobs);
async function call(route, body, reserve) { if (!key)
    throw Error('Configure OPENROUTER_API_KEY on the server.'); if (ledger.spent + ledger.reservations.reduce((sum, r) => sum + r.amount, 0) + reserve > ledger.cap)
    throw Error('The $10 experiment budget has insufficient remaining allowance.'); const id = randomUUID(); ledger.reservations.push({ id, amount: reserve, model: body.model }); await atomic(path.join(dataDir, 'budget.json'), ledger); const response = await fetch('https://openrouter.ai/api/v1/' + route, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000) }); const result = await response.json(); if (!response.ok) {
    const held = ledger.reservations.find(r => r.id === id);
    held.httpStatus = response.status;
    held.reason = String(result.error?.message || 'Provider request failed').slice(0, 400);
    await atomic(path.join(dataDir, 'budget.json'), ledger);
    throw Error('AI provider returned ' + response.status + '. Cost reservation retained against the budget.');
} const cost = result.usage?.cost; if (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0)
    throw Error('Provider omitted valid cost. Generation stopped; reconcile activity before continuing.'); ledger.spent += cost; ledger.reservations = ledger.reservations.filter(r => r.id !== id); ledger.calls.push({ id, providerId: result.id, model: body.model, cost, time: new Date().toISOString() }); await atomic(path.join(dataDir, 'budget.json'), ledger); if (cost > reserve)
    throw Error('Provider exceeded the reserved estimate; stop and review budget.'); return result; }
const originals = Object.fromEntries(SIDES.map(s => [s, 'Room101_' + s + '_original_2560.jpg']));
function validateDetection(d) { if (!Array.isArray(d?.objects) || !d.objects.length || d.objects.length > 30)
    throw Error('Invalid object detection response.'); for (const o of d.objects) {
    if (typeof o.object_id !== 'string' || typeof o.label !== 'string' || o.label.length > 160 || !Array.isArray(o.observations))
        throw Error('Invalid object proposal.');
    for (const s of SIDES) {
        const b = o.observations.find(x => x.view.toLowerCase() === s.toLowerCase())?.bbox;
        if (!Array.isArray(b) || b.length !== 4 || b.some(n => !Number.isFinite(n) || n < 0 || n > 1) || b[0] >= b[2] || b[1] >= b[3])
            throw Error('Object needs a valid region in both views.');
    }
} return d; }
async function detect() { const prompt = 'These are Right then Left panoramas of the SAME room. Return JSON with objects array, at most 12 confidently visible shared objects. Each has object_id, label, match_confidence, matching_evidence (under 15 words), observations:[{view:"right",bbox:[x_min,y_min,x_max,y_max]},{view:"left",bbox:[...]}]. Coordinates normalized 0..1. Include table, separate boards, art above cabinet, black bag, identifiable chairs. Avoid guessing hidden objects or chair identities. Add uncertain_matches string array. Do not claim boxes are segmentation masks.'; const content = [{ type: 'text', text: prompt }]; for (const s of SIDES)
    content.push({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + (await fs.readFile(path.join(fixture, originals[s]))).toString('base64') } }); const r = await call('chat/completions', { model: DETECTOR, max_tokens: 4500, response_format: { type: 'json_object' }, messages: [{ role: 'user', content }] }, .5); if (r.choices?.[0]?.finish_reason !== 'stop')
    throw Error('Detection was incomplete. Existing results are preserved.'); const d = validateDetection(JSON.parse(r.choices[0].message.content)); d.model = DETECTOR; d.createdAt = new Date().toISOString(); await atomic(path.join(dataDir, 'detection.json'), d); return d; }
async function detection() { const d = await readJson(path.join(dataDir, 'detection.json'), null); if (d)
    return validateDetection(d); const cached = validateDetection(await readJson(path.join(fixture, 'benchmark-2026-10-16/compact/google__gemini-4-argon-objects.json'), null)); return { ...cached, model: DETECTOR, cached: true }; }
const selections = new Map();
async function select(id) { const o = (await detection()).objects.find(o => o.object_id === id); if (!o)
    throw Error('Unknown object.'); const selection = { id: randomUUID(), object: o, views: {} }; for (const s of SIDES) {
    const bbox = o.observations.find(x => x.view === s.toLowerCase()).bbox, camera = cameraForBox(bbox);
    const source = await fs.readFile(path.join(rawDir, 'Room101_' + s + '.jpg'));
    const decoded = await sharp(source).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
    const data = perspective(decoded.data, decoded.info.width, decoded.info.height, camera);
    const filename = selection.id + '-' + s + '-crop.png';
    await sharp(data, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toFile(path.join(dataDir, filename));
    const [x1, y1, x2, y2] = bbox;
    const polygon = [[x1, y1], [x2, y1], [x2, y2], [x1, y2]].map(p => uvToCrop(...p, camera).map(v => clamp(v, .01, .99)));
    selection.views[s] = { camera, polygon, crop: '/assets/' + filename, sourceHash: createHash('sha256').update(source).digest('hex') };
} selections.set(selection.id, selection); return selection; }
async function runEdit(job, body) {
    try {
        const selection = selections.get(body.selectionId);
        if (!selection)
            throw Error('Selection expired. Select the object again.');
        if (body.confirmed !== true)
            throw Error('Review both outlines before editing.');
        if (typeof body.prompt !== 'string' || body.prompt.trim().length < 5 || body.prompt.length > 1200 || typeof body.name !== 'string' || !body.name.trim() || body.name.length > 80)
            throw Error('Enter a variation name and a short edit instruction.');
        const masks = Object.fromEntries(SIDES.map(s => [s, buildMask(body.masks?.[s] || { polygon: validatePolygon(body.polygons?.[s]), strokes: [], feather: 12 })]));
        const output = { id: job.id, name: body.name.trim(), kind: 'ai', objectId: selection.object.object_id, prompt: body.prompt, createdAt: new Date().toISOString(), model: EDITOR, views: {}, selection, polygons: body.polygons, masks: body.masks, blendVersion: 2, generationCost: 0 };
        let firstResult;
        for (const s of SIDES) {
            job.message = 'Editing ' + s + ' viewpoint…';
            await atomic(path.join(dataDir, 'jobs.json'), jobs);
            const crop = await fs.readFile(path.join(dataDir, path.basename(selection.views[s].crop)));
            const other = s === 'Right' ? 'Left' : 'Right';
            const otherCrop = await fs.readFile(path.join(dataDir, path.basename(selection.views[other].crop)));
            const mask = masks[s];
            const guideRaw = await sharp(crop).removeAlpha().raw().toBuffer();
            for (let y=0;y<1024;y++) for(let x=0;x<1024;x++) { const a=mask.binary[Math.floor(y*mask.size/1024)*mask.size+Math.floor(x*mask.size/1024)]/255*.45, i=(y*1024+x)*3; for(let k=0;k<3;k++) guideRaw[i+k]=Math.round(guideRaw[i+k]*(1-a)+(k===0?255:30)*a); }
            const guide=await sharp(guideRaw,{raw:{width:1024,height:1024,channels:3}}).png().toBuffer();
            await fs.writeFile(path.join(dataDir,job.id+'-'+s+'-mask.png'),await sharp(Buffer.from(mask.alpha),{raw:{width:mask.size,height:mask.size,channels:1}}).png().toBuffer());
            const refs = [crop, otherCrop, ...(firstResult ? [firstResult] : []), guide].map(b => ({ type: 'image_url', image_url: { url: 'data:image/png;base64,' + b.toString('base64') } }));
            const prompt = 'Edit target: image 1, a real perspective photograph of Room 101. Image 2 shows the SAME physical object from the other camera and is context only.' + (firstResult ? ' Image 3 is the finished first viewpoint: match its exact object design, color, material, leaf structure and physical proportions while retaining image 1 camera perspective.' : '') + ' The LAST image is an editing guide: its red area marks permitted changes. It is not a design reference. Return image 1 edited with NO red overlay. Selected object: ' + selection.object.label + '. Requested change: ' + body.prompt + '. Preserve exact camera, framing, lens, straight lines, scale and all unselected objects. Integrate the replacement naturally into the photographed room with correct perspective, contact shadows, ambient light, reflections and occlusion behind foreground furniture. Reconstruct the old object and its shadow inside the painted area when removing it. Keep new geometry and its shadows comfortably inside the red region; retain original background near the region boundary for seamless blending. Do not move furniture or change architecture. Return ONE full square image; no collage, labels, borders, cutout, transparency or camera shift.';
            const r = await call('images', { model: EDITOR, prompt, input_references: refs, n: 1, quality: 'medium', aspect_ratio: '1:1' }, 1);
            output.generationCost += r.usage.cost;
            job.generationCost = output.generationCost;
            await atomic(path.join(dataDir, 'jobs.json'), jobs);
            const b64 = r.data?.[0]?.b64_json;
            if (!b64 || b64.length > 40000000)
                throw Error('Provider did not return a valid image.');
            const generated = Buffer.from(b64, 'base64');
            const meta = await sharp(generated).metadata();
            if (!['png', 'jpeg', 'webp'].includes(meta.format) || meta.width * meta.height > 20000000)
                throw Error('Unsupported generated image.');
            if (Math.abs(meta.width / meta.height - 1) > .02) throw Error('Provider changed the crop aspect ratio. Result rejected to avoid stretching the room.');
            const patch = await sharp(generated).resize(1024, 1024, { fit: 'cover' }).removeAlpha().toColourspace('srgb').raw().toBuffer();
            const patchPng = await sharp(patch, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toBuffer();
            if (s === 'Right')
                firstResult = patchPng;
            await fs.writeFile(path.join(dataDir, job.id + '-' + s + '-edit.png'), patchPng);
            job.message = 'Preserving full-resolution ' + s + ' room…';
            const source = await fs.readFile(path.join(rawDir, 'Room101_' + s + '.jpg'));
            if (createHash('sha256').update(source).digest('hex') !== selection.views[s].sourceHash)
                throw Error('Original changed since selection; reselect.');
            const decoded = await sharp(source).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
            const result = composite(decoded.data, decoded.info.width, decoded.info.height, patch, 1024, 1024, selection.views[s].camera, null, (x,y) => maskWeight(mask,x,y));
            if (result.changed === 0)
                throw Error('No changed pixels were returned.');
            const master = job.id + '-' + s + '-master.png', viewer = job.id + '-' + s + '-viewer.jpg';
            const reviewCrop = perspective(result.data, decoded.info.width, decoded.info.height, selection.views[s].camera);
            await sharp(reviewCrop, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toFile(path.join(dataDir, job.id + '-' + s + '-review.png'));
            await sharp(result.data, { raw: { width: decoded.info.width, height: decoded.info.height, channels: 3 } }).png().toFile(path.join(dataDir, master));
            await sharp(result.data, { raw: { width: decoded.info.width, height: decoded.info.height, channels: 3 } }).resize(4096, 2048).jpeg({ quality: 93, chromaSubsampling: '4:4:4' }).toFile(path.join(dataDir, viewer));
            output.views[s] = { master: '/assets/' + master, viewer: '/assets/' + viewer, selectedPixels: result.selected, changedPixels: result.changed, width: decoded.info.width, height: decoded.info.height };
        }
        await atomic(path.join(dataDir, job.id + '-manifest.json'), output);
        job.status = 'review';
        job.message = 'Both views are ready. Compare them, then save the variation.';
        job.result = output;
    }
    catch (e) {
        job.status = 'failed';
        job.message = e.message;
    }
    finally {
        busy = false;
        await atomic(path.join(dataDir, 'jobs.json'), jobs);
    }
}
function json(res, value, status = 200) { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(value)); }
async function body(req) { let text = ''; for await (const chunk of req) {
    text += chunk;
    if (text.length > 600000)
        throw Error('Request too large.');
} return JSON.parse(text); }
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png' };
http.createServer(async (req, res) => {
    try {
        if (!['localhost:' + port, '127.0.0.1:' + port].includes(req.headers.host))
            return json(res, { error: 'Invalid host' }, 403);
        const url = new URL(req.url, 'http://localhost:' + port), p = url.pathname;
        if (req.headers['sec-fetch-site'] === 'cross-site')
            return json(res, { error: 'Cross-site requests denied' }, 403);
        if (p.startsWith('/api/')) {
            if (req.method === 'POST') {
                if (req.headers.origin !== 'http://' + req.headers.host || req.headers['x-openview-token'] !== token)
                    return json(res, { error: 'Open the local editor before making changes.' }, 403);
            }
            if (p === '/api/state' && req.method === 'GET')
                return json(res, { token, configured: !!key, detector: DETECTOR, editor: EDITOR, budget: ledger, catalog, detection: await detection(), jobs: Object.values(jobs).map(j => ({ id: j.id, status: j.status, message: j.message })) });
            if (p === '/api/job' && req.method === 'GET')
                return json(res, jobs[url.searchParams.get('id')] || { status: 'failed', message: 'Job not found' });
            if (req.method !== 'POST')
                return json(res, { error: 'Method not allowed' }, 405);
            const b = await body(req);
            if (p === '/api/phone') {
                const runtime=await readJson(path.join(dataDir,'phone-runtime.json'),null);
                if(!runtime || runtime.expiresAt<Date.now()) throw Error('Start the phone preview with npm run studio:phone, then try again.');
                await atomic(path.join(dataDir,'phone-share.json'),{links:validateLinks(b.links),updatedAt:new Date().toISOString()});
                return json(res,{urls:runtime.urls,localUrl:runtime.localUrl,code:runtime.code,expiresAt:runtime.expiresAt});
            }
            if (p === '/api/detect' || p === '/api/select') {
                if (busy)
                    throw Error('Wait for the current operation to finish.');
                busy = true;
                try {
                    return json(res, p === '/api/detect' ? await detect() : await select(b.objectId));
                }
                finally {
                    busy = false;
                }
            }
            if (p === '/api/edit') {
                if (typeof b.id !== 'string' || !/^[a-f0-9-]{36}$/.test(b.id))
                    throw Error('Invalid job ID.');
                if (jobs[b.id])
                    return json(res, jobs[b.id]);
                if (busy)
                    throw Error('Wait for the current operation to finish.');
                busy = true;
                const job = { id: b.id, status: 'running', message: 'Preparing both views…' };
                jobs[job.id] = job;
                await atomic(path.join(dataDir, 'jobs.json'), jobs);
                json(res, job, 202);
                void runEdit(job, b);
                return;
            }
            if (p === '/api/save') {
                if (busy)
                    throw Error('Wait for the active operation.');
                const job = jobs[b.id];
                if (!job || !['review', 'saved'].includes(job.status))
                    throw Error('Both images must finish before saving.');
                if (catalog.variations.some(v => v.id === b.id))
                    return json(res, catalog);
                busy = true;
                try {
                    const next = { revision: catalog.revision + 1, variations: [...catalog.variations, job.result] };
                    await atomic(path.join(dataDir, 'variations.json'), next);
                    catalog = next;
                    job.status = 'saved';
                    job.message = 'Variation saved on this computer.';
                    await atomic(path.join(dataDir, 'jobs.json'), jobs);
                    return json(res, catalog);
                }
                finally {
                    busy = false;
                }
            }
            return json(res, { error: 'Not found' }, 404);
        }
        let file;
        if (p === '/')
            file = path.join(here, 'index.html');
        else if (['/app.mjs', '/viewer.mjs', '/style.css', '/geometry.mjs', '/mask.mjs', '/mask-editor.mjs'].includes(p))
            file = path.join(here, p.slice(1));
        else if (p === '/hotspots.css')
            file = path.join(repo, 'scripts/room101-demo/hotspots.css');
        else if (p.startsWith('/vendor/') && ['/vendor/pannellum.js', '/vendor/pannellum.css'].includes(p))
            file = path.join(fixture, 'vendor/pannellum', path.basename(p));
        else if (p.startsWith('/assets/') && /^[a-f0-9-]+-(Right|Left)-(crop|edit|review|master|viewer|mask).(png|jpg)$/.test(path.basename(p)))
            file = path.join(dataDir, path.basename(p));
        else if (p.startsWith('/photos/') && [...Object.values(originals), ...SIDES.map(s => 'Room101_' + s + '_original_viewer_4096.jpg')].includes(path.basename(p)))
            file = path.join(fixture, path.basename(p));
        else if (p.startsWith('/existing/') && /^Room101_(Right|Left)_white(_wide_art_v01)?.(jpg|png)$/.test(path.basename(p)))
            file = path.join(fixture, path.basename(p));
        else
            return json(res, { error: 'Not found' }, 404);
        const data = await fs.readFile(file);
        res.writeHead(200, { 'Content-Type': types[path.extname(file)], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" });
        res.end(data);
    }
    catch (e) {
        json(res, { error: e.code === 'ENOENT' ? 'Required local image not found.' : e.message }, 400);
    }
}).listen(port, '127.0.0.1', () => console.log('OpenView AI Studio: http://localhost:' + port));

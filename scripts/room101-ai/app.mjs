import { createTour } from './viewer.mjs';
const $ = id => document.getElementById(id), SIDES = ['Right', 'Left'];
let token, selection, polygons = {}, images = {}, drawing = {}, activePoint = {}, job, draft, app, working = false;
let links = { Right: { yaw: -105, pitch: -30, style: 'classic' }, Left: { yaw: 90, pitch: -30, style: 'classic' } }, linkError = false;
const say = (text, error = false) => { $('status').textContent = text; $('status').classList.toggle('error', error); };
try {
    const saved = localStorage.getItem('openview-ai-links');
    if (saved) {
        const parsed = JSON.parse(saved);
        for (const s of SIDES) {
            const l = parsed[s];
            if (!l || !Number.isFinite(l.yaw) || Math.abs(l.yaw) > 180 || !Number.isFinite(l.pitch) || Math.abs(l.pitch) > 90 || !['classic', 'floor', 'wall'].includes(l.style))
                throw Error('Invalid links');
        }
        links = parsed;
    }
}
catch {
    linkError = true;
}
const tour = createTour('viewer', () => say('The panorama could not be loaded.', true));
async function api(route, data) { const r = await fetch('/api/' + route, data ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-OpenView-Token': token }, body: JSON.stringify(data) } : {}); const j = await r.json(); if (!r.ok)
    throw Error(j.error || 'Request failed.'); return j; }
function setWorking(value) { working = value; for (const id of ['detect', 'select', 'generate'])
    $(id).disabled = value; updateGenerate(); }
function updateGenerate() { $('generate').disabled = working || !selection || !$('confirmed').checked || SIDES.some(s => polygons[s]?.length < 3 || drawing[s]); }
function renderOptions() { const v = $('variation').value; const options = [{ id: 'original', name: 'Original capture' }, { id: 'white', name: 'White chairs · earlier experiment' }, { id: 'art', name: 'White chairs + wider art · earlier experiment' }, ...app.catalog.variations]; if (draft && !options.some(x => x.id === draft.id))
    options.push({ ...draft, name: 'Unsaved draft · ' + draft.name }); $('variation').replaceChildren(...options.map(x => new Option(x.name, x.id))); $('variation').value = options.some(x => x.id === v) ? v : 'original'; }
function showTour(preserve = false) { const side = $('side').value, id = $('variation').value; let url = '/photos/Room101_' + side + '_original_viewer_4096.jpg'; if (id === 'white')
    url = '/existing/Room101_' + side + '_white.jpg';
else if (id === 'art')
    url = '/existing/Room101_' + side + '_white_wide_art_v01.png';
else if (id !== 'original') {
    const v = app.catalog.variations.find(v => v.id === id) || draft;
    url = v.views[side].viewer;
} $('tour-label').textContent = id === 'original' ? 'Original photograph' : 'AI concept · illustrative'; $('hotspot-style').value = links[side].style; tour.load(id + '-' + side, url, side, links, preserve); }
function renderDetection() { const previous = $('object').value; $('object').replaceChildren(...app.detection.objects.map(o => new Option(o.label + ' · ' + o.object_id, o.object_id))); if (app.detection.objects.some(o => o.object_id === previous))
    $('object').value = previous; $('detection-note').textContent = app.detection.cached ? 'Saved Gemini proposals · detect again for fresh results' : 'Gemini proposals · matching needs review'; }
function budget() { $('budget').textContent = '$' + app.budget.spent.toFixed(3) + ' used of $10 pilot budget' + (app.budget.reservations.length ? ' · cost reconciliation required' : ''); }
function draw(side) { const canvas = $(side), ctx = canvas.getContext('2d'); ctx.clearRect(0, 0, 1024, 1024); if (!images[side])
    return; ctx.drawImage(images[side], 0, 0, 1024, 1024); const p = polygons[side] || []; if (!p.length)
    return; ctx.beginPath(); p.forEach(([x, y], i) => i ? ctx.lineTo(x * 1024, y * 1024) : ctx.moveTo(x * 1024, y * 1024)); if (!drawing[side])
    ctx.closePath(); ctx.fillStyle = 'rgba(255,35,55,.25)'; ctx.strokeStyle = '#ff2340'; ctx.lineWidth = 4; ctx.fill(); ctx.stroke(); p.forEach(([x, y], i) => { ctx.beginPath(); ctx.arc(x * 1024, y * 1024, i === activePoint[side] ? 9 : 6, 0, Math.PI * 2); ctx.fillStyle = 'white'; ctx.fill(); ctx.stroke(); }); }
function resetReview() { $('confirmed').checked = false; updateGenerate(); }
async function select() { setWorking(true); say('Preparing full-resolution perspective crops…'); try {
    selection = await api('select', { objectId: $('object').value });
    polygons = Object.fromEntries(SIDES.map(s => [s, structuredClone(selection.views[s].polygon)]));
    for (const s of SIDES) {
        drawing[s] = false;
        activePoint[s] = 0;
        images[s] = new Image();
        images[s].src = selection.views[s].crop;
        await images[s].decode();
        draw(s);
        $('draw-' + s).textContent = 'Draw outline';
    }
    $('evidence').textContent = selection.object.matching_evidence + ' · Verify this match yourself.';
    resetReview();
    say('Selected in both views. Refine the red outlines and review the match.');
}
catch (e) {
    selection = null;
    say(e.message, true);
}
finally {
    setWorking(false);
} }
for (const s of SIDES) {
    const c = $(s);
    let drag = -1;
    const point = e => { const r = c.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
    c.onpointerdown = e => { if (!selection || working)
        return; const p = point(e); if (drawing[s]) {
        if (polygons[s].length >= 80)
            return;
        polygons[s].push(p);
        activePoint[s] = polygons[s].length - 1;
    }
    else {
        drag = polygons[s].findIndex(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < .04);
        if (drag < 0)
            return;
        activePoint[s] = drag;
        c.setPointerCapture(e.pointerId);
    } resetReview(); draw(s); };
    c.onpointermove = e => { if (drag < 0)
        return; polygons[s][drag] = point(e); resetReview(); draw(s); };
    c.onpointerup = c.onpointercancel = () => drag = -1;
    c.onkeydown = e => { if (!selection || working || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
        return; e.preventDefault(); const p = polygons[s][activePoint[s] || 0]; if (!p)
        return; const step = e.shiftKey ? .01 : .002; const axis = e.key.includes('Left') || e.key.includes('Right') ? 0 : 1; p[axis] = Math.max(0, Math.min(1, p[axis] + (['ArrowLeft', 'ArrowUp'].includes(e.key) ? -step : step))); resetReview(); draw(s); };
    $('draw-' + s).onclick = () => { if (!selection || working)
        return; if (!drawing[s])
        polygons[s] = []; drawing[s] = !drawing[s]; $('draw-' + s).textContent = drawing[s] ? 'Finish outline' : 'Draw outline'; resetReview(); draw(s); };
    $('undo-' + s).onclick = () => { if (!selection || working)
        return; polygons[s].pop(); resetReview(); draw(s); };
    $('reset-' + s).onclick = () => { if (!selection || working)
        return; polygons[s] = structuredClone(selection.views[s].polygon); drawing[s] = false; $('draw-' + s).textContent = 'Draw outline'; resetReview(); draw(s); };
}
async function refresh() { const current = await api('state'); app = current; token = current.token; budget(); renderOptions(); }
async function poll(id) { try {
    job = await api('job?id=' + id);
    say(job.message, job.status === 'failed');
    if (job.status === 'running') {
        setTimeout(() => poll(id), 2000);
        return;
    }
    setWorking(false);
    await refresh();
    if (job.result) {
        draft = job.result;
        for (const s of SIDES)
            $('result-' + s).src = '/assets/' + job.id + '-' + s + '-review.png';
        renderOptions();
        $('review').hidden = false;
        $('save').disabled = job.status === 'saved';
        $('job-info').textContent = 'Full-resolution masters: ' + draft.views.Right.width + ' × ' + draft.views.Right.height + '. The unchanged room uses the original pixels; inspect selection edges before saving.';
    }
}
catch (e) {
    setWorking(false);
    say('Could not check job. Reload to recover its status. ' + e.message, true);
} }
$('object').onchange = () => { selection = null; resetReview(); say('Select this object to prepare its two views.'); };
$('select').onclick = select;
$('detect').onclick = async () => { setWorking(true); say('Gemini is matching objects across both images…'); try {
    app.detection = await api('detect', {});
    selection = null;
    polygons = {};
    images = {};
    SIDES.forEach(draw);
    resetReview();
    renderDetection();
    await refresh();
    say('Fresh Gemini proposals ready. Select one and review both outlines.');
}
catch (e) {
    say(e.message, true);
}
finally {
    setWorking(false);
} };
$('confirmed').onchange = updateGenerate;
$('generate').onclick = async () => { if (!selection || !$('confirmed').checked)
    return; if (!$('name').value.trim() || $('prompt').value.trim().length < 5) {
    say('Enter a variation name and edit instruction.', true);
    return;
} setWorking(true); $('review').hidden = true; try {
    job = await api('edit', { id: crypto.randomUUID(), selectionId: selection.id, polygons, confirmed: true, name: $('name').value, prompt: $('prompt').value });
    void poll(job.id);
}
catch (e) {
    setWorking(false);
    say(e.message, true);
} };
$('preview').onclick = () => { $('variation').value = draft.id; showTour(true); document.querySelector('.tour').scrollIntoView({ behavior: 'smooth' }); };
$('before').onclick = () => { $('variation').value = 'original'; showTour(true); };
$('save').onclick = async () => { if (!job)
    return; $('save').disabled = true; try {
    app.catalog = await api('save', { id: job.id });
    renderOptions();
    $('variation').value = job.id;
    showTour(true);
    say('New variation saved on this computer. Both images share the same connections.');
}
catch (e) {
    $('save').disabled = false;
    say('Not saved: ' + e.message, true);
} };
$('variation').onchange = () => { showTour(true); const saved=app.catalog.variations.find(v=>v.id===$('variation').value); if(saved) void poll(saved.id); };
$('side').onchange = () => showTour();
$('walk').onclick = () => { $('side').value = $('side').value === 'Right' ? 'Left' : 'Right'; showTour(); };
function saveLink(position) { if (linkError) {
    say('Saved connections could not be opened. Repair local storage before editing.', true);
    return;
} const s = $('side').value, next = structuredClone(links); try { next[s] = { ...next[s], ...(position ? tour.camera() : {}), style: $('hotspot-style').value };
    localStorage.setItem('openview-ai-links', JSON.stringify(next));
    links = next;
    showTour(true);
    say('Connection saved for every variation.');
}
catch (e) {
    say('Connection not saved: ' + e.message, true);
} }
$('place').onclick = () => saveLink(true);
$('hotspot-style').onchange = () => saveLink(false);
try {
    await refresh();
    renderDetection();
    showTour();
    if (linkError)
        say('Connections could not be restored; editing them is disabled.', true);
    else
        say('Ready. Choose a Gemini object proposal to begin.');
    const recover = [...app.jobs].reverse().find(j => ['running', 'review'].includes(j.status));
    if (recover) {
        setWorking(recover.status === 'running');
        void poll(recover.id);
    }
}
catch (e) {
    say('Studio could not load: ' + e.message, true);
    setWorking(true);
}

import { createTour } from './viewer.mjs';
import { createMaskEditor } from './mask-editor.mjs';
const $ = id => document.getElementById(id), SIDES = ['Right', 'Left'];
let token, selection, job, draft, app, working = false;
let links = { Right: { yaw: -105, pitch: -30, style: 'kuula' }, Left: { yaw: 90, pitch: -30, style: 'kuula' } }, linkError = false;
const say = (text, error = false) => { for (const id of ['status','edit-status']) { $(id).textContent = text; $(id).classList.toggle('error', error); } };
try {
    const saved = localStorage.getItem('openview-ai-links');
    if (saved) {
        const parsed = JSON.parse(saved);
        for (const s of SIDES) {
            const l = parsed[s];
            if (!l || !Number.isFinite(l.yaw) || Math.abs(l.yaw) > 180 || !Number.isFinite(l.pitch) || Math.abs(l.pitch) > 90 || !['classic', 'kuula', 'floor', 'wall'].includes(l.style))
                throw Error('Invalid links');
        }
        for (const s of SIDES) if (parsed[s].style === 'classic') parsed[s].style = 'kuula';
        links = parsed;
    }
}
catch {
    linkError = true;
}
const tour = createTour('viewer', () => say('The panorama could not be loaded.', true));
async function api(route, data) { const r = await fetch('/api/' + route, data ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-OpenView-Token': token }, body: JSON.stringify(data) } : {}); const j = await r.json(); if (!r.ok)
    throw Error(j.error || 'Request failed.'); return j; }
function setWorking(value) { working = value; for (const id of ['detect', 'select', 'object']) $(id).disabled = value; for (const control of document.querySelectorAll('#selection-workspace button, #selection-workspace input, #selection-workspace textarea')) control.disabled=value; $('generate').textContent=value?'Working on both views…':'Generate both views'; updateGenerate(); }
function updateGenerate() { $('generate').disabled = working || !selection || !$('confirmed').checked || SIDES.some(s => !editors[s].ready()); }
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
function budget() {
 const imageCalls=app.budget.calls.filter(c=>c.model===app.editor),last=imageCalls.at(-1);
 $('budget').textContent='Pilot total: $'+app.budget.spent.toFixed(3)+' / $'+app.budget.cap+' · Last image: '+(last?'$'+last.cost.toFixed(3):'none yet')+(app.budget.reservations.length?' · $'+app.budget.reservations.reduce((n,r)=>n+r.amount,0).toFixed(2)+' held for reconciliation':'');
}
const editors=Object.fromEntries(SIDES.map(s=>[s,createMaskEditor(s,()=>resetReview(),()=>working)]));
$('feather').oninput=()=>{ $('feather-value').textContent=$('feather').value+' px'; SIDES.forEach(s=>editors[s].softness(Number($('feather').value))); };
function resetReview() { $('confirmed').checked = false; updateGenerate(); }
async function select() { $('review').hidden=true; setWorking(true); say('Preparing full-resolution perspective crops…'); try {
    selection = await api('select', { objectId: $('object').value });
    for (const s of SIDES) await editors[s].load(selection.views[s]);
    $('selection-workspace').hidden=false;
    $('evidence').textContent = selection.object.matching_evidence + ' · Verify this match yourself.';
    resetReview();
    say('Paint the area that may change in both views. Include room for the new shape and its shadow.');
}
catch (e) {
    selection = null;
    say(e.message, true);
}
finally {
    setWorking(false);
} }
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
        $('job-info').textContent = 'Full-resolution masters: ' + draft.views.Right.width + ' × ' + draft.views.Right.height + '. Protected room pixels stay original. Inspect edges and shadows before saving.' + (Number.isFinite(draft.generationCost) ? ' This two-view edit cost $' + draft.generationCost.toFixed(3) + '.' : '');
    }
}
catch (e) {
    setWorking(false);
    say('Could not check job. Reload to recover its status. ' + e.message, true);
} }
$('object').onchange = () => { selection = null; $('selection-workspace').hidden=true; resetReview(); say('Select this object to prepare its two views.'); };
$('select').onclick = select;
$('detect').onclick = async () => { setWorking(true); say('Gemini is matching objects across both images…'); try {
    app.detection = await api('detect', {});
    selection = null;
    $('selection-workspace').hidden=true;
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
} setWorking(true); say('Starting the two-view edit…'); $('review').hidden = true; try {
    job = await api('edit', { id: crypto.randomUUID(), selectionId: selection.id, masks: Object.fromEntries(SIDES.map(s=>[s,editors[s].getSpec()])), confirmed: true, name: $('name').value, prompt: $('prompt').value });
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
$('variation').onchange = () => { showTour(true); const saved=app.catalog.variations.find(v=>v.id===$('variation').value); if(saved && !working) void poll(saved.id); };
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

$('phone').onclick=async()=>{ $('phone').disabled=true;try{const phone=await api('phone',{links});$('phone-links').replaceChildren(...phone.urls.map(url=>{const a=document.createElement('a');a.href=url;a.textContent=url;a.target='_blank';a.rel='noopener';return a;}));if(!phone.urls.length)$('phone-links').textContent='No private Wi-Fi address found. Connect this computer to your Wi-Fi and restart the phone preview.';$('phone-code').textContent=phone.code;$('phone-expiry').textContent='Expires '+new Date(phone.expiresAt).toLocaleTimeString()+'. Use this code only on your own devices.';$('phone-dialog').showModal();}catch(e){say(e.message,true);}finally{$('phone').disabled=false;}};

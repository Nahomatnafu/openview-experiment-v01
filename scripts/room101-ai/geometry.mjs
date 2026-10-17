export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export function cameraForBox(b) { const [x1, y1, x2, y2] = b; return { yaw: ((x1 + x2) / 2 - .5) * 2 * Math.PI, pitch: (.5 - (y1 + y2) / 2) * Math.PI, fov: clamp(Math.max((x2 - x1) * 360, (y2 - y1) * 180) * 1.65, 20, 110) * Math.PI / 180 }; }
export function uvToCrop(u, v, c) { const yaw = (u - .5) * 2 * Math.PI - c.yaw, p = (.5 - v) * Math.PI; const x = Math.cos(p) * Math.sin(yaw), y = Math.sin(p) * Math.cos(c.pitch) - Math.cos(p) * Math.cos(yaw) * Math.sin(c.pitch), z = Math.sin(p) * Math.sin(c.pitch) + Math.cos(p) * Math.cos(yaw) * Math.cos(c.pitch), t = Math.tan(c.fov / 2); return z <= 0 ? null : [.5 + x / (2 * z * t), .5 - y / (2 * z * t)]; }
export function cropToUv(x, y, c) { const t = Math.tan(c.fov / 2), a = (2 * x - 1) * t, b = (1 - 2 * y) * t, z = Math.cos(c.pitch) - b * Math.sin(c.pitch), up = Math.sin(c.pitch) + b * Math.cos(c.pitch), yaw = Math.atan2(a, z) + c.yaw, pitch = Math.atan2(up, Math.hypot(a, z)); return [((yaw / (2 * Math.PI) + .5) % 1 + 1) % 1, .5 - pitch / Math.PI]; }
export function inPolygon(x, y, p) { let inside = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = p[i], [c, d] = p[j];
    if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a)
        inside = !inside;
} return inside; }
export function validatePolygon(p) { if (!Array.isArray(p) || p.length < 3 || p.length > 80 || p.some(q => !Array.isArray(q) || q.length !== 2 || q.some(n => !Number.isFinite(n) || n < 0 || n > 1)))
    throw Error('Draw a valid outline with 3–80 points.'); const area = Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2; if (area < .0001 || area > .85)
    throw Error('Selection is too small or covers too much of the crop.'); return p; }
export function sample(rgb, w, h, u, v) { const fx = ((u * w - .5) % w + w) % w, fy = clamp(v * h - .5, 0, h - 1), x = Math.floor(fx), y = Math.floor(fy), dx = fx - x, dy = fy - y; return [0, 1, 2].map(k => rgb[(y * w + x) * 3 + k] * (1 - dx) * (1 - dy) + rgb[(y * w + (x + 1) % w) * 3 + k] * dx * (1 - dy) + rgb[(Math.min(y + 1, h - 1) * w + x) * 3 + k] * (1 - dx) * dy + rgb[(Math.min(y + 1, h - 1) * w + (x + 1) % w) * 3 + k] * dx * dy); }
export function perspective(rgb, w, h, c, size = 1024) { const out = Buffer.alloc(size * size * 3); for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
        const uv = cropToUv((x + .5) / size, (y + .5) / size, c), color = sample(rgb, w, h, ...uv), i = (y * size + x) * 3;
        for (let k = 0; k < 3; k++)
            out[i + k] = Math.round(color[k]);
    } return out; }
export function composite(rgb, w, h, patch, pw, ph, c, polygon, weight) { if (!weight) validatePolygon(polygon); const out = Buffer.from(rgb); let changed = 0, selected = 0; for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
        const xy = uvToCrop((x + .5) / w, (y + .5) / h, c);
        if (!xy || xy.some(n => n < 0 || n >= 1) || (!weight && !inPolygon(...xy, polygon)))
            continue;
        const alpha = weight ? weight(...xy) : 1;
        if (alpha <= 0) continue;
        selected++;
        const color = sample(patch, pw, ph, ...xy), i = (y * w + x) * 3;
        let diff = false;
        for (let k = 0; k < 3; k++) {
            out[i + k] = Math.round(rgb[i + k] * (1 - alpha) + color[k] * alpha);
            diff ||= out[i + k] !== rgb[i + k];
        }
        if (diff)
            changed++;
    } return { data: out, selected, changed }; }

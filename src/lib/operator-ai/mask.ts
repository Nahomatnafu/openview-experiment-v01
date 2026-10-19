// Brush selection anchored to the crop's normalized coordinates (not screen
// pixels), ported from the Studio mask (scripts/room101-ai/mask.mjs).
// Isomorphic.

export interface Stroke {
  mode: "add" | "subtract";
  /** Fraction of the crop width. */
  radius: number;
  points: [number, number][];
}

export interface MaskSpec {
  strokes: Stroke[];
  /** Inward edge softness in pixels at a 1024-pixel crop. */
  feather: number;
}

export const MASK_SIZE = 1024;
export const MAX_STROKES = 300;
export const MAX_POINTS = 10000;

export class MaskError extends Error {}

export function validateMask(value: unknown): MaskSpec {
  const spec = value as Partial<MaskSpec> | null;
  if (!spec || typeof spec !== "object" || Object.keys(spec).some((k) => k !== "strokes" && k !== "feather"))
    throw new MaskError("Invalid selection.");
  if (!Array.isArray(spec.strokes) || spec.strokes.length === 0 || spec.strokes.length > MAX_STROKES)
    throw new MaskError("Paint a selection first (at most 300 strokes).");
  if (typeof spec.feather !== "number" || !Number.isFinite(spec.feather) || spec.feather < 0 || spec.feather > 32)
    throw new MaskError("Edge softness must be between 0 and 32 pixels.");
  let count = 0;
  const strokes = spec.strokes.map((raw) => {
    const s = raw as Partial<Stroke>;
    if (!s || typeof s !== "object" || Object.keys(s).some((k) => !["mode", "radius", "points"].includes(k)) ||
        (s.mode !== "add" && s.mode !== "subtract") || typeof s.radius !== "number" ||
        !Number.isFinite(s.radius) || s.radius < 0.002 || s.radius > 0.2 || !Array.isArray(s.points) || s.points.length === 0)
      throw new MaskError("Invalid brush stroke.");
    count += s.points.length;
    if (count > MAX_POINTS) throw new MaskError("Selection too complex. Undo or clear some strokes.");
    for (const p of s.points)
      if (!Array.isArray(p) || p.length !== 2 || p.some((n) => typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 1))
        throw new MaskError("Invalid brush point.");
    return { mode: s.mode, radius: s.radius, points: s.points.map((p) => [p[0], p[1]] as [number, number]) };
  });
  if (!strokes.some((s) => s.mode === "add")) throw new MaskError("Paint a selection first.");
  return { strokes, feather: spec.feather };
}

/** Binary raster in paint order: later subtract strokes erase earlier paint. */
export function rasterizeMask(spec: MaskSpec, size = MASK_SIZE): Uint8Array {
  const data = new Uint8Array(size * size);
  const dab = (x: number, y: number, r: number, value: number) => {
    for (let iy = Math.max(0, Math.floor(y - r)); iy < Math.min(size, Math.ceil(y + r)); iy++)
      for (let ix = Math.max(0, Math.floor(x - r)); ix < Math.min(size, Math.ceil(x + r)); ix++)
        if ((ix + 0.5 - x) ** 2 + (iy + 0.5 - y) ** 2 <= r * r) data[iy * size + ix] = value;
  };
  for (const stroke of spec.strokes) {
    const r = stroke.radius * size, value = stroke.mode === "subtract" ? 0 : 255;
    let prev = stroke.points[0];
    dab(prev[0] * size, prev[1] * size, r, value);
    for (const p of stroke.points.slice(1)) {
      const n = Math.max(1, Math.ceil((Math.hypot(p[0] - prev[0], p[1] - prev[1]) * size) / Math.max(1, r * 0.4)));
      for (let i = 1; i <= n; i++)
        dab((prev[0] + ((p[0] - prev[0]) * i) / n) * size, (prev[1] + ((p[1] - prev[1]) * i) / n) * size, r, value);
      prev = p;
    }
  }
  return data;
}

/** Inward distance feather: unselected pixels stay exactly zero. */
export function featherMask(binary: Uint8Array, size: number, pixels: number): Uint8Array {
  if (!pixels) return Uint8Array.from(binary);
  const d = new Float32Array(binary.length), diag = Math.SQRT2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) d[y * size + x] = binary[y * size + x] ? Math.min(x + 1, y + 1, size - x, size - y, 1e6) : 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      if (x) d[i] = Math.min(d[i], d[i - 1] + 1);
      if (y) d[i] = Math.min(d[i], d[i - size] + 1);
      if (x && y) d[i] = Math.min(d[i], d[i - size - 1] + diag);
      if (x < size - 1 && y) d[i] = Math.min(d[i], d[i - size + 1] + diag);
    }
  for (let y = size - 1; y >= 0; y--)
    for (let x = size - 1; x >= 0; x--) {
      const i = y * size + x;
      if (x < size - 1) d[i] = Math.min(d[i], d[i + 1] + 1);
      if (y < size - 1) d[i] = Math.min(d[i], d[i + size] + 1);
      if (x < size - 1 && y < size - 1) d[i] = Math.min(d[i], d[i + size + 1] + diag);
      if (x && y < size - 1) d[i] = Math.min(d[i], d[i + size - 1] + diag);
    }
  return Uint8Array.from(d, (v) => {
    const t = Math.min(1, Math.max(0, (v - 0.5) / pixels));
    return Math.round(255 * t * t * (3 - 2 * t));
  });
}

export interface BuiltMask {
  binary: Uint8Array;
  alpha: Uint8Array;
  size: number;
  selected: number;
  /** Normalized bounding box of the selection [x0, y0, x1, y1]. */
  bounds: [number, number, number, number];
}

export function buildMask(spec: MaskSpec, size = MASK_SIZE): BuiltMask {
  const binary = rasterizeMask(spec, size);
  let selected = 0, x0 = size, y0 = size, x1 = -1, y1 = -1;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if (binary[y * size + x]) {
        selected++;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
  if (selected < size * size * 0.0001 || selected > size * size * 0.85)
    throw new MaskError("Paint an area covering less than 85% of the view.");
  // A selection touching the crop edge cannot hold a complete replacement and
  // its blend border; it would also leave a visible straight cut.
  const edge = 2 * (size / 512);
  if (x0 < edge || y0 < edge || x1 >= size - edge || y1 >= size - edge)
    throw new MaskError("The selection reaches the edge of the view. Erase a little at its border or widen the view.");
  return {
    binary,
    alpha: featherMask(binary, size, (spec.feather * size) / 1024),
    size,
    selected,
    bounds: [x0 / size, y0 / size, (x1 + 1) / size, (y1 + 1) / size],
  };
}

/** Feathered weight in [0,1] at crop coordinates; 0 outside the selection. */
export function maskWeight(mask: BuiltMask, x: number, y: number): number {
  const size = mask.size;
  const ix = Math.min(size - 1, Math.max(0, Math.floor(x * size)));
  const iy = Math.min(size - 1, Math.max(0, Math.floor(y * size)));
  if (!mask.binary[iy * size + ix]) return 0;
  const fx = Math.max(0, Math.min(size - 1, x * size - 0.5)), fy = Math.max(0, Math.min(size - 1, y * size - 0.5));
  const a = Math.floor(fx), b = Math.floor(fy), dx = fx - a, dy = fy - b;
  const at = (px: number, py: number) => mask.alpha[Math.min(size - 1, py) * size + Math.min(size - 1, px)] / 255;
  return at(a, b) * (1 - dx) * (1 - dy) + at(a + 1, b) * dx * (1 - dy) + at(a, b + 1) * (1 - dx) * dy + at(a + 1, b + 1) * dx * dy;
}

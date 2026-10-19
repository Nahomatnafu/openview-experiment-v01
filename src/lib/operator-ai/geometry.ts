// Engine-independent equirectangular <-> perspective-crop geometry, ported
// from the local Studio (scripts/room101-ai/geometry.mjs) and extended with
// seam/pole-aware footprints. Isomorphic: no Node or DOM APIs.
//
// Coordinates: u in [0,1) left->right across 360 degrees of yaw (u = 0.5 is
// yaw 0); v in [0,1] top (pitch +90) -> bottom (pitch -90). Crop x,y in [0,1)
// with y down. Camera angles are degrees, like scene connections.

export interface Camera {
  yaw: number;
  pitch: number;
  fov: number;
}

interface Radians {
  yaw: number;
  pitch: number;
  fov: number;
}

const rad = Math.PI / 180;
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export function validateCamera(value: unknown): Camera {
  const c = value as Partial<Camera> | null;
  if (!c || typeof c !== "object" || Object.keys(c).some((k) => !["yaw", "pitch", "fov"].includes(k)))
    throw new Error("Invalid view.");
  const { yaw, pitch, fov } = c;
  if (typeof yaw !== "number" || typeof pitch !== "number" || typeof fov !== "number" ||
      !Number.isFinite(yaw) || !Number.isFinite(pitch) || !Number.isFinite(fov) ||
      yaw < -180 || yaw > 180 || pitch < -90 || pitch > 90 || fov < 20 || fov > 110)
    throw new Error("Invalid view: yaw -180..180, pitch -90..90, field of view 20..110 degrees.");
  return { yaw, pitch, fov };
}

function radians(c: Camera): Radians {
  return { yaw: c.yaw * rad, pitch: c.pitch * rad, fov: c.fov * rad };
}

/** Equirect (u,v) -> crop (x,y), or null when behind the camera. */
export function uvToCrop(u: number, v: number, camera: Camera): [number, number] | null {
  const c = radians(camera);
  const yaw = (u - 0.5) * 2 * Math.PI - c.yaw;
  const p = (0.5 - v) * Math.PI;
  const x = Math.cos(p) * Math.sin(yaw);
  const y = Math.sin(p) * Math.cos(c.pitch) - Math.cos(p) * Math.cos(yaw) * Math.sin(c.pitch);
  const z = Math.sin(p) * Math.sin(c.pitch) + Math.cos(p) * Math.cos(yaw) * Math.cos(c.pitch);
  const t = Math.tan(c.fov / 2);
  return z <= 1e-9 ? null : [0.5 + x / (2 * z * t), 0.5 - y / (2 * z * t)];
}

/** Crop (x,y) -> equirect (u,v), u wrapped into [0,1). */
export function cropToUv(x: number, y: number, camera: Camera): [number, number] {
  const c = radians(camera);
  const t = Math.tan(c.fov / 2);
  const a = (2 * x - 1) * t;
  const b = (1 - 2 * y) * t;
  const z = Math.cos(c.pitch) - b * Math.sin(c.pitch);
  const up = Math.sin(c.pitch) + b * Math.cos(c.pitch);
  const yaw = Math.atan2(a, z) + c.yaw;
  const pitch = Math.atan2(up, Math.hypot(a, z));
  return [((yaw / (2 * Math.PI) + 0.5) % 1 + 1) % 1, 0.5 - pitch / Math.PI];
}

/** Bilinear sample with horizontal wrap across the 0/360 seam and clamped poles. */
export function sample(data: ArrayLike<number>, w: number, h: number, channels: number, u: number, v: number, out: number[]) {
  const fx = ((u * w - 0.5) % w + w) % w;
  const fy = clamp(v * h - 0.5, 0, h - 1);
  const x0 = Math.floor(fx), y0 = Math.floor(fy), dx = fx - x0, dy = fy - y0;
  const x1 = (x0 + 1) % w, y1 = Math.min(y0 + 1, h - 1);
  for (let k = 0; k < channels; k++)
    out[k] =
      data[(y0 * w + x0) * channels + k] * (1 - dx) * (1 - dy) +
      data[(y0 * w + x1) * channels + k] * dx * (1 - dy) +
      data[(y1 * w + x0) * channels + k] * (1 - dx) * dy +
      data[(y1 * w + x1) * channels + k] * dx * dy;
}

/** Extract a square perspective crop (channels-per-pixel preserved). */
export function perspective(
  data: ArrayLike<number>, w: number, h: number, channels: number, camera: Camera, size: number,
  target?: Uint8Array | Uint8ClampedArray,
): Uint8Array | Uint8ClampedArray {
  const out = target ?? new Uint8Array(size * size * channels);
  const color: number[] = [];
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [u, v] = cropToUv((x + 0.5) / size, (y + 0.5) / size, camera);
      sample(data, w, h, channels, u, v, color);
      const i = (y * size + x) * channels;
      for (let k = 0; k < channels; k++) out[i + k] = Math.round(color[k]);
    }
  return out;
}

export interface Footprint {
  /** First equirect row and row count. */
  y: number;
  height: number;
  /** First equirect column (0..w-1) and column count; columns wrap modulo w. */
  x: number;
  width: number;
  containsPole: boolean;
}

/**
 * Equirect pixels the crop can touch. Extremes of a simply connected region
 * lie on its boundary, so sampling the crop border bounds it; a crop that
 * contains a pole covers every yaw and extends to that image edge.
 */
export function footprint(w: number, h: number, camera: Camera, samples = 256): Footprint {
  const border: [number, number][] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    border.push(cropToUv(t, 0, camera), cropToUv(t, 1, camera), cropToUv(0, t, camera), cropToUv(1, t, camera));
  }
  const inside = (p: [number, number] | null) => p !== null && p[0] >= 0 && p[0] <= 1 && p[1] >= 0 && p[1] <= 1;
  const north = inside(uvToCrop(0.5, 0, camera));
  const south = inside(uvToCrop(0.5, 1, camera));
  let vMin = Math.min(...border.map((p) => p[1]));
  let vMax = Math.max(...border.map((p) => p[1]));
  if (north) vMin = 0;
  if (south) vMax = 1;
  const y = clamp(Math.floor(vMin * h) - 1, 0, h - 1);
  const yEnd = clamp(Math.ceil(vMax * h) + 1, 1, h);
  if (north || south) return { y, height: yEnd - y, x: 0, width: w, containsPole: true };
  const center = ((camera.yaw / 360 + 0.5) % 1 + 1) % 1;
  const offsets = border.map((p) => {
    let d = p[0] - center;
    d -= Math.round(d);
    return d;
  });
  const lo = Math.min(...offsets), hi = Math.max(...offsets);
  const width = Math.min(w, Math.ceil((hi - lo) * w) + 3);
  const x = (((Math.floor((center + lo) * w) - 1) % w) + w) % w;
  return { y, height: yEnd - y, x, width, containsPole: false };
}

/** Angular resolution at the crop center, pixels per degree. */
export function cropPixelsPerDegree(size: number, fovDegrees: number): number {
  return size / (2 * Math.tan((fovDegrees * rad) / 2)) * rad;
}

export function equirectPixelsPerDegree(width: number): number {
  return width / 360;
}

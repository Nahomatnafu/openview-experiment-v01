import { describe, expect, it } from "vitest";
import { applyPatch, buildPatch } from "./composite";
import { cropPixelsPerDegree, cropToUv, equirectPixelsPerDegree, footprint, perspective, uvToCrop, validateCamera } from "./geometry";
import { buildMask, maskWeight, MaskError, validateMask, type MaskSpec } from "./mask";

const W = 360, H = 180;
function gradient(): Uint8Array {
  const rgb = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      rgb[i] = x % 256;
      rgb[i + 1] = y;
      rgb[i + 2] = (x * 7 + y * 3) % 256;
    }
  return rgb;
}
const blob: MaskSpec = { strokes: [{ mode: "add", radius: 0.15, points: [[0.5, 0.5]] }], feather: 16 };

function patchFor(camera: { yaw: number; pitch: number; fov: number }, spec = blob) {
  const size = 64;
  const generated = new Uint8Array(size * size * 3).fill(250);
  const mask = buildMask(validateMask(spec), 256);
  return { patch: buildPatch(W, H, camera, generated, size, 3, mask), mask };
}

describe("projection", () => {
  it("round-trips crop and panorama coordinates at many headings, across the seam and near poles", () => {
    for (const camera of [{ yaw: 0, pitch: 0, fov: 90 }, { yaw: 179, pitch: 10, fov: 60 }, { yaw: -178, pitch: -40, fov: 100 }, { yaw: 45, pitch: 85, fov: 80 }, { yaw: -90, pitch: -88, fov: 110 }])
      for (const p of [[0.1, 0.1], [0.5, 0.5], [0.9, 0.7]] as const) {
        const q = uvToCrop(...cropToUv(p[0], p[1], camera), camera)!;
        expect(q[0]).toBeCloseTo(p[0], 9);
        expect(q[1]).toBeCloseTo(p[1], 9);
      }
  });

  it("rejects out-of-range or extra camera fields", () => {
    for (const bad of [{ yaw: 0, pitch: 0, fov: 10 }, { yaw: 200, pitch: 0, fov: 90 }, { yaw: 0, pitch: 91, fov: 90 }, { yaw: 0, pitch: 0, fov: 90, roll: 1 }, { yaw: NaN, pitch: 0, fov: 90 }, null])
      expect(() => validateCamera(bad)).toThrow();
  });

  it("extracts a uniform panorama without seam gaps", () => {
    const flat = new Uint8Array(W * H * 3).fill(99);
    expect([...perspective(flat, W, H, 3, { yaw: 179, pitch: 0, fov: 60 }, 32)].every((n) => n === 99)).toBe(true);
    expect([...perspective(flat, W, H, 3, { yaw: 0, pitch: 89, fov: 90 }, 32)].every((n) => n === 99)).toBe(true);
  });

  it("bounds footprints that wrap the seam and that contain a pole", () => {
    const seam = footprint(W, H, { yaw: 180, pitch: 0, fov: 60 });
    expect(seam.containsPole).toBe(false);
    expect(seam.x + seam.width).toBeGreaterThan(W); // wraps
    expect(seam.width).toBeLessThan(W / 2);
    const pole = footprint(W, H, { yaw: 30, pitch: 80, fov: 60 });
    expect(pole).toMatchObject({ containsPole: true, y: 0, x: 0, width: W });
    // Every pixel whose direction lands inside the crop lies within the footprint.
    for (const camera of [{ yaw: 180, pitch: 0, fov: 60 }, { yaw: -170, pitch: -60, fov: 100 }, { yaw: 30, pitch: 80, fov: 60 }]) {
      const f = footprint(W, H, camera);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const p = uvToCrop((x + 0.5) / W, (y + 0.5) / H, camera);
          if (!p || p[0] < 0 || p[0] >= 1 || p[1] < 0 || p[1] >= 1) continue;
          expect(y >= f.y && y < f.y + f.height).toBe(true);
          expect(((x - f.x) % W + W) % W).toBeLessThan(f.width);
        }
    }
  });

  it("reports angular density honestly", () => {
    expect(equirectPixelsPerDegree(11904)).toBeCloseTo(33.07, 2);
    expect(cropPixelsPerDegree(2048, 90)).toBeCloseTo(17.87, 2);
    expect(cropPixelsPerDegree(4096, 90)).toBeGreaterThan(equirectPixelsPerDegree(4096 * 2) * 0.9);
  });
});

describe("feathered patch compositing", () => {
  for (const camera of [{ yaw: 0, pitch: 0, fov: 80 }, { yaw: 180, pitch: 5, fov: 70 }, { yaw: 10, pitch: -86, fov: 90 }])
    it(`changes only selected pixels and preserves every other byte (yaw ${camera.yaw}, pitch ${camera.pitch})`, { timeout: 60000 }, () => {
      const original = gradient();
      const copy = Uint8Array.from(original);
      const { patch, mask } = patchFor(camera);
      expect(patch.touched).toBeGreaterThan(0);
      expect(patch.full).toBeGreaterThan(0);
      expect(patch.touched).toBeGreaterThan(patch.full); // feathered edge exists
      const changed = applyPatch(copy, W, H, patch);
      expect(changed).toBeGreaterThan(0);
      let soft = 0;
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const p = uvToCrop((x + 0.5) / W, (y + 0.5) / H, camera);
          const weight = p && p[0] >= 0 && p[0] < 1 && p[1] >= 0 && p[1] < 1 ? maskWeight(mask, p[0], p[1]) : 0;
          const i = (y * W + x) * 3;
          if (Math.round(weight * 255) === 0)
            expect([copy[i], copy[i + 1], copy[i + 2]]).toEqual([original[i], original[i + 1], original[i + 2]]);
          else if (weight < 1 && copy[i + 1] !== 250 && copy[i + 1] !== original[i + 1]) soft++;
        }
      expect(soft).toBeGreaterThan(0);
    });

  it("subtract strokes protect pixels inside a painted area", () => {
    const spec: MaskSpec = { strokes: [{ mode: "add", radius: 0.2, points: [[0.5, 0.5]] }, { mode: "subtract", radius: 0.05, points: [[0.5, 0.5]] }], feather: 4 };
    const mask = buildMask(validateMask(spec), 256);
    expect(maskWeight(mask, 0.5, 0.5)).toBe(0);
    expect(maskWeight(mask, 0.62, 0.5)).toBeGreaterThan(0);
  });

  it("applying a patch twice from its stored tile is deterministic", () => {
    const { patch } = patchFor({ yaw: 180, pitch: 0, fov: 60 });
    const a = gradient(), b = gradient();
    applyPatch(a, W, H, patch);
    applyPatch(b, W, H, { x: patch.x, y: patch.y, width: patch.width, height: patch.height, rgba: Uint8Array.from(patch.rgba) });
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it("rejects empty, unbounded, malicious and edge-clipped selections", () => {
    const bad: unknown[] = [
      null,
      { strokes: [], feather: 4 },
      { strokes: [{ mode: "subtract", radius: 0.1, points: [[0.5, 0.5]] }], feather: 4 },
      { strokes: [{ mode: "add", radius: 9, points: [[0.5, 0.5]] }], feather: 4 },
      { strokes: [{ mode: "add", radius: 0.1, points: [[Infinity, 0.5]] }], feather: 4 },
      { strokes: [{ mode: "paint", radius: 0.1, points: [[0.5, 0.5]] }], feather: 4 },
      { strokes: [{ mode: "add", radius: 0.1, points: [[0.5, 0.5]] }], feather: 99 },
      { strokes: [{ mode: "add", radius: 0.1, points: [[0.5, 0.5]] }], feather: 4, extra: true },
      { strokes: Array.from({ length: 301 }, () => ({ mode: "add", radius: 0.1, points: [[0.5, 0.5]] })), feather: 4 },
    ];
    for (const spec of bad) expect(() => validateMask(spec)).toThrow(MaskError);
    expect(() => buildMask(validateMask({ strokes: [{ mode: "add", radius: 0.1, points: [[0.01, 0.5]] }], feather: 4 }), 256)).toThrow(/edge/);
    // Nearly the whole view, but not touching its edge.
    const points: [number, number][] = [];
    for (let y = 0.1; y <= 0.9001; y += 0.05) for (let x = 0.1; x <= 0.9001; x += 0.05) points.push([x, y]);
    expect(() => buildMask(validateMask({ strokes: [{ mode: "add", radius: 0.09, points }], feather: 0 }), 64)).toThrow(/85%/);
  });
});

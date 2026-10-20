import { footprint, sample, uvToCrop, type Camera, type Footprint } from "./geometry";
import { maskWeight, type BuiltMask } from "./mask";

// Projects a generated perspective crop back into the panorama through the
// feathered mask. The result is a PATCH: an RGBA tile over the crop's
// footprint whose alpha is the mask weight. Pixels with alpha 0 are untouched,
// so the original bytes are never re-encoded; any version is reproduced as
// original + patches. The model's changes outside the mask are discarded.

export interface Patch extends Footprint {
  /** RGBA, width x height; columns wrap modulo the panorama width. */
  rgba: Uint8Array;
  /** Pixels with any weight, and pixels fully replaced. */
  touched: number;
  full: number;
}

export function buildPatch(
  panoramaWidth: number, panoramaHeight: number, camera: Camera,
  generated: ArrayLike<number>, generatedSize: number, generatedChannels: number, mask: BuiltMask,
): Patch {
  const area = footprint(panoramaWidth, panoramaHeight, camera);
  const rgba = new Uint8Array(area.width * area.height * 4);
  const color: number[] = [];
  let touched = 0, full = 0;
  for (let row = 0; row < area.height; row++) {
    const y = area.y + row;
    for (let col = 0; col < area.width; col++) {
      const x = (area.x + col) % panoramaWidth;
      const xy = uvToCrop((x + 0.5) / panoramaWidth, (y + 0.5) / panoramaHeight, camera);
      if (!xy || xy[0] < 0 || xy[0] >= 1 || xy[1] < 0 || xy[1] >= 1) continue;
      const weight = maskWeight(mask, xy[0], xy[1]);
      if (weight <= 0) continue;
      const alpha = Math.round(weight * 255);
      if (alpha === 0) continue;
      sample(generated, generatedSize, generatedSize, generatedChannels, xy[0], xy[1], color);
      const i = (row * area.width + col) * 4;
      rgba[i] = Math.round(color[0]);
      rgba[i + 1] = Math.round(color[1]);
      rgba[i + 2] = Math.round(color[2]);
      rgba[i + 3] = alpha;
      touched++;
      if (alpha === 255) full++;
    }
  }
  return { ...area, rgba, touched, full };
}

export interface StoredPatch {
  x: number;
  y: number;
  width: number;
  height: number;
  rgba: ArrayLike<number>;
}

/** Applies a patch in place to an RGB (3-channel) panorama. Returns changed pixels. */
export function applyPatch(rgb: Uint8Array, width: number, height: number, patch: StoredPatch): number {
  if (patch.width > width || patch.y + patch.height > height || patch.x < 0 || patch.x >= width || patch.y < 0)
    throw new Error("Patch does not fit this panorama.");
  let changed = 0;
  for (let row = 0; row < patch.height; row++) {
    const y = patch.y + row;
    for (let col = 0; col < patch.width; col++) {
      const p = (row * patch.width + col) * 4;
      const a = patch.rgba[p + 3];
      if (!a) continue;
      const x = (patch.x + col) % width;
      const i = (y * width + x) * 3;
      for (let k = 0; k < 3; k++) {
        const value = Math.round((rgb[i + k] * (255 - a) + patch.rgba[p + k] * a) / 255);
        if (value !== rgb[i + k]) changed++;
        rgb[i + k] = value;
      }
    }
  }
  return changed;
}

/** Red-overlay guide for the model, as in the Studio: red marks permitted changes. */
export function guideImage(crop: ArrayLike<number>, size: number, channels: number, mask: BuiltMask): Uint8Array {
  const out = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * channels, o = (y * size + x) * 3;
      const selected = maskWeight(mask, (x + 0.5) / size, (y + 0.5) / size) > 0;
      out[o] = selected ? Math.round(crop[i] * 0.35 + 255 * 0.65) : crop[i];
      out[o + 1] = selected ? Math.round(crop[i + 1] * 0.35) : crop[i + 1];
      out[o + 2] = selected ? Math.round(crop[i + 2] * 0.35) : crop[i + 2];
    }
  return out;
}

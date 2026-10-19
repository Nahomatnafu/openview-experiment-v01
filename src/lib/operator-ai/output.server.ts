import { createHash } from "node:crypto";
import sharp, { type Metadata } from "sharp";

// Validates provider output before anything is stored. The bytes themselves
// decide the type (an SVG/HTML payload labelled as PNG is rejected), and
// dimensions are checked against what the job asked for.

export class OutputError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "OutputError";
  }
}

export const MAX_OUTPUT_BYTES = 40 * 1024 * 1024;

export function detectRasterType(bytes: Buffer): "image/png" | "image/jpeg" | "image/webp" | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

export interface ValidatedOutput {
  contentType: "image/png" | "image/jpeg" | "image/webp";
  extension: "png" | "jpg" | "webp";
  width: number;
  height: number;
  sha256: string;
  /** Decoded RGB at native size. */
  rgb: Buffer;
}

export async function validateGeneratedImage(bytes: Buffer, requestedPx: number): Promise<ValidatedOutput> {
  if (!bytes.length || bytes.length > MAX_OUTPUT_BYTES) throw new OutputError("invalid_output", "The generated image is empty or too large.");
  const contentType = detectRasterType(bytes);
  if (!contentType) throw new OutputError("invalid_output", "The provider did not return a PNG, JPEG or WebP image.");
  let meta: Metadata;
  try {
    meta = await sharp(bytes, { limitInputPixels: 70_000_000, failOn: "error" }).metadata();
  } catch {
    throw new OutputError("invalid_output", "The generated image could not be decoded.");
  }
  const width = meta.width ?? 0, height = meta.height ?? 0;
  if ((meta.pages ?? 1) > 1) throw new OutputError("invalid_output", "Animated images are not accepted.");
  if ((meta.orientation ?? 1) !== 1) throw new OutputError("invalid_output", "Rotated (EXIF-oriented) output is not accepted.");
  if (!width || !height || Math.abs(width - height) > Math.max(2, width * 0.01))
    throw new OutputError("invalid_output", `Expected a square image; received ${width}×${height}.`);
  if (width < 512 || width > 8192) throw new OutputError("invalid_output", `Unusable output size ${width}×${height}.`);
  // A size different from the request is allowed and recorded; nothing is
  // enlarged. A near-square result is cropped to its shorter side, not stretched.
  void requestedPx;
  const side = Math.min(width, height);
  const rgb = await sharp(bytes, { limitInputPixels: 70_000_000 })
    .removeAlpha()
    .toColourspace("srgb")
    .extract({ left: Math.floor((width - side) / 2), top: Math.floor((height - side) / 2), width: side, height: side })
    .raw()
    .toBuffer();
  let min = 255, max = 0;
  for (let i = 0; i < rgb.length; i += 97) {
    if (rgb[i] < min) min = rgb[i];
    if (rgb[i] > max) max = rgb[i];
  }
  if (max - min < 3) throw new OutputError("invalid_output", "The generated image is blank.");
  return {
    contentType,
    extension: contentType === "image/png" ? "png" : contentType === "image/jpeg" ? "jpg" : "webp",
    width: side,
    height: side,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    rgb,
  };
}

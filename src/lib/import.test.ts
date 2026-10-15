import { expect, it } from "vitest";
import { validateImage } from "./import";
it("accepts the supplied 3840 by 1920 panoramas", () => {
  expect(() =>
    validateImage("image/jpeg", 4_000_000, 3840, 1920),
  ).not.toThrow();
});
it("rejects SVG, ordinary photos, oversized files and excessive dimensions", () => {
  expect(() => validateImage("image/svg+xml", 100, 4000, 2000)).toThrow("JPEG");
  expect(() => validateImage("image/jpeg", 100, 1600, 1200)).toThrow("2:1");
  expect(() =>
    validateImage("image/jpeg", 51 * 1024 * 1024, 4000, 2000),
  ).toThrow("50 MB");
  expect(() => validateImage("image/jpeg", 100, 16000, 8000)).toThrow(
    "megapixels",
  );
});

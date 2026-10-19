import { randomBytes } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { emptyBucket, storageApi } from "../../scripts/supabase/storage-cleanup.mjs";

// Real Storage API checks. They run only when the owner configures a
// disposable Supabase project in ignored local settings:
//   OPENVIEW_TEST_SUPABASE_URL, OPENVIEW_TEST_SUPABASE_SECRET_KEY
//   (plus OPENVIEW_TEST_DATABASE_ALLOW_REMOTE=1 for a hosted project).
// Otherwise every test here is reported as skipped, not passed.
//
// The server key is used only for bucket administration on a disposable,
// randomly named bucket and a read of the tenant-media configuration. It
// never stands in for a client: signed-in client upload/read/delete checks
// with two synthetic clients remain an open gate. Fixtures are a synthetic
// 1x1 PNG, never a property photo.

const url = process.env.OPENVIEW_TEST_SUPABASE_URL;
const key = process.env.OPENVIEW_TEST_SUPABASE_SECRET_KEY;
const configured = Boolean(url && key);
const bucket = `openview-api-test-${randomBytes(6).toString("hex")}`;
const pixel = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const api = () =>
  storageApi({ url, key, allowRemote: process.env.OPENVIEW_TEST_DATABASE_ALLOW_REMOTE === "1" });
let created = false;

if (!configured)
  console.info("Storage API tests skipped: OPENVIEW_TEST_SUPABASE_URL / OPENVIEW_TEST_SUPABASE_SECRET_KEY not configured.");

describe.skipIf(!configured)("Storage API (real Supabase, disposable bucket)", () => {
  afterAll(async () => {
    if (!created) return;
    // Remove the disposable bucket if a failed test left it behind. Only a
    // "not found" answer means it is already gone; any other error is raised.
    try {
      await api().getBucket(bucket);
    } catch (error) {
      if (/not found/i.test((error as { apiMessage?: string }).apiMessage ?? "")) return;
      throw error;
    }
    await emptyBucket(api(), bucket);
    await api().deleteBucket(bucket);
  });

  it("tenant-media is private with the migration's limits", async () => {
    const config = await api().getBucket("tenant-media");
    expect(config.public).toBe(false);
    expect(Number(config.file_size_limit)).toBe(52428800);
    expect([...config.allowed_mime_types].sort()).toEqual(["image/jpeg", "image/png", "image/webp"]);
  });

  it("refuses to delete a bucket with content, then deletes it after API cleanup", async () => {
    const storage = api();
    await storage.createBucket(bucket, {
      public: false,
      fileSizeLimit: 1048576,
      allowedMimeTypes: ["image/png"],
    });
    created = true;
    await storage.upload(bucket, "tenant/space/original.png", pixel, "image/png");
    await storage.upload(bucket, "root.png", pixel, "image/png");
    await expect(storage.upload(bucket, "tenant/space/vector.svg", Buffer.from("<svg/>"), "image/svg+xml")).rejects.toMatchObject({
      apiMessage: expect.stringMatching(/mime type/i),
    });
    expect(await storage.listAll(bucket)).toEqual(["root.png", "tenant/space/original.png"]);

    await expect(storage.deleteBucket(bucket)).rejects.toMatchObject({
      apiMessage: expect.stringMatching(/not empty/i),
    });
    expect(await storage.listAll(bucket)).toHaveLength(2);

    expect(await emptyBucket(storage, bucket)).toBe(2);
    await storage.deleteBucket(bucket);
    await expect(storage.getBucket(bucket)).rejects.toMatchObject({
      apiMessage: expect.stringMatching(/not found/i),
    });
  });
});

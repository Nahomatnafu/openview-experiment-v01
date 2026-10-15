import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OpenViewDatabase, loadTour, saveTour } from "./storage";
import { emptyWalkthrough, withoutScene, type Photo } from "./model";
let db: OpenViewDatabase;
afterEach(async () => {
  vi.restoreAllMocks();
  await db?.delete();
});
const photo = (id: string): Photo => ({
  id,
  original: new Blob(["original"]),
  panorama: new Blob(["viewer"]),
  thumbnail: new Blob(["thumb"]),
});
const scene = (id: string) => ({ id, name: id, order: 0 });
describe("walkthrough storage", () => {
  it("saves photos and restores connections after reopening", async () => {
    db = new OpenViewDatabase("restore");
    const tour = await saveTour(
      {
        ...emptyWalkthrough(),
        scenes: [scene("a"), scene("b")],
        connections: [
          { id: "c", from: "a", to: "b", yaw: 0, pitch: -20, surface: "floor" },
        ],
      },
      [photo("a"), photo("b")],
      db,
    );
    db.close();
    await db.open();
    expect(await loadTour(db)).toEqual(tour);
    expect((await db.photos.get("a"))?.original.size).toBe(8);
  });
  it("rolls back an import if the metadata write fails", async () => {
    db = new OpenViewDatabase("rollback");
    vi.spyOn(db.tours, "put").mockRejectedValueOnce(
      new Error("Quota exceeded"),
    );
    await expect(
      saveTour(
        { ...emptyWalkthrough(), scenes: [scene("a")] },
        [photo("a")],
        db,
      ),
    ).rejects.toThrow("Quota");
    expect(await db.photos.count()).toBe(0);
    expect(await db.tours.count()).toBe(0);
  });
  it("removes incoming and outgoing links and the photo atomically", async () => {
    db = new OpenViewDatabase("deletion");
    const saved = await saveTour(
      {
        ...emptyWalkthrough(),
        scenes: [scene("a"), scene("b")],
        connections: [
          { id: "ab", from: "a", to: "b", yaw: 0, pitch: 0, surface: "wall" },
          { id: "ba", from: "b", to: "a", yaw: 0, pitch: 0, surface: "floor" },
        ],
      },
      [photo("a"), photo("b")],
      db,
    );
    const result = await saveTour(withoutScene(saved, "a"), [], db);
    expect(result.connections).toHaveLength(0);
    expect(await db.photos.get("a")).toBeUndefined();
    expect(await db.photos.get("b")).toBeDefined();
  });
  it("rejects stale tabs without overwriting newer data", async () => {
    db = new OpenViewDatabase("conflict");
    await saveTour(emptyWalkthrough(), [], db);
    await expect(saveTour(emptyWalkthrough(), [], db)).rejects.toThrow(
      "another tab",
    );
    expect((await loadTour(db)).revision).toBe(1);
  });
  it("rejects dangling links, invalid coordinates and missing photos", async () => {
    db = new OpenViewDatabase("invalid");
    const base = { ...emptyWalkthrough(), scenes: [scene("a"), scene("b")] };
    await expect(
      saveTour(
        {
          ...base,
          connections: [
            {
              id: "c",
              from: "a",
              to: "missing",
              yaw: 0,
              pitch: 0,
              surface: "floor",
            },
          ],
        },
        [],
        db,
      ),
    ).rejects.toThrow("destination");
    await expect(
      saveTour(
        {
          ...base,
          connections: [
            {
              id: "c",
              from: "a",
              to: "b",
              yaw: NaN,
              pitch: 0,
              surface: "floor",
            },
          ],
        },
        [],
        db,
      ),
    ).rejects.toThrow("position");
    await expect(saveTour(base, [], db)).rejects.toThrow("photo is missing");
  });
});

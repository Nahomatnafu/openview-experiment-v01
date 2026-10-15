import Dexie, { type EntityTable } from "dexie";
import {
  emptyWalkthrough,
  validateTour,
  type Photo,
  type Walkthrough,
} from "./model";
export class OpenViewDatabase extends Dexie {
  tours!: EntityTable<Walkthrough, "id">;
  photos!: EntityTable<Photo, "id">;
  constructor(name = "openview-experiment-v01") {
    super(name);
    this.version(1).stores({ tours: "id", photos: "id" });
  }
}
export const database = new OpenViewDatabase();
export async function loadTour(db = database) {
  return (await db.tours.get("walkthrough")) ?? emptyWalkthrough();
}
export async function saveTour(
  next: Walkthrough,
  additions: Photo[] = [],
  db = database,
): Promise<Walkthrough> {
  validateTour(next);
  return db.transaction("rw", db.tours, db.photos, async () => {
    const existing = await db.tours.get("walkthrough");
    if ((existing?.revision ?? 0) !== next.revision)
      throw new Error(
        "This walkthrough changed in another tab. Reload before editing.",
      );
    if (additions.length) await db.photos.bulkPut(additions);
    for (const scene of next.scenes)
      if (!(await db.photos.get(scene.id)))
        throw new Error("A scene photo is missing. Please import it again.");
    const ids = new Set(next.scenes.map((s) => s.id));
    for (const scene of existing?.scenes ?? [])
      if (!ids.has(scene.id)) await db.photos.delete(scene.id);
    const saved = { ...next, revision: next.revision + 1 };
    await db.tours.put(saved);
    return saved;
  });
}

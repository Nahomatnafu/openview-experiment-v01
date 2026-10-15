export interface Scene {
  id: string;
  name: string;
  order: number;
}
export interface Connection {
  id: string;
  from: string;
  to: string;
  yaw: number;
  pitch: number;
  surface: "floor" | "wall";
}
export interface Walkthrough {
  id: "walkthrough";
  revision: number;
  scenes: Scene[];
  connections: Connection[];
}
export interface Photo {
  id: string;
  original: Blob;
  panorama: Blob;
  thumbnail: Blob;
}
export interface ViewScene extends Scene {
  image: string;
  thumbnail: string;
}
export interface Position {
  yaw: number;
  pitch: number;
}
export const emptyWalkthrough = (): Walkthrough => ({
  id: "walkthrough",
  revision: 0,
  scenes: [],
  connections: [],
});
export function validateTour(tour: Walkthrough) {
  const ids = new Set(tour.scenes.map((s) => s.id));
  if (ids.size !== tour.scenes.length) throw new Error("Duplicate scene.");
  if (
    new Set(tour.connections.map((c) => c.id)).size !== tour.connections.length
  )
    throw new Error("Duplicate connection.");
  for (const c of tour.connections) {
    if (!ids.has(c.from) || !ids.has(c.to) || c.from === c.to)
      throw new Error("Choose a different, existing destination.");
    if (
      !Number.isFinite(c.yaw) ||
      c.yaw < -180 ||
      c.yaw >= 180 ||
      !Number.isFinite(c.pitch) ||
      Math.abs(c.pitch) > 90
    )
      throw new Error("Invalid hotspot position.");
    if (c.surface !== "floor" && c.surface !== "wall")
      throw new Error("Invalid hotspot style.");
  }
}
export function withoutScene(tour: Walkthrough, id: string): Walkthrough {
  return {
    ...tour,
    scenes: tour.scenes.filter((s) => s.id !== id),
    connections: tour.connections.filter((c) => c.from !== id && c.to !== id),
  };
}

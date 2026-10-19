// Additive, engine-independent planning only. No authorization, persistence,
// provider execution or publishing: reviewed server routes must enforce those.
export interface RoomGroup { id: string; name: string; sceneIds: string[] }
export interface SceneVersion { id: string; assetId: string; sha256: string; width: number; height: number }
export interface RoomContext { spaceId: string; revision: number; rooms: RoomGroup[]; scenes: SceneVersion[] }
export interface RoomEditPlan { spaceId: string; revision: number; roomId: string; sources: SceneVersion[] }
export interface RoomCandidate { spaceId: string; roomId: string; model: string; revision: number; views: { sceneId: string; sourceHash: string; assetId: string; width: number; height: number }[] }

export function createRoomPlan(context: RoomContext, roomId: string): RoomEditPlan {
  if (!context.spaceId || !Number.isSafeInteger(context.revision) || context.revision < 0) throw Error('Invalid space revision');
  const sceneIds = new Set(context.scenes.map(s => s.id));
  if (sceneIds.size !== context.scenes.length || new Set(context.rooms.map(r => r.id)).size !== context.rooms.length) throw Error('Duplicate scene or room');
  const assigned = new Set<string>();
  for (const room of context.rooms) {
    if (!room.id || !room.name.trim() || !room.sceneIds.length) throw Error('Name the room and assign its viewpoints');
    for (const id of room.sceneIds) {
      if (!sceneIds.has(id) || assigned.has(id)) throw Error('Missing scene or scene assigned to multiple rooms');
      assigned.add(id);
    }
  }
  const room = context.rooms.find(r => r.id === roomId);
  if (!room) throw Error('Room not found');
  const sources = room.sceneIds.map(id => {
    const s = context.scenes.find(v => v.id === id)!;
    if (!s.assetId || !/^[a-f0-9]{64}$/.test(s.sha256) || !Number.isInteger(s.width) || !Number.isInteger(s.height) || s.width < 2 || s.height < 1 || Math.abs(s.width / s.height - 2) > .02) throw Error('Ready panorama source metadata required');
    return { ...s };
  });
  return { spaceId: context.spaceId, revision: context.revision, roomId, sources };
}

export function validateRoomCandidate(plan: RoomEditPlan, current: RoomContext, candidate: RoomCandidate): void {
  const latest = createRoomPlan(current, plan.roomId);
  if (latest.spaceId !== plan.spaceId || latest.revision !== plan.revision || candidate.spaceId !== plan.spaceId || candidate.roomId !== plan.roomId || candidate.revision !== plan.revision || !candidate.model.trim()) throw Error('Wrong room or stale tour revision');
  if (latest.sources.length !== plan.sources.length || latest.sources.some(s => !plan.sources.some(p => p.id === s.id && p.assetId === s.assetId && p.sha256 === s.sha256 && p.width === s.width && p.height === s.height))) throw Error('Source or room grouping changed');
  const ids = new Set(candidate.views.map(v => v.sceneId));
  if (ids.size !== plan.sources.length || candidate.views.length !== plan.sources.length || new Set(candidate.views.map(v => v.assetId)).size !== candidate.views.length) throw Error('Complete all room viewpoints before review');
  for (const view of candidate.views) {
    const source = plan.sources.find(s => s.id === view.sceneId);
    if (!source || view.sourceHash !== source.sha256 || !view.assetId || current.scenes.some(s => s.assetId === view.assetId) || view.width !== source.width || view.height !== source.height) throw Error('Invalid candidate source, asset or master dimensions');
  }
}

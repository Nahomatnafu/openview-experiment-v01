import { describe, it, expect } from 'vitest';
import { createRoomPlan, validateRoomCandidate, type RoomContext, type RoomCandidate } from './plan';
function context(): RoomContext { return { spaceId: 'space-a', revision: 8, rooms: [{ id: 'room-a', name: 'Bedroom', sceneIds: ['a1', 'a2'] }, { id: 'room-b', name: 'Kitchen', sceneIds: ['b1'] }], scenes: ['a1', 'a2', 'b1'].map(id => ({ id, assetId: 'original-' + id, sha256: 'a'.repeat(64), width: 11904, height: 5952 })) }; }
function candidate(): RoomCandidate { return { spaceId: 'space-a', roomId: 'room-a', revision: 8, model: 'example/image-model', views: ['a1', 'a2'].map(sceneId => ({ sceneId, sourceHash: 'a'.repeat(64), assetId: 'new-' + sceneId, width: 11904, height: 5952 })) }; }
describe('room-scoped comparison planning', () => {
  it('snapshots only the selected room, with stable IDs and unchanged originals', () => {
    const c = context(), before = structuredClone(c), plan = createRoomPlan(c, 'room-a');
    expect(plan.sources.map(s => s.id)).toEqual(['a1', 'a2']);
    validateRoomCandidate(plan, c, candidate()); expect(c).toEqual(before);
    plan.sources[0].assetId = 'changed'; expect(c.scenes[0].assetId).toBe('original-a1');
  });
  it('rejects ambiguous assignments and unready source metadata', () => {
    const c = context(); c.rooms[1].sceneIds.push('a1'); expect(() => createRoomPlan(c, 'room-a')).toThrow(/multiple/);
    const d = context(); d.scenes[0].sha256 = ''; expect(() => createRoomPlan(d, 'room-a')).toThrow(/metadata/);
  });
  it('requires both viewpoints, forbids another room, reused assets and enlarged master claims', () => {
    const c = context(), plan = createRoomPlan(c, 'room-a');
    for (const mutate of [(v: RoomCandidate) => v.views.pop(), (v: RoomCandidate) => v.views[1].sceneId = 'b1', (v: RoomCandidate) => v.views[0].assetId = 'original-b1', (v: RoomCandidate) => v.views[0].width = 4096]) {
      const v = candidate(); mutate(v); expect(() => validateRoomCandidate(plan, c, v)).toThrow();
    }
  });
  it('rejects changed room membership, source hashes and optimistic revision conflicts', () => {
    const c = context(), plan = createRoomPlan(c, 'room-a');
    c.revision++; expect(() => validateRoomCandidate(plan, c, candidate())).toThrow(/revision/);
    c.revision--; c.scenes[0].sha256 = 'b'.repeat(64); expect(() => validateRoomCandidate(plan, c, candidate())).toThrow(/changed/);
  });
});

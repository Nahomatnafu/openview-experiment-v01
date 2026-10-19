import { beforeAll, afterAll, it, expect } from 'vitest';
import { openTestDatabase, actAs, actAsDatabaseOwner, inTransaction, expectFailure as failStatement, expectExecFailure, sqlFiles, type TestDatabase } from './database';
const expectFailure = (db: TestDatabase, sql: string, params: unknown[] = [], pattern: RegExp = /permission denied|row-level security|Not allowed|not permitted|invalid or expired/) => failStatement(db, sql, params, pattern);
let db: TestDatabase;
beforeAll(async () => { db = await openTestDatabase(); });
afterAll(async () => { await db?.close(); });
const uid = (n: number) => 'b0000000-0000-4000-8000-' + String(n).padStart(12, '0');
const owner = uid(1), editor = uid(2), other = uid(3), reviewer = uid(4), operator = uid(5), tenant = uid(10), foreign = uid(11), space = uid(20), unassigned = uid(21), foreignSpace = uid(22);
async function seed() { await actAsDatabaseOwner(db); for (const id of [owner, editor, other, reviewer, operator])
    await db.query("insert into auth.users(id,email,email_confirmed_at)values($1,$2,now())", [id, id + '@example.test']); await db.query("insert into public.tenants(id,name)values($1,'Cloud A'),($2,'Cloud B')", [tenant, foreign]); await db.query("insert into public.tenant_memberships(tenant_id,user_id,role)values($1,$2,'owner'),($1,$3,'editor'),($1,$4,'reviewer'),($5,$6,'owner')", [tenant, owner, editor, reviewer, foreign, other]); await db.query("insert into public.spaces(id,tenant_id,name)values($1,$2,'Room A'),($3,$2,'Unassigned'),($4,$5,'Room B')", [space, tenant, unassigned, foreignSpace, foreign]); await db.query("insert into public.space_assignments(tenant_id,space_id,user_id)values($1,$2,$3)", [tenant, space, editor]); await db.query("insert into public.platform_staff(user_id,role)values($1,'operator')", [operator]); await db.query("insert into public.operator_assignments(tenant_id,operator_id,reason,expires_at)values($1,$2,'Cloud fixture',now()+interval '1 day')", [tenant, operator]); }
function scenario(name: string, run: () => Promise<void>) { it(name, () => inTransaction(db, async () => { await seed(); await run(); })); }
interface Asset {
    id: string;
    original_path: string;
    original_filename: string;
    status: string;
}
async function reserve(actor = owner, target = space, aal: 'aal1' | 'aal2' = 'aal1') { await actAs(db, { sub: actor, aal }); return (await db.query<Asset>("select * from public.reserve_space_asset($1,'USquare_Edited-08.jpg','image/jpeg',100)", [target])).rows[0]; }
async function putOriginal(asset: Asset) { await db.query("insert into storage.objects(bucket_id,name)values('tenant-media',$1)", [asset.original_path]); }
async function finalize(asset: Asset, actor = owner, aal = 'aal1') { await actAsDatabaseOwner(db); const prefix = asset.original_path.slice(0, -'/original'.length); await db.query("insert into storage.objects(bucket_id,name)values('tenant-media',$1),('tenant-media',$2)", [prefix + '/viewer.jpg', prefix + '/thumbnail.jpg']); await actAs(db, 'service_role'); return (await db.query<Asset>("select * from public.complete_space_asset($1,$2,$3,4000,2000,100,$4,'image/jpeg')", [asset.id, actor, aal, 'a'.repeat(64)])).rows[0]; }
async function ready(actor = owner, target = space) { const asset = await reserve(actor, target); await putOriginal(asset); await finalize(asset, actor); return asset; }
const graph = (asset: Asset) => ({ scenes: [{ id: uid(30), assetId: asset.id, name: 'Bedroom', originalFilename: asset.original_filename, order: 0 }], connections: [] });
scenario('cloud asset reservations derive ownership and preserve exact filenames; unreserved paths fail', async () => { const asset = await reserve(editor); expect(asset.original_path).toBe(tenant + '/' + space + '/' + asset.id + '/original'); expect(asset.original_filename).toBe('USquare_Edited-08.jpg'); await putOriginal(asset); await expectFailure(db, "insert into storage.objects(bucket_id,name)values('tenant-media',$1)", [tenant + '/' + space + '/unreserved.jpg']); await expectFailure(db, "select public.reserve_space_asset($1,'x.jpg','image/jpeg',100)", [unassigned]); await expectFailure(db, "select public.reserve_space_asset($1,'x.jpg','image/jpeg',100)", [foreignSpace]); });
scenario('reviewers, outsiders, anonymous callers and operators without MFA cannot reserve', async () => { for (const actor of [{ sub: reviewer }, { sub: other }, { sub: operator }, 'anon' as const]) {
    await actAs(db, actor);
    await expectFailure(db, "select public.reserve_space_asset($1,'x.jpg','image/jpeg',100)", [space]);
} const asset = await reserve(operator, space, 'aal2'); expect(asset.status).toBe('pending'); });
scenario('pending upload limits and MIME/size declarations fail closed', async () => { await actAs(db, { sub: owner }); for (const mime of ['image/svg+xml', 'text/html'])
    await expectFailure(db, "select public.reserve_space_asset($1,'x.jpg',$2,100)", [space, mime], /Invalid image declaration/); await expectFailure(db, "select public.reserve_space_asset($1,'large.jpg','image/jpeg',52428801)", [space], /Invalid image declaration/); for (let i = 0; i < 10; i++)
    await reserve(); await expectFailure(db, "select public.reserve_space_asset($1,'x.jpg','image/jpeg',100)", [space], /Upload limit/); });
scenario('clients cannot finalize or modify immutable asset metadata', async () => { const asset = await reserve(); await expectFailure(db, "select public.complete_space_asset($1,$2,'aal1',4000,2000,100,$3,'image/jpeg')", [asset.id, owner, 'a'.repeat(64)], /permission denied/); await expectFailure(db, "update public.space_assets set status='ready' where id=$1", [asset.id], /permission denied/); });
scenario('only a verified service finalizer can mark stored original and derivatives ready', async () => { const asset = await reserve(); await putOriginal(asset); const done = await finalize(asset); expect(done.status).toBe('ready'); await actAs(db, { sub: other }); expect((await db.query("select id from public.space_assets")).rows).toEqual([]); await actAs(db, { sub: reviewer }); expect((await db.query("select id from public.space_assets")).rows).toHaveLength(1); });
scenario('finalizer rechecks revoked media permission and original image metadata', async () => { const asset = await reserve(editor); await putOriginal(asset); await actAsDatabaseOwner(db); await db.query("delete from public.space_assignments where user_id=$1", [editor]); await actAs(db, 'service_role'); await expectFailure(db, "select public.complete_space_asset($1,$2,'aal1',4000,2000,100,$3,'image/jpeg')", [asset.id, editor, 'a'.repeat(64)], /Not allowed/); });
scenario('tour snapshots preserve asset identity and prevent stale overwrites after reopen', async () => { const asset = await ready(); await actAs(db, { sub: owner }); const doc = graph(asset); const saved = (await db.query<{
    save_space_tour: {
        revision: number;
    };
}>("select public.save_space_tour($1,0,$2)", [space, doc])).rows[0].save_space_tour; expect(saved.revision).toBe(1); await expectFailure(db, "select public.save_space_tour($1,0,$2)", [space, doc], /Tour changed/); await actAs(db, { sub: editor }); const loaded = (await db.query<{
    document: unknown;
    revision: number;
}>("select document,revision from public.space_tours where space_id=$1", [space])).rows[0]; expect(loaded).toEqual({ document: doc, revision: 1 }); await actAs(db, { sub: other }); expect((await db.query("select * from public.space_tours")).rows).toEqual([]); });
scenario('tour saves reject pending, cross-space, relabeled and malformed graph assets', async () => { const pending = await reserve(); const asset = await ready(); await actAs(db, { sub: owner }); for (const doc of [graph(pending), { ...graph(asset), scenes: [{ ...graph(asset).scenes[0], originalFilename: 'forged.jpg' }] }, { ...graph(asset), connections: [{ id: uid(31), from: uid(30), to: uid(99), yaw: 0, pitch: 0, surface: 'floor' }] }, { ...graph(asset), tenantId: foreign }])
    await expectFailure(db, "select public.save_space_tour($1,0,$2)", [space, doc], /Invalid/); await expectFailure(db, "select public.save_space_tour($1,0,$2)", [unassigned, graph(asset)], /Invalid scene asset/); });
scenario('reviewers and unassigned editors cannot write tour documents', async () => { for (const [actor, target] of [[reviewer, space], [editor, unassigned], [other, space]]) {
    await actAs(db, { sub: actor });
    await expectFailure(db, "select public.save_space_tour($1,0,$2)", [target, { scenes: [], connections: [] }]);
} });
scenario('cloud rollback refuses to discard asset metadata', async () => { await reserve(); await actAsDatabaseOwner(db); const rollback = (await sqlFiles('rollback')).find(f => f.name.includes('cloud_tours'))!; await expectExecFailure(db, rollback.sql, /Cloud tour data remains/); expect((await db.query('select id from public.space_assets')).rows).toHaveLength(1); });

scenario('stale saves use an HTTP conflict code instead of a retryable serialization failure', async () => {
    const asset = await ready();
    await actAs(db, { sub: owner });
    await db.query('select public.save_space_tour($1,0,$2)', [space, graph(asset)]);
    await db.exec('savepoint conflict_response');
    await expect(db.query('select public.save_space_tour($1,0,$2)', [space, graph(asset)])).rejects.toMatchObject({ code: 'PT409' });
    await db.exec('rollback to savepoint conflict_response');
});

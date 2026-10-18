import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  accessRoles,
  permissions,
  roleGrants,
  type AccessRole,
} from "../../src/lib/auth/permissions";
import {
  actAs,
  actAsDatabaseOwner,
  expectFailure,
  inTransaction,
  openTestDatabase,
  sqlFiles,
  type Actor,
  type TestDatabase,
} from "./database";

// Two synthetic clients, "Acme Lofts" (A) and "Birch Studio" (B). No real
// people, properties or photographs. In PGlite mode Supabase auth claims and
// storage tables are SIMULATED (see simulated-supabase.sql); passing here is
// not verification of tenant isolation on Supabase.

const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const user = {
  ownerA: id(1),
  editorA: id(2),
  reviewerA: id(3),
  ownerB: id(4),
  outsider: id(5),
  operator: id(6),
  admin: id(7),
  dual: id(8),
  newcomer: id(9),
  unconfirmed: id(10),
  idleOperator: id(11),
} as const;
const tenantA = id(101);
const tenantB = id(102);
const spaceA = id(201);
const spaceB = id(202);
const objectA = `${tenantA}/${spaceA}/original.jpg`;
const objectB = `${tenantB}/${spaceB}/original.jpg`;
const email = (name: keyof typeof user) => `${name.toLowerCase()}@example.test`;

const as = (sub: string, aal: "aal1" | "aal2" = "aal1"): Actor => ({ sub, aal });
const mfa = (sub: string) => as(sub, "aal2");

let db: TestDatabase;

beforeAll(async () => {
  db = await openTestDatabase();
  console.info(`Database policy tests running in mode: ${db.mode}`);
});
afterAll(async () => {
  await db?.close();
});

async function seed() {
  await actAsDatabaseOwner(db);
  const users = Object.entries(user).map(([name, uid]) => ({
    uid,
    mail: email(name as keyof typeof user),
    confirmed: name !== "unconfirmed",
  }));
  for (const u of users)
    await db.query(
      "insert into auth.users (id, email, email_confirmed_at) values ($1, $2, case when $3 then now() end)",
      [u.uid, u.mail, u.confirmed],
    );
  await db.query(
    `insert into public.platform_staff (user_id, role) values
       ($1, 'operator'), ($2, 'admin'), ($3, 'operator')`,
    [user.operator, user.admin, user.idleOperator],
  );
  await db.query(
    "insert into public.tenants (id, name) values ($1, 'Acme Lofts'), ($2, 'Birch Studio')",
    [tenantA, tenantB],
  );
  await db.query(
    `insert into public.tenant_memberships (tenant_id, user_id, role) values
       ($1, $3, 'owner'), ($1, $4, 'editor'), ($1, $5, 'reviewer'),
       ($2, $6, 'owner'), ($1, $7, 'editor'), ($2, $7, 'editor')`,
    [tenantA, tenantB, user.ownerA, user.editorA, user.reviewerA, user.ownerB, user.dual],
  );
  await db.query(
    "insert into public.spaces (id, tenant_id, name) values ($1, $2, 'Synthetic loft'), ($3, $4, 'Synthetic studio')",
    [spaceA, tenantA, spaceB, tenantB],
  );
  await db.query(
    `insert into public.operator_assignments (tenant_id, operator_id, reason, expires_at)
     values ($1, $2, 'Synthetic test assignment', now() + interval '1 day')`,
    [tenantA, user.operator],
  );
  await db.query(
    "insert into storage.objects (bucket_id, name) values ('tenant-media', $1), ('tenant-media', $2)",
    [objectA, objectB],
  );
}

function scenario(name: string, run: () => Promise<void>) {
  it(name, () =>
    inTransaction(db, async () => {
      await seed();
      await run();
    }),
  );
}

async function values<T = string>(sql: string, params: unknown[] = []) {
  const { rows } = await db.query<Record<string, T>>(sql, params);
  return rows.map((row) => Object.values(row)[0]);
}
async function affected(sql: string, params: unknown[] = []) {
  return (await db.query(sql, params)).rowCount;
}
async function can(tenant: string, permission: string) {
  return (await values<boolean>("select public.has_tenant_permission($1, $2)", [tenant, permission]))[0];
}

const tenantTables = [
  "tenants",
  "platform_staff",
  "tenant_memberships",
  "tenant_invitations",
  "operator_assignments",
  "audit_events",
  "spaces",
];

describe("migration roles and baseline", () => {
  scenario("permission checks run as restricted, non-bypassing roles", async () => {
    for (const actor of [as(user.ownerA), "anon" as const]) {
      await actAs(db, actor);
      const { rows } = await db.query<{ current_user: string; rolsuper: boolean; rolbypassrls: boolean }>(
        "select current_user, rolsuper, rolbypassrls from pg_roles where rolname = current_user",
      );
      expect(rows[0].current_user).toBe(actor === "anon" ? "anon" : "authenticated");
      expect(rows[0].rolsuper).toBe(false);
      expect(rows[0].rolbypassrls).toBe(false);
    }
  });

  scenario("every public table has row-level security enabled", async () => {
    await actAsDatabaseOwner(db);
    const unprotected = await values(
      "select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity",
    );
    expect(unprotected).toEqual([]);
  });

  scenario("anonymous callers get no tenant data or functions", async () => {
    await actAs(db, "anon");
    for (const table of tenantTables)
      await expectFailure(db, `select * from public.${table}`, [], /permission denied/);
    expect(await values("select name from storage.objects")).toEqual([]);
    await expectFailure(db, "select public.has_tenant_permission($1, 'space.read')", [tenantA], /permission denied/);
    await expectFailure(db, "select public.accept_tenant_invitation('x')", [], /permission denied/);
  });
});

describe("isolation between two clients", () => {
  scenario("a signed-in nonmember sees nothing", async () => {
    await actAs(db, as(user.outsider));
    for (const table of tenantTables)
      expect(await values(`select count(*)::int from public.${table}`)).toEqual([0]);
    expect(await values("select name from storage.objects")).toEqual([]);
    expect(await can(tenantA, "space.read")).toBe(false);
    await expectFailure(db, "insert into public.spaces (tenant_id, name) values ($1, 'x')", [tenantA]);
  });

  scenario("each client reads only its own rows", async () => {
    await actAs(db, as(user.ownerA));
    expect(await values("select id from public.tenants")).toEqual([tenantA]);
    expect(await values("select id from public.spaces")).toEqual([spaceA]);
    expect(await values("select id from public.spaces where id = $1", [spaceB])).toEqual([]);
    expect(new Set(await values("select tenant_id from public.tenant_memberships"))).toEqual(new Set([tenantA]));
    expect(await values("select name from storage.objects")).toEqual([objectA]);

    await actAs(db, as(user.ownerB));
    expect(await values("select id from public.tenants")).toEqual([tenantB]);
    expect(await values("select id from public.spaces")).toEqual([spaceB]);
    expect(await values("select name from storage.objects")).toEqual([objectB]);
  });

  scenario("a client cannot write another client's rows", async () => {
    await actAs(db, as(user.ownerA));
    await expectFailure(db, "insert into public.spaces (tenant_id, name) values ($1, 'Injected')", [tenantB]);
    expect(await affected("update public.spaces set name = 'Hijacked' where id = $1", [spaceB])).toBe(0);
    expect(await affected("delete from public.spaces where id = $1", [spaceB])).toBe(0);
    expect(await affected("delete from public.tenant_memberships where tenant_id = $1", [tenantB])).toBe(0);

    await actAsDatabaseOwner(db);
    expect(await values("select name from public.spaces where id = $1", [spaceB])).toEqual(["Synthetic studio"]);
    expect(await values("select count(*)::int from public.tenant_memberships where tenant_id = $1", [tenantB])).toEqual([2]);
  });

  scenario("spaces cannot be moved between clients, even by a member of both", async () => {
    await actAs(db, as(user.dual));
    expect(await values("select count(*)::int from public.spaces")).toEqual([2]);
    await expectFailure(db, "update public.spaces set tenant_id = $1 where id = $2", [tenantB, spaceA], /permission denied/);
    await actAsDatabaseOwner(db);
    await expectFailure(db, "update public.spaces set tenant_id = $1 where id = $2", [tenantB, spaceA], /cannot move between tenants/);
  });

  scenario("guessed IDs and unknown permissions do not grant access", async () => {
    await actAs(db, as(user.ownerA));
    expect(await can(id(999), "tenant.read")).toBe(false);
    expect(await can(tenantB, "tenant.read")).toBe(false);
    await expectFailure(db, "select public.has_tenant_permission($1, 'everything')", [tenantA], /unknown permission/);
  });
});

describe("client roles", () => {
  scenario("database permissions match the TypeScript matrix for every role", async () => {
    await actAsDatabaseOwner(db);
    for (const role of accessRoles)
      for (const permission of permissions)
        expect(
          (await values<boolean>("select app_private.role_grants($1, $2)", [role, permission]))[0],
          `${role} ${permission}`,
        ).toBe(roleGrants(role, permission));

    const actors: [AccessRole, Actor][] = [
      ["owner", as(user.ownerA)],
      ["editor", as(user.editorA)],
      ["reviewer", as(user.reviewerA)],
      ["operator", mfa(user.operator)],
    ];
    for (const [role, actor] of actors) {
      await actAs(db, actor);
      for (const permission of permissions)
        expect(await can(tenantA, permission), `${role} ${permission}`).toBe(roleGrants(role, permission));
    }
  });

  scenario("no client role can generate AI or publish, even with MFA", async () => {
    for (const sub of [user.ownerA, user.editorA, user.reviewerA]) {
      await actAs(db, mfa(sub));
      expect(await can(tenantA, "ai.generate")).toBe(false);
      expect(await can(tenantA, "release.publish")).toBe(false);
    }
  });

  scenario("editors edit, reviewers read, owners create and delete", async () => {
    await actAs(db, as(user.editorA));
    expect(await affected("update public.spaces set name = 'Renamed' where id = $1", [spaceA])).toBe(1);
    expect(await values("select revision from public.spaces where id = $1", [spaceA])).toEqual([1]);
    await expectFailure(db, "insert into public.spaces (tenant_id, name) values ($1, 'New')", [tenantA]);
    expect(await affected("delete from public.spaces where id = $1", [spaceA])).toBe(0);

    await actAs(db, as(user.reviewerA));
    expect(await values("select name from public.spaces")).toEqual(["Renamed"]);
    expect(await affected("update public.spaces set name = 'Nope' where id = $1", [spaceA])).toBe(0);

    await actAs(db, as(user.ownerA));
    await expectFailure(
      db,
      "insert into public.spaces (tenant_id, name, created_by) values ($1, 'Spoof', $2)",
      [tenantA, user.ownerB],
      /permission denied/,
    );
    const created = await values("insert into public.spaces (tenant_id, name) values ($1, 'Second') returning created_by", [tenantA]);
    expect(created).toEqual([user.ownerA]);
    expect(await affected("delete from public.spaces where id = $1", [spaceA])).toBe(1);
  });
});

describe("operator boundaries", () => {
  scenario("an assigned operator with MFA reaches only the assigned client", async () => {
    await actAs(db, mfa(user.operator));
    expect(await values("select id from public.spaces")).toEqual([spaceA]);
    expect(await values("select name from storage.objects")).toEqual([objectA]);
    expect(await can(tenantA, "ai.generate")).toBe(true);
    expect(await can(tenantB, "ai.generate")).toBe(false);
    expect(await affected("delete from public.spaces where id = $1", [spaceA])).toBe(0);
  });

  scenario("operator access requires MFA, an assignment, and an unexpired grant", async () => {
    await actAs(db, as(user.operator, "aal1"));
    expect(await values("select id from public.spaces")).toEqual([]);
    expect(await can(tenantA, "ai.generate")).toBe(false);

    await actAs(db, mfa(user.idleOperator));
    expect(await values("select id from public.spaces")).toEqual([]);

    await actAsDatabaseOwner(db);
    await db.query(
      "update public.operator_assignments set created_at = now() - interval '2 days', expires_at = now() - interval '1 day'",
    );
    await actAs(db, mfa(user.operator));
    expect(await values("select id from public.spaces")).toEqual([]);

    await actAsDatabaseOwner(db);
    await db.query("update public.operator_assignments set expires_at = now() + interval '1 day', revoked_at = now()");
    await actAs(db, mfa(user.operator));
    expect(await values("select id from public.spaces")).toEqual([]);
  });

  scenario("operator writes are attributed in the client's audit trail", async () => {
    await actAs(db, mfa(user.operator));
    expect(await affected("update public.spaces set name = 'Operator rename' where id = $1", [spaceA])).toBe(1);
    await actAs(db, as(user.ownerA));
    const { rows } = await db.query<{ actor_id: string; actor_kind: string }>(
      "select actor_id, actor_kind from public.audit_events where action = 'spaces.update' and target_id = $1",
      [spaceA],
    );
    expect(rows).toEqual([{ actor_id: user.operator, actor_kind: "operator" }]);
  });

  scenario("clients cannot grant themselves staff or operator access", async () => {
    await actAs(db, mfa(user.ownerA));
    await expectFailure(db, "insert into public.platform_staff (user_id, role) values ($1, 'admin')", [user.ownerA], /permission denied/);
    await expectFailure(
      db,
      "insert into public.operator_assignments (tenant_id, operator_id, reason, expires_at) values ($1, $2, 'x', now() + interval '1 day')",
      [tenantB, user.ownerA],
      /permission denied/,
    );
    await expectFailure(
      db,
      "select public.admin_grant_operator_access($1, $2, 'x')",
      [tenantB, user.operator],
      /not permitted/,
    );
    await actAs(db, mfa(user.operator));
    await expectFailure(db, "select public.admin_grant_operator_access($1, $2, 'x')", [tenantB, user.operator], /not permitted/);
  });
});

describe("admin workflows", () => {
  scenario("tenant provisioning is admin-only and requires MFA", async () => {
    for (const actor of [as(user.admin, "aal1"), mfa(user.operator), mfa(user.ownerA)]) {
      await actAs(db, actor);
      await expectFailure(db, "select * from public.admin_create_tenant('Shadow', 'x@example.test')", [], /not permitted/);
    }
    await actAs(db, mfa(user.admin));
    const { rows } = await db.query<{ tenant_id: string; owner_invitation_token: string }>(
      "select * from public.admin_create_tenant('Cedar Rooms', $1)",
      [email("newcomer")],
    );
    expect(rows[0].owner_invitation_token).toMatch(/^[0-9a-f]{64}$/);

    await actAs(db, as(user.newcomer));
    expect(await values("select public.accept_tenant_invitation($1)", [rows[0].owner_invitation_token])).toEqual([rows[0].tenant_id]);
    expect(await values("select role from public.tenant_memberships where tenant_id = $1", [rows[0].tenant_id])).toEqual(["owner"]);

    await actAs(db, as(user.ownerA));
    expect(await values("select id from public.tenants where id = $1", [rows[0].tenant_id])).toEqual([]);
  });

  scenario("admins see tenant names but no content without an assignment", async () => {
    await actAs(db, mfa(user.admin));
    expect((await values("select id from public.tenants")).sort()).toEqual([tenantA, tenantB]);
    expect(await values("select id from public.spaces")).toEqual([]);
    expect(await values("select name from storage.objects")).toEqual([]);
  });

  scenario("operator grants are explicit, bounded, visible to the client and revocable", async () => {
    await actAs(db, mfa(user.admin));
    await expectFailure(
      db,
      "select public.admin_grant_operator_access($1, $2, 'Too long', interval '31 days')",
      [tenantB, user.idleOperator],
      /within 30 days/,
    );
    await expectFailure(db, "select public.admin_grant_operator_access($1, $2, 'Not staff')", [tenantB, user.ownerA], /staff account/);
    const [assignment] = await values(
      "select public.admin_grant_operator_access($1, $2, 'Synthetic upload help')",
      [tenantB, user.idleOperator],
    );

    await actAs(db, mfa(user.idleOperator));
    expect(await values("select id from public.spaces")).toEqual([spaceB]);
    await actAs(db, as(user.ownerB));
    expect(await values("select reason from public.operator_assignments")).toEqual(["Synthetic upload help"]);
    expect(await values("select actor_kind from public.audit_events where action = 'operator_assignments.insert'")).toEqual(["admin"]);
    await actAs(db, as(user.ownerA));
    expect(await values("select id from public.operator_assignments where tenant_id = $1", [tenantB])).toEqual([]);

    await actAs(db, mfa(user.admin));
    await db.query("select public.admin_revoke_operator_access($1)", [assignment]);
    await actAs(db, mfa(user.idleOperator));
    expect(await values("select id from public.spaces")).toEqual([]);
  });
});

describe("invitations", () => {
  scenario("an owner invites an editor who accepts once with the matching confirmed email", async () => {
    await actAs(db, as(user.ownerA));
    const [token] = await values("select public.create_tenant_invitation($1, $2, 'editor')", [tenantA, "NewComer@Example.test "]);
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(await values("select email from public.tenant_invitations")).toEqual([email("newcomer")]);
    await expectFailure(db, "select token_hash from public.tenant_invitations", [], /permission denied/);

    for (const sub of [user.outsider, user.unconfirmed]) {
      await actAs(db, as(sub));
      await expectFailure(db, "select public.accept_tenant_invitation($1)", [token], /invalid or expired/);
    }
    await actAs(db, as(user.newcomer));
    expect(await values("select public.accept_tenant_invitation($1)", [token])).toEqual([tenantA]);
    expect(await values("select id from public.spaces")).toEqual([spaceA]);
    expect(await can(tenantA, "media.write")).toBe(true);
    await expectFailure(db, "select public.accept_tenant_invitation($1)", [token], /invalid or expired/);
  });

  scenario("only owners invite, never as owner, and only into their own client", async () => {
    await actAs(db, as(user.editorA));
    await expectFailure(db, "select public.create_tenant_invitation($1, 'a@example.test', 'reviewer')", [tenantA], /not permitted/);
    await actAs(db, as(user.ownerA));
    await expectFailure(db, "select public.create_tenant_invitation($1, 'a@example.test', 'owner')", [tenantA], /not permitted/);
    await expectFailure(db, "select public.create_tenant_invitation($1, 'a@example.test', 'editor')", [tenantB], /not permitted/);
    await expectFailure(db, "select public.create_tenant_invitation($1, 'a@example.test', 'admin')", [tenantA], /invalid role/);
    await db.query("select public.create_tenant_invitation($1, 'a@example.test', 'editor')", [tenantA]);
    await expectFailure(db, "select public.create_tenant_invitation($1, 'a@example.test', 'reviewer')", [tenantA], /already pending/);
    await actAs(db, as(user.ownerB));
    expect(await values("select count(*)::int from public.tenant_invitations")).toEqual([0]);
  });

  scenario("expired and revoked invitations cannot be accepted", async () => {
    await actAs(db, as(user.ownerA));
    const [expired] = await values("select public.create_tenant_invitation($1, $2, 'reviewer')", [tenantA, email("newcomer")]);
    await actAsDatabaseOwner(db);
    await db.query("update public.tenant_invitations set created_at = now() - interval '9 days', expires_at = now() - interval '2 days'");
    await actAs(db, as(user.newcomer));
    await expectFailure(db, "select public.accept_tenant_invitation($1)", [expired], /invalid or expired/);

    await actAs(db, as(user.ownerA));
    const [revoked] = await values("select public.create_tenant_invitation($1, $2, 'reviewer')", [tenantA, email("newcomer")]);
    const [invitation] = await values("select id from public.tenant_invitations where revoked_at is null");
    await actAs(db, as(user.ownerB));
    await expectFailure(db, "select public.revoke_tenant_invitation($1)", [invitation], /not permitted/);
    await actAs(db, as(user.ownerA));
    await db.query("select public.revoke_tenant_invitation($1)", [invitation]);
    await actAs(db, as(user.newcomer));
    await expectFailure(db, "select public.accept_tenant_invitation($1)", [revoked], /invalid or expired/);
    expect(await values("select count(*)::int from public.tenant_memberships")).toEqual([0]);
  });
});

describe("membership management", () => {
  scenario("removing a member revokes access on the next query", async () => {
    await actAs(db, as(user.editorA));
    expect(await values("select id from public.spaces")).toEqual([spaceA]);
    await actAs(db, as(user.ownerA));
    expect(await affected("delete from public.tenant_memberships where user_id = $1 and tenant_id = $2", [user.editorA, tenantA])).toBe(1);
    await actAs(db, as(user.editorA));
    expect(await values("select id from public.spaces")).toEqual([]);
    expect(await values("select name from storage.objects")).toEqual([]);
  });

  scenario("members cannot add, promote or remove owners or other members", async () => {
    await actAs(db, as(user.outsider));
    await expectFailure(db, "insert into public.tenant_memberships (tenant_id, user_id, role) values ($1, $2, 'owner')", [tenantA, user.outsider], /permission denied/);
    await actAs(db, as(user.editorA));
    expect(await affected("delete from public.tenant_memberships where user_id = $1", [user.reviewerA])).toBe(0);
    await actAs(db, as(user.ownerA));
    expect(await affected("delete from public.tenant_memberships where user_id = $1", [user.ownerA])).toBe(0);
    expect(await affected("delete from public.tenant_memberships where user_id = $1", [user.ownerB])).toBe(0);
    await expectFailure(db, "update public.tenant_memberships set role = 'owner' where user_id = $1 and tenant_id = $2", [user.editorA, tenantA]);
    await expectFailure(db, "update public.tenant_memberships set tenant_id = $1 where user_id = $2", [tenantB, user.editorA], /permission denied/);
    expect(await affected("update public.tenant_memberships set role = 'reviewer' where user_id = $1 and tenant_id = $2", [user.editorA, tenantA])).toBe(1);
    await actAs(db, as(user.reviewerA));
    expect(await affected("delete from public.tenant_memberships where user_id = $1", [user.reviewerA])).toBe(1);
  });
});

describe("audit log", () => {
  scenario("audit events are append-only and scoped to the client owner", async () => {
    await actAs(db, as(user.ownerA));
    await db.query("update public.spaces set name = 'Audited' where id = $1", [spaceA]);
    const tenants = await values("select distinct tenant_id from public.audit_events");
    expect(tenants).toEqual([tenantA]);
    await expectFailure(db, "insert into public.audit_events (actor_kind, action, target_type) values ('member', 'x', 'x')", [], /permission denied/);
    await expectFailure(db, "update public.audit_events set action = 'erased'", [], /permission denied/);
    await expectFailure(db, "delete from public.audit_events", [], /permission denied/);

    for (const sub of [user.ownerB, user.editorA]) {
      await actAs(db, as(sub));
      expect(await values("select count(*)::int from public.audit_events where tenant_id = $1", [tenantA])).toEqual([0]);
    }
  });
});

describe("private media storage", () => {
  scenario("the bucket is private and accepts only raster image types", async () => {
    await actAsDatabaseOwner(db);
    const { rows } = await db.query<{ public: boolean; allowed_mime_types: string[] }>(
      "select public, allowed_mime_types from storage.buckets where id = 'tenant-media'",
    );
    expect(rows).toEqual([{ public: false, allowed_mime_types: ["image/jpeg", "image/png", "image/webp"] }]);
  });

  scenario("uploads require media.write in the space's own client", async () => {
    const insert = "insert into storage.objects (bucket_id, name) values ($1, $2)";
    await actAs(db, as(user.editorA));
    expect(await affected(insert, ["tenant-media", `${tenantA}/${spaceA}/new.jpg`])).toBe(1);

    await actAs(db, as(user.reviewerA));
    await expectFailure(db, insert, ["tenant-media", `${tenantA}/${spaceA}/reviewer.jpg`]);

    await actAs(db, as(user.ownerA));
    for (const name of [
      `${tenantB}/${spaceB}/foreign.jpg`,
      `${tenantA}/${spaceB}/mismatched.jpg`,
      `${tenantA}/${spaceA}`,
      `${tenantA}/${spaceA}/../escape.jpg`,
      `${tenantA}//${spaceA}/x.jpg`,
      `not-a-uuid/${spaceA}/x.jpg`,
      `${tenantA.toUpperCase()}/${spaceA}/x.jpg`,
    ])
      await expectFailure(db, insert, ["tenant-media", name]);
    await expectFailure(db, insert, ["some-other-bucket", `${tenantA}/${spaceA}/x.jpg`]);
  });

  scenario("clients cannot overwrite or delete stored media", async () => {
    await actAs(db, as(user.ownerA));
    expect(await affected("update storage.objects set name = $1 where name = $2", [`${tenantA}/${spaceA}/moved.jpg`, objectA])).toBe(0);
    expect(await affected("delete from storage.objects where name = $1", [objectA])).toBe(0);
    await actAsDatabaseOwner(db);
    expect(await values("select count(*)::int from storage.objects")).toEqual([2]);
  });

  scenario("the storage rollback refuses to drop a bucket that still holds media", async () => {
    await actAsDatabaseOwner(db);
    const [storageDown] = (await sqlFiles("rollback")).filter((f) => f.name.includes("storage"));
    await db.exec("savepoint rollback_attempt");
    let failed = false;
    try {
      await db.exec(storageDown.sql);
    } catch {
      failed = true;
    }
    await db.exec("rollback to savepoint rollback_attempt");
    expect(failed).toBe(true);
  });
});

describe("rollback", () => {
  it("removes the foundation and can be re-applied", () =>
    inTransaction(db, async () => {
      await actAsDatabaseOwner(db);
      const rollbacks = (await sqlFiles("rollback")).reverse();
      for (const file of rollbacks) await db.exec(file.sql);
      expect(
        await values(
          "select to_regclass('public.tenants') is null and to_regnamespace('app_private') is null and not exists (select 1 from storage.buckets where id = 'tenant-media')",
        ),
      ).toEqual([true]);
      for (const file of await sqlFiles("migrations")) await db.exec(file.sql);
      expect(await values("select to_regclass('public.spaces') is not null")).toEqual([true]);
    }));
});

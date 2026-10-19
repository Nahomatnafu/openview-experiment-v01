import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  accessRoles,
  grantsTenantWide,
  isSpacePermission,
  permissions,
  roleGrants,
  type AccessRole,
} from "../../src/lib/auth/permissions";
import {
  actAs,
  actAsDatabaseOwner,
  expectExecFailure,
  expectFailure,
  inTransaction,
  openTestDatabase,
  simulateStorageApiCleanup,
  testDatabaseMode,
  sqlFiles,
  type Actor,
  type TestDatabase,
} from "./database";

// Two synthetic clients, "Acme Lofts" (A, two spaces) and "Birch Studio" (B).
// No real people, properties or photographs. In PGlite mode Supabase auth
// claims and storage tables are SIMULATED (see simulated-supabase.sql);
// passing here is not verification of tenant isolation on Supabase.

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
const spaceA = id(201); // assigned to editorA and dual
const spaceB = id(202); // assigned to dual
const spaceA2 = id(203); // unassigned
const objectA = `${tenantA}/${spaceA}/original.jpg`;
const objectB = `${tenantB}/${spaceB}/original.jpg`;
const objectA2 = `${tenantA}/${spaceA2}/original.jpg`;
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
    `insert into public.spaces (id, tenant_id, name) values
       ($1, $2, 'Synthetic loft'), ($3, $4, 'Synthetic studio'), ($5, $2, 'Synthetic gallery')`,
    [spaceA, tenantA, spaceB, tenantB, spaceA2],
  );
  await db.query(
    `insert into public.space_assignments (tenant_id, space_id, user_id) values
       ($1, $2, $3), ($1, $2, $4), ($5, $6, $4)`,
    [tenantA, spaceA, user.editorA, user.dual, tenantB, spaceB],
  );
  await db.query(
    `insert into public.operator_assignments (tenant_id, operator_id, reason, expires_at)
     values ($1, $2, 'Synthetic test assignment', now() + interval '1 day')`,
    [tenantA, user.operator],
  );
  await db.query(
    "insert into storage.objects (bucket_id, name) values ('tenant-media', $1), ('tenant-media', $2), ('tenant-media', $3)",
    [objectA, objectB, objectA2],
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
async function canInSpace(space: string, permission: string) {
  return (await values<boolean>("select public.has_space_permission($1, $2)", [space, permission]))[0];
}
const visibleSpaces = () => values("select id from public.spaces order by id");
const visibleObjects = () => values("select name from storage.objects order by name");

const tenantTables = [
  "tenants",
  "platform_staff",
  "tenant_memberships",
  "tenant_invitations",
  "operator_assignments",
  "audit_events",
  "spaces",
  "space_assignments",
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
    expect(await visibleObjects()).toEqual([]);
    await expectFailure(db, "select public.has_tenant_permission($1, 'space.read')", [tenantA], /permission denied/);
    await expectFailure(db, "select public.has_space_permission($1, 'space.read')", [spaceA], /permission denied/);
    await expectFailure(db, "select public.accept_tenant_invitation('x')", [], /permission denied/);
  });
});

describe("isolation between two clients", () => {
  scenario("a signed-in nonmember sees nothing", async () => {
    await actAs(db, as(user.outsider));
    for (const table of tenantTables)
      expect(await values(`select count(*)::int from public.${table}`)).toEqual([0]);
    expect(await visibleObjects()).toEqual([]);
    expect(await can(tenantA, "space.read")).toBe(false);
    expect(await canInSpace(spaceA, "space.read")).toBe(false);
    await expectFailure(db, "insert into public.spaces (tenant_id, name) values ($1, 'x')", [tenantA]);
  });

  scenario("each client reads only its own rows", async () => {
    await actAs(db, as(user.ownerA));
    expect(await values("select id from public.tenants")).toEqual([tenantA]);
    expect(await visibleSpaces()).toEqual([spaceA, spaceA2]);
    expect(await values("select id from public.spaces where id = $1", [spaceB])).toEqual([]);
    expect(new Set(await values("select tenant_id from public.tenant_memberships"))).toEqual(new Set([tenantA]));
    expect(await visibleObjects()).toEqual([objectA, objectA2]);

    await actAs(db, as(user.ownerB));
    expect(await values("select id from public.tenants")).toEqual([tenantB]);
    expect(await visibleSpaces()).toEqual([spaceB]);
    expect(await visibleObjects()).toEqual([objectB]);
  });

  scenario("a client cannot write another client's rows", async () => {
    await actAs(db, as(user.ownerA));
    await expectFailure(db, "insert into public.spaces (tenant_id, name) values ($1, 'Injected')", [tenantB]);
    expect(await affected("update public.spaces set name = 'Hijacked' where id = $1", [spaceB])).toBe(0);
    expect(await affected("delete from public.spaces where id = $1", [spaceB])).toBe(0);
    expect(await affected("delete from public.tenant_memberships where tenant_id = $1", [tenantB])).toBe(0);
    expect(await affected("delete from public.space_assignments where tenant_id = $1", [tenantB])).toBe(0);

    await actAsDatabaseOwner(db);
    expect(await values("select name from public.spaces where id = $1", [spaceB])).toEqual(["Synthetic studio"]);
    expect(await values("select count(*)::int from public.tenant_memberships where tenant_id = $1", [tenantB])).toEqual([2]);
    expect(await values("select count(*)::int from public.space_assignments where tenant_id = $1", [tenantB])).toEqual([1]);
  });

  scenario("spaces cannot be moved between clients, even by a member of both", async () => {
    await actAs(db, as(user.dual));
    expect(await visibleSpaces()).toEqual([spaceA, spaceB]);
    await expectFailure(db, "update public.spaces set tenant_id = $1 where id = $2", [tenantB, spaceA], /permission denied/);
    await actAsDatabaseOwner(db);
    await expectFailure(db, "update public.spaces set tenant_id = $1 where id = $2", [tenantB, spaceA], /cannot move between tenants/);
  });

  scenario("guessed IDs and unknown permissions do not grant access", async () => {
    await actAs(db, as(user.ownerA));
    expect(await can(id(999), "tenant.read")).toBe(false);
    expect(await can(tenantB, "tenant.read")).toBe(false);
    expect(await canInSpace(id(999), "space.read")).toBe(false);
    expect(await canInSpace(spaceB, "space.read")).toBe(false);
    await expectFailure(db, "select public.has_tenant_permission($1, 'everything')", [tenantA], /unknown permission/);
    await expectFailure(db, "select public.has_space_permission($1, 'ai.generate')", [spaceA], /not a space permission/);
  });
});

describe("client roles", () => {
  scenario("database permissions match the TypeScript matrix for every role", async () => {
    await actAsDatabaseOwner(db);
    for (const permission of permissions)
      expect(
        (await values<boolean>("select app_private.is_space_permission($1)", [permission]))[0],
        `space-scoped ${permission}`,
      ).toBe(isSpacePermission(permission));
    for (const role of accessRoles)
      for (const permission of permissions) {
        expect(
          (await values<boolean>("select app_private.role_grants($1, $2)", [role, permission]))[0],
          `${role} ${permission}`,
        ).toBe(roleGrants(role, permission));
        expect(
          (await values<boolean>("select app_private.role_grants_tenant_wide($1, $2)", [role, permission]))[0],
          `${role} ${permission} tenant-wide`,
        ).toBe(grantsTenantWide(role, permission));
      }

    const actors: [AccessRole, Actor][] = [
      ["owner", as(user.ownerA)],
      ["editor", as(user.editorA)],
      ["reviewer", as(user.reviewerA)],
      ["operator", mfa(user.operator)],
    ];
    for (const [role, actor] of actors) {
      await actAs(db, actor);
      for (const permission of permissions) {
        expect(await can(tenantA, permission), `${role} ${permission}`).toBe(grantsTenantWide(role, permission));
        if (isSpacePermission(permission))
          expect(await canInSpace(spaceA, permission), `${role} ${permission} in assigned space`).toBe(
            roleGrants(role, permission),
          );
      }
    }
  });

  scenario("no client role can generate AI or publish, even with MFA", async () => {
    for (const sub of [user.ownerA, user.editorA, user.reviewerA]) {
      await actAs(db, mfa(sub));
      expect(await can(tenantA, "ai.generate")).toBe(false);
      expect(await can(tenantA, "release.publish")).toBe(false);
    }
  });

  scenario("editors edit assigned spaces, reviewers read, owners create and delete", async () => {
    await actAs(db, as(user.editorA));
    expect(await affected("update public.spaces set name = 'Renamed' where id = $1", [spaceA])).toBe(1);
    expect(await values("select revision from public.spaces where id = $1", [spaceA])).toEqual([1]);
    await expectFailure(db, "insert into public.spaces (tenant_id, name) values ($1, 'New')", [tenantA]);
    expect(await affected("delete from public.spaces where id = $1", [spaceA])).toBe(0);

    await actAs(db, as(user.reviewerA));
    expect(await values("select name from public.spaces where id = $1", [spaceA])).toEqual(["Renamed"]);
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

describe("assigned spaces (architecture: client editor, own assigned spaces)", () => {
  scenario("an editor reaches only assigned spaces within the same client", async () => {
    await actAs(db, as(user.editorA));
    expect(await visibleSpaces()).toEqual([spaceA]);
    expect(await visibleObjects()).toEqual([objectA]);
    expect(await affected("update public.spaces set name = 'Out of scope' where id = $1", [spaceA2])).toBe(0);
    await expectFailure(db, "insert into storage.objects (bucket_id, name) values ('tenant-media', $1)", [
      `${tenantA}/${spaceA2}/upload.jpg`,
    ]);
    expect(await canInSpace(spaceA, "media.write")).toBe(true);
    expect(await canInSpace(spaceA2, "media.write")).toBe(false);
    expect(await canInSpace(spaceA2, "space.read")).toBe(false);
    expect(await can(tenantA, "space.read")).toBe(false);
    expect(await can(tenantA, "tenant.read")).toBe(true);
    expect(await values("select space_id from public.space_assignments")).toEqual([spaceA]);

    await actAs(db, as(user.dual));
    expect(await visibleSpaces()).toEqual([spaceA, spaceB]);

    for (const actor of [as(user.ownerA), as(user.reviewerA), mfa(user.operator)]) {
      await actAs(db, actor);
      expect(await visibleSpaces()).toEqual([spaceA, spaceA2]);
    }
    await actAs(db, as(user.reviewerA));
    expect(await canInSpace(spaceA2, "media.write")).toBe(false);
  });

  scenario("owners assign and unassign editors; access follows on the next query", async () => {
    await actAs(db, as(user.ownerA));
    expect(
      await affected("insert into public.space_assignments (tenant_id, space_id, user_id) values ($1, $2, $3)", [
        tenantA,
        spaceA2,
        user.editorA,
      ]),
    ).toBe(1);
    await actAs(db, as(user.editorA));
    expect(await visibleSpaces()).toEqual([spaceA, spaceA2]);
    expect(await visibleObjects()).toEqual([objectA, objectA2]);

    await actAs(db, as(user.ownerA));
    expect(
      await values(
        "select granted_by from public.space_assignments where space_id = $1 and user_id = $2",
        [spaceA2, user.editorA],
      ),
    ).toEqual([user.ownerA]);
    expect(
      await values("select actor_kind from public.audit_events where action = 'space_assignments.insert' and actor_id = $1", [
        user.ownerA,
      ]),
    ).toEqual(["member"]);
    expect(
      await affected("delete from public.space_assignments where space_id = $1 and user_id = $2", [spaceA2, user.editorA]),
    ).toBe(1);
    await actAs(db, as(user.editorA));
    expect(await visibleSpaces()).toEqual([spaceA]);
  });

  scenario("assignments cannot be self-granted, cross-client, spoofed or given to non-editors", async () => {
    const assign = "insert into public.space_assignments (tenant_id, space_id, user_id) values ($1, $2, $3)";
    const denied = /row-level security|foreign key|permission denied/;
    await actAs(db, as(user.editorA));
    await expectFailure(db, assign, [tenantA, spaceA2, user.editorA], denied);
    expect(await affected("delete from public.space_assignments where user_id = $1", [user.dual])).toBe(0);

    await actAs(db, as(user.ownerA));
    await expectFailure(db, assign, [tenantA, spaceB, user.editorA], denied);
    await expectFailure(db, assign, [tenantB, spaceB, user.editorA], denied);
    await expectFailure(db, assign, [tenantA, spaceA2, user.ownerB], denied);
    await expectFailure(db, assign, [tenantA, spaceA2, user.reviewerA], denied);
    await expectFailure(
      db,
      "insert into public.space_assignments (tenant_id, space_id, user_id, granted_by) values ($1, $2, $3, $4)",
      [tenantA, spaceA2, user.editorA, user.ownerB],
      /permission denied/,
    );

    await actAs(db, mfa(user.operator));
    await expectFailure(db, assign, [tenantA, spaceA2, user.editorA], denied);

    await actAs(db, as(user.ownerB));
    expect(await values("select count(*)::int from public.space_assignments where tenant_id = $1", [tenantA])).toEqual([0]);
  });

  scenario("a stale assignment grants nothing after demotion, even via another client", async () => {
    // dual: editor in both clients, assigned to spaceA. Demote dual in A only.
    await actAsDatabaseOwner(db);
    await db.query("update public.tenant_memberships set role = 'reviewer' where tenant_id = $1 and user_id = $2", [
      tenantA,
      user.dual,
    ]);
    await actAs(db, as(user.dual));
    expect(await canInSpace(spaceA, "media.write")).toBe(false);
    expect(await canInSpace(spaceA, "space.read")).toBe(true);
    // Mismatched tenant/space pair against the internal policy helper.
    expect(
      (await values<boolean>("select app_private.space_permission($1, $2, 'media.write')", [tenantB, spaceA]))[0],
    ).toBe(false);
    await expectFailure(db, "insert into storage.objects (bucket_id, name) values ('tenant-media', $1)", [
      `${tenantA}/${spaceA}/after-demotion.jpg`,
    ]);
  });

  scenario("removing a membership removes that editor's assignments", async () => {
    await actAs(db, as(user.ownerA));
    await db.query("delete from public.tenant_memberships where tenant_id = $1 and user_id = $2", [tenantA, user.editorA]);
    await actAsDatabaseOwner(db);
    expect(await values("select count(*)::int from public.space_assignments where user_id = $1", [user.editorA])).toEqual([0]);
  });
});

describe("operator boundaries", () => {
  scenario("an assigned operator with MFA reaches only the assigned client", async () => {
    await actAs(db, mfa(user.operator));
    expect(await visibleSpaces()).toEqual([spaceA, spaceA2]);
    expect(await visibleObjects()).toEqual([objectA, objectA2]);
    expect(await can(tenantA, "ai.generate")).toBe(true);
    expect(await can(tenantB, "ai.generate")).toBe(false);
    expect(await affected("delete from public.spaces where id = $1", [spaceA])).toBe(0);
  });

  scenario("operator access requires MFA, an assignment, and an unexpired grant", async () => {
    await actAs(db, as(user.operator, "aal1"));
    expect(await visibleSpaces()).toEqual([]);
    expect(await can(tenantA, "ai.generate")).toBe(false);

    await actAs(db, mfa(user.idleOperator));
    expect(await visibleSpaces()).toEqual([]);

    await actAsDatabaseOwner(db);
    await db.query(
      "update public.operator_assignments set created_at = now() - interval '2 days', expires_at = now() - interval '1 day'",
    );
    await actAs(db, mfa(user.operator));
    expect(await visibleSpaces()).toEqual([]);

    await actAsDatabaseOwner(db);
    await db.query("update public.operator_assignments set expires_at = now() + interval '1 day', revoked_at = now()");
    await actAs(db, mfa(user.operator));
    expect(await visibleSpaces()).toEqual([]);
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
    expect(await visibleSpaces()).toEqual([]);
    expect(await visibleObjects()).toEqual([]);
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
    expect(await visibleSpaces()).toEqual([spaceB]);
    await actAs(db, as(user.ownerB));
    expect(await values("select reason from public.operator_assignments")).toEqual(["Synthetic upload help"]);
    expect(await values("select actor_kind from public.audit_events where action = 'operator_assignments.insert'")).toEqual(["admin"]);
    await actAs(db, as(user.ownerA));
    expect(await values("select id from public.operator_assignments where tenant_id = $1", [tenantB])).toEqual([]);

    await actAs(db, mfa(user.admin));
    await db.query("select public.admin_revoke_operator_access($1)", [assignment]);
    await actAs(db, mfa(user.idleOperator));
    expect(await visibleSpaces()).toEqual([]);
  });
});

describe("invitations", () => {
  scenario("an invited editor accepts once with the matching confirmed email, then needs an assignment", async () => {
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
    expect(await values("select id from public.tenants")).toEqual([tenantA]);
    expect(await visibleSpaces()).toEqual([]);
    expect(await can(tenantA, "media.write")).toBe(false);
    await expectFailure(db, "select public.accept_tenant_invitation($1)", [token], /invalid or expired/);

    await actAs(db, as(user.ownerA));
    await db.query("insert into public.space_assignments (tenant_id, space_id, user_id) values ($1, $2, $3)", [
      tenantA,
      spaceA,
      user.newcomer,
    ]);
    await actAs(db, as(user.newcomer));
    expect(await visibleSpaces()).toEqual([spaceA]);
    expect(await canInSpace(spaceA, "media.write")).toBe(true);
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
    expect(await visibleSpaces()).toEqual([spaceA]);
    await actAs(db, as(user.ownerA));
    expect(await affected("delete from public.tenant_memberships where user_id = $1 and tenant_id = $2", [user.editorA, tenantA])).toBe(1);
    await actAs(db, as(user.editorA));
    expect(await visibleSpaces()).toEqual([]);
    expect(await visibleObjects()).toEqual([]);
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
  scenario("audit events are append-only for clients and scoped to the client owner", async () => {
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

  // R2: the service credential used by server workers must not rewrite history.
  scenario("the service role reads and appends audit events but cannot rewrite them", async () => {
    await actAs(db, "service_role");
    expect(await values("select current_user")).toEqual(["service_role"]);
    const before = (await values<number>("select count(*)::int from public.audit_events"))[0];
    expect(before).toBeGreaterThan(0);
    await expectFailure(db, "update public.audit_events set action = 'erased'", [], /permission denied/);
    await expectFailure(db, "delete from public.audit_events", [], /permission denied/);
    await expectFailure(db, "truncate public.audit_events", [], /permission denied/);
    await expectFailure(
      db,
      "insert into public.audit_events (actor_id, actor_kind, action, target_type) values ($1, 'operator', 'spaces.update', 'spaces')",
      [user.operator],
      /permission denied/,
    );
    await expectFailure(db, "select setval('public.audit_events_id_seq', 1)", [], /permission denied/);

    await db.query("select public.record_service_audit($1, 'service.media.read', 'storage_object', $2)", [tenantA, objectA]);
    await expectFailure(
      db,
      "select public.record_service_audit($1, 'spaces.update', 'spaces', $2)",
      [tenantA, spaceA],
      /invalid audit event/,
    );
    const { rows } = await db.query<{ actor_id: string | null; actor_kind: string }>(
      "select actor_id, actor_kind from public.audit_events where action = 'service.media.read'",
    );
    expect(rows).toEqual([{ actor_id: null, actor_kind: "service" }]);

    // Still able to do legitimate bootstrap work.
    expect(await affected("insert into public.platform_staff (user_id, role) values ($1, 'operator')", [user.outsider])).toBe(1);
  });

  scenario("clients and anonymous callers cannot use the service append path", async () => {
    for (const actor of [mfa(user.ownerA), "anon" as const]) {
      await actAs(db, actor);
      await expectFailure(
        db,
        "select public.record_service_audit($1, 'service.forged', 'spaces', null)",
        [tenantA],
        /permission denied/,
      );
    }
  });

  scenario("ordinary statements by the table owner cannot rewrite audit events", async () => {
    await actAsDatabaseOwner(db);
    await expectFailure(db, "update public.audit_events set action = 'erased'", [], /append-only/);
    await expectFailure(db, "delete from public.audit_events", [], /append-only/);
    await expectFailure(db, "truncate public.audit_events", [], /append-only/);
  });
});

// R3 plus general least privilege for the API roles.
describe("API role privileges", () => {
  scenario("API roles hold no sequence privileges", async () => {
    await actAsDatabaseOwner(db);
    expect(
      await values(
        "select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'S'",
      ),
    ).toEqual([1]);
    const leaks = await values(`
      select c.relname || ':' || r.name || ':' || p.priv
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join (values ('public'), ('anon'), ('authenticated'), ('service_role')) as r (name)
      cross join (values ('USAGE'), ('SELECT'), ('UPDATE')) as p (priv)
      where n.nspname = 'public' and c.relkind = 'S' and has_sequence_privilege(r.name, c.oid, p.priv)`);
    expect(leaks).toEqual([]);

    for (const actor of [as(user.ownerA), "anon" as const]) {
      await actAs(db, actor);
      await expectFailure(db, "select setval('public.audit_events_id_seq', 1)", [], /permission denied/);
      await expectFailure(db, "select nextval('public.audit_events_id_seq')", [], /permission denied/);
    }
  });

  scenario("table privileges are least-privilege for every API role", async () => {
    await actAsDatabaseOwner(db);
    const grants = await values(`
      select c.relname || ':' || r.name || ':' || p.priv
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      cross join (values ('public'), ('anon'), ('authenticated'), ('service_role')) as r (name)
      cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) as p (priv)
      where n.nspname = 'public' and c.relkind = 'r' and has_table_privilege(r.name, c.oid, p.priv)
      order by 1`);
    const forbidden = grants.filter((grant) => {
      const [table, role, priv] = grant.split(":");
      if (role === "public" || role === "anon") return true;
      if (["TRUNCATE", "REFERENCES", "TRIGGER"].includes(priv)) return true;
      return table === "audit_events" && priv !== "SELECT";
    });
    expect(forbidden).toEqual([]);
    expect(grants).toContain("audit_events:service_role:SELECT");
    expect(grants).toContain("spaces:service_role:INSERT");
  });

  scenario("anonymous callers cannot execute any OpenView function", async () => {
    const manifest = await openviewFunctionManifest();
    const { openview, provider, unknown } = await classifyFunctions(manifest);
    expect([...new Set(openview.map((f) => f.name))].sort()).toEqual(manifest);
    expect(openview.filter((f) => f.anon).map((f) => f.signature)).toEqual([]);
    expect(unknown.map((f) => f.signature)).toEqual([]);
    if (provider.length)
      console.info(`Provider helpers outside the OpenView scan: ${provider.map((f) => f.signature).join(", ")}`);
  });

  scenario("the function scan excludes only exact provider helpers and still reports unlisted functions", async () => {
    const manifest = await openviewFunctionManifest();
    await actAsDatabaseOwner(db);
    const present = await values<number>(
      "select count(*)::int from pg_proc where oid = to_regprocedure('public.rls_auto_enable()')",
    );
    // Real projects created with automatic RLS already have this helper.
    if (present[0] === 0)
      await db.exec("create function public.rls_auto_enable() returns event_trigger language plpgsql as $$ begin end $$");
    await db.exec(`
      create function public.rls_auto_enable(p integer) returns integer language sql as $$ select p $$;
      create function public.openview_unlisted_rpc() returns integer language sql as $$ select 1 $$;
      create function app_private.unlisted_helper() returns integer language sql as $$ select 1 $$;`);

    const { openview, provider, unknown } = await classifyFunctions(manifest);
    expect(provider.map((f) => f.signature)).toEqual(["public.rls_auto_enable()"]);
    expect(unknown.map((f) => f.signature)).toEqual([
      "app_private.unlisted_helper()",
      "public.openview_unlisted_rpc()",
      "public.rls_auto_enable(p integer)",
    ]);
    expect(openview.filter((f) => f.anon)).toEqual([]);
  });
});

// R4: the OpenView function set is derived from the migration files, so a new
// application function is scanned without editing a list. Every creation
// statement must be schema-qualified and parsed, or the derivation fails.
async function openviewFunctionManifest() {
  const sql = (await sqlFiles("migrations")).map((f) => f.sql).join("\n");
  const statements = sql.match(/\bcreate\s+(?:or\s+replace\s+)?(?:function|procedure)\b/gi) ?? [];
  const names = [
    ...sql.matchAll(/\bcreate\s+(?:or\s+replace\s+)?function\s+(public|app_private)\.([a-z_][a-z0-9_]*)\s*\(/gi),
  ].map((m) => `${m[1]}.${m[2]}`.toLowerCase());
  expect(names.length).toBe(statements.length);
  expect(names.length).toBeGreaterThan(0);
  return [...new Set(names)].sort();
}

// Supabase-owned helpers that may exist in public, matched by exact identity
// and return type. They are reported, never revoked or altered by OpenView.
const providerHelpers = [{ signature: "public.rls_auto_enable()", returns: "event_trigger" }];

interface FunctionRow {
  name: string;
  signature: string;
  returns: string;
  anon: boolean;
}

async function classifyFunctions(manifest: string[]) {
  await actAsDatabaseOwner(db);
  const { rows } = await db.query<FunctionRow>(`
    select n.nspname || '.' || p.proname as name,
           n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as signature,
           format_type(p.prorettype, null) as returns,
           has_function_privilege('anon', p.oid, 'EXECUTE') as anon
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'app_private')
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    order by 2`);
  const isProvider = (f: FunctionRow) =>
    providerHelpers.some((h) => h.signature === f.signature && h.returns === f.returns);
  const openview = rows.filter((f) => manifest.includes(f.name));
  const rest = rows.filter((f) => !manifest.includes(f.name));
  return { openview, provider: rest.filter(isProvider), unknown: rest.filter((f) => !isProvider(f)) };
}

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
    const reservation = await db.query<{ original_path: string }>("select * from public.reserve_space_asset($1, $2, $3, $4)", [spaceA, "Exact_Upload.jpg", "image/jpeg", 100]);
    expect(await affected(insert, ["tenant-media", reservation.rows[0].original_path])).toBe(1);
    await expectFailure(db, insert, ["tenant-media", `${tenantA}/${spaceA}/unreserved.jpg`]);
    await expectFailure(db, insert, ["tenant-media", `${tenantA}/${spaceA2}/unassigned.jpg`]);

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

  // Real Supabase rejects every direct DELETE on storage tables, even one that
  // matches no rows; the simulator models that guard. Only that exact denial
  // is accepted, and every original row must be unchanged afterward.
  scenario("clients cannot overwrite or delete stored media", async () => {
    const before = await mediaRows();
    await actAs(db, as(user.ownerA));
    expect(await affected("update storage.objects set name = $1 where name = $2", [`${tenantA}/${spaceA}/moved.jpg`, objectA])).toBe(0);
    expect(await affected("update storage.objects set metadata = '{}'::jsonb")).toBe(0);
    for (const where of ["name = $1", "bucket_id = 'tenant-media' or name = $1", "false and name = $1"])
      await expectFailure(db, `delete from storage.objects where ${where}`, [objectA], providerDeletionDenial);
    expect(await mediaRows()).toEqual(before);
    expect(before).toHaveLength(3);
  });

  scenario("no storage policy lets any API role update or delete objects", async () => {
    await actAsDatabaseOwner(db);
    expect(
      await values(`
        select policyname || ':' || cmd from pg_policies
        where schemaname = 'storage' and tablename = 'objects'
          and cmd in ('UPDATE', 'DELETE', 'ALL')
          and roles && array['public', 'anon', 'authenticated']::name[]`),
    ).toEqual([]);
    expect(
      await values(
        "select policyname || ':' || cmd || ':' || array_to_string(roles, ',') from pg_policies where schemaname = 'storage' and policyname like 'openview_tenant_media%' order by 1",
      ),
    ).toEqual(["openview_tenant_media_insert:INSERT:authenticated", "openview_tenant_media_select:SELECT:authenticated"]);
  });

  // The Storage API deletes as the requesting user with the guard released,
  // so row-level security must still deny it. Modelled only in the simulator;
  // the real-API counterpart needs signed-in client sessions (still open).
  it.skipIf(testDatabaseMode() === "real-supabase")(
    "with the simulated Storage API deletion path, RLS still denies client deletes (simulator only)",
    () =>
      inTransaction(db, async () => {
        await seed();
        const before = await mediaRows();
        await actAs(db, as(user.ownerA));
        await db.query("select set_config('openview_sim.storage_api', 'on', true)");
        expect(await affected("delete from storage.objects where bucket_id = 'tenant-media'")).toBe(0);
        await actAs(db, as(user.outsider));
        await db.query("select set_config('openview_sim.storage_api', 'on', true)");
        expect(await affected("delete from storage.objects")).toBe(0);
        expect(await mediaRows()).toEqual(before);
      }),
  );
});

const providerDeletionDenial = /Direct deletion from storage tables is not allowed\. Use the Storage API instead\./;

async function mediaRows() {
  await actAsDatabaseOwner(db);
  return values("select to_jsonb(o)::text from storage.objects o where bucket_id = 'tenant-media' order by name");
}

// R1: the storage migration must not silently adopt an existing bucket.
describe("storage bucket provisioning", () => {
  const removeStoragePolicies = `
    drop policy openview_tenant_media_insert on storage.objects;
    drop policy openview_tenant_media_select on storage.objects;
    drop function app_private.media_path_allows(text, text, text);`;

  async function storageMigration() {
    const [file] = (await sqlFiles("migrations")).filter((f) => f.name.includes("storage"));
    return file.sql;
  }

  // Simulates an existing tenant-media bucket created outside this migration,
  // then re-runs the actual storage migration against it.
  async function withExistingBucket(
    config: { public: boolean; fileSizeLimit: number | null; mimeTypes: string[] | null },
    run: (migration: string) => Promise<void>,
  ) {
    await inTransaction(db, async () => {
      await actAsDatabaseOwner(db);
      await db.exec(removeStoragePolicies);
      await db.query(
        "update storage.buckets set public = $1, file_size_limit = $2, allowed_mime_types = $3 where id = 'tenant-media'",
        [config.public, config.fileSizeLimit, config.mimeTypes],
      );
      await run(await storageMigration());
    });
  }

  const openviewPolicies = () =>
    values("select count(*)::int from pg_policies where schemaname = 'storage' and policyname like 'openview_tenant_media%'");

  it("aborts on an existing public or permissive bucket and leaves it unadopted", async () => {
    const conflicting = [
      { public: true, fileSizeLimit: null, mimeTypes: null },
      { public: true, fileSizeLimit: 52428800, mimeTypes: ["image/jpeg", "image/png", "image/webp"] },
      { public: false, fileSizeLimit: 52428800, mimeTypes: null },
      { public: false, fileSizeLimit: 52428800, mimeTypes: ["image/jpeg", "image/png", "image/webp", "image/svg+xml"] },
      { public: false, fileSizeLimit: 524288000, mimeTypes: ["image/jpeg", "image/png", "image/webp"] },
      { public: false, fileSizeLimit: null, mimeTypes: ["image/jpeg", "image/png", "image/webp"] },
    ];
    for (const config of conflicting)
      await withExistingBucket(config, async (migration) => {
        await expectExecFailure(db, migration, /already exists with a different configuration/);
        const { rows } = await db.query<{ public: boolean; file_size_limit: number | null }>(
          "select public, file_size_limit from storage.buckets where id = 'tenant-media'",
        );
        expect(rows[0].public).toBe(config.public);
        expect(rows[0].file_size_limit === null ? null : Number(rows[0].file_size_limit)).toBe(config.fileSizeLimit);
        expect(await openviewPolicies()).toEqual([0]);
      });
  });

  it("aborts on a matching bucket that already holds objects", () =>
    withExistingBucket(
      { public: false, fileSizeLimit: 52428800, mimeTypes: ["image/jpeg", "image/png", "image/webp"] },
      async (migration) => {
        await db.query("insert into storage.objects (bucket_id, name) values ('tenant-media', 'unrelated/file.jpg')");
        await expectExecFailure(db, migration, /already contains objects/);
      },
    ));

  it("accepts an identical, empty bucket", () =>
    withExistingBucket(
      { public: false, fileSizeLimit: 52428800, mimeTypes: ["image/webp", "image/jpeg", "image/png"] },
      async (migration) => {
        await db.exec(migration);
        expect(await openviewPolicies()).toEqual([2]);
      },
    ));
});

// R5: rollback never deletes storage rows directly. It refuses while media or
// the bucket remain, and succeeds once cleanup went through the Storage API.
describe("rollback", () => {
  const rollbackFile = async (part: "storage" | "foundation") =>
    (await sqlFiles("rollback")).find((f) => (part === "storage") === f.name.includes("storage"))!.sql;
  const storageInstalled = () =>
    values(
      "select (select count(*)::int from pg_policies where schemaname = 'storage' and policyname like 'openview_tenant_media%') + (select count(*)::int from storage.buckets where id = 'tenant-media')",
    );

  it("rollback scripts never delete or truncate storage rows directly", async () => {
    for (const file of await sqlFiles("rollback")) {
      const code = file.sql.replace(/--.*$/gm, "");
      expect(code).not.toMatch(/\b(delete\s+from|truncate)\s+(table\s+)?(only\s+)?storage\./i);
    }
  });

  scenario("the storage rollback refuses, changing nothing, while the bucket holds media", async () => {
    await actAsDatabaseOwner(db);
    const before = await mediaRows();
    await expectExecFailure(db, await rollbackFile("storage"), /tenant-media still holds 3 object\(s\); refusing to roll back/);
    expect(await mediaRows()).toEqual(before);
    expect(await storageInstalled()).toEqual([3]);
  });

  it("the storage rollback refuses while the empty bucket still exists", () =>
    inTransaction(db, async () => {
      await actAsDatabaseOwner(db);
      expect(await values("select count(*)::int from storage.objects where bucket_id = 'tenant-media'")).toEqual([0]);
      await expectExecFailure(db, await rollbackFile("storage"), /tenant-media still exists; refusing to roll back/);
      expect(await storageInstalled()).toEqual([3]);
    }));

  it("the foundation rollback refuses while tenant-media storage is installed", () =>
    inTransaction(db, async () => {
      await actAsDatabaseOwner(db);
      await expectExecFailure(db, await rollbackFile("foundation"), /storage is still installed; run the storage rollback first/);
      expect(await values("select to_regclass('public.tenants') is not null")).toEqual([true]);
      expect(await storageInstalled()).toEqual([3]);
    }));

  // Needs the staging tenant-media bucket deleted through the Storage API, a
  // committed, destructive step this suite does not take on a shared project.
  // The API cleanup itself is exercised on a disposable bucket in
  // storage-api.test.ts.
  it.skipIf(testDatabaseMode() === "real-supabase")(
    "after Storage API cleanup the rollback removes the foundation and a clean re-apply creates a private bucket (simulator only)",
    () =>
      inTransaction(db, async () => {
        await seed();
        await simulateStorageApiCleanup(db, "tenant-media");
        for (const file of (await sqlFiles("rollback")).filter(f => f.name.includes("cloud_tours"))) await db.exec(file.sql);
        await db.exec(await rollbackFile("storage"));
        await db.exec(await rollbackFile("foundation"));
        expect(
          await values(
            "select to_regclass('public.tenants') is null and to_regclass('public.space_assignments') is null and to_regnamespace('app_private') is null and not exists (select 1 from storage.buckets where id = 'tenant-media')",
          ),
        ).toEqual([true]);
        expect(await storageInstalled()).toEqual([0]);
        for (const file of await sqlFiles("migrations")) await db.exec(file.sql);
        expect(await values("select to_regclass('public.space_assignments') is not null")).toEqual([true]);
        expect(await values("select public from storage.buckets where id = 'tenant-media'")).toEqual([false]);
      }),
  );
});

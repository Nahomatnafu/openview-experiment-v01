# P1 tenant and authorization foundation

October 18, 2026. Branch codex/claude-tenant-foundation, contributed by Claude Code for Codex review in draft PR #1. **Provisional shared contract. Not production-ready. Tenant isolation is not verified on Supabase.** The checks that would verify it could not run in this environment (no Docker, Supabase CLI, psql or Supabase project); see [Verification status](#verification-status).

Revision 2 addresses Codex's review of 8a2c8c0 (docs/CLAUDE_TENANT_FOUNDATION_REVIEW.md on codex/commercial-launch-research): R1–R3 and the assigned-space editor contract. See [Review fixes](#review-fixes-revision-2).

This slice is the database and authorization layer only. It does not add sign-in, sessions, UI, uploads or deployment. The existing static viewer, hotspots, local AI Studio and phone demo are unchanged.

## What is implemented

| Piece | Location |
| --- | --- |
| Tenant schema, roles, space assignments, RLS, audited workflows | [supabase/migrations/20261018000000_tenant_foundation.sql](../supabase/migrations/20261018000000_tenant_foundation.sql) |
| Private tenant-media bucket and storage policies | [supabase/migrations/20261018000100_tenant_media_storage.sql](../supabase/migrations/20261018000100_tenant_media_storage.sql) |
| Manual rollback scripts | [supabase/rollback/](../supabase/rollback/) |
| Permission matrix mirror (UI hints only) | [src/lib/auth/permissions.ts](../src/lib/auth/permissions.ts) |
| Framework-agnostic server authorization helpers | [src/lib/auth/authorize.ts](../src/lib/auth/authorize.ts) |
| Database policy tests and harness | [supabase/tests/](../supabase/tests/) |

### Data model

- **tenants**: one paying client account. Created only by an MFA-verified OpenView admin through `admin_create_tenant`. There is no self-service tenant creation or public sign-up path.
- **tenant_memberships** `(tenant_id, user_id)`: role `owner`, `editor` or `reviewer`. Rows are created by accepting an invitation, or by the service role. Owners can switch a non-owner between editor and reviewer, and remove non-owners. Any non-owner may leave.
- **space_assignments** `(tenant_id, space_id, user_id)`: which spaces an editor may work in. Owners create and delete them, and editors see their own. Composite foreign keys reference `spaces (tenant_id, id)` and `tenant_memberships (tenant_id, user_id)`, so neither the space nor the user can come from another client. Assignments are deleted with the membership or the space. An insert policy allows only current editors as targets. `granted_by` is server-set.
- **tenant_invitations**: email-bound, single-use, at most 14 days. The token is 244 random bits from two v4 UUIDs. Only its SHA-256 is stored; `token_hash` cannot be selected by API roles, and the raw token is returned once. Acceptance requires a signed-in user whose confirmed `auth.users` email matches. Every failure returns one generic message. An invited editor sees no spaces until assigned.
- **platform_staff**: OpenView `admin` / `operator`. No client or API write path exists; bootstrap with the service role.
- **operator_assignments**: an operator's access to one tenant. It needs a reason and expires (default 8 hours, maximum 30 days). It is revocable and visible to that tenant's owners. Only an MFA-verified admin can grant it.
- **audit_events**: append-only. Triggers record actor, actor kind, tenant and old/new values (never `token_hash`) for every write to the tables above. Owners read their tenant's events; admins read all. The service role can read and can append only through `record_service_audit`, always recorded as `service` with a `service.*` action. A trigger also rejects UPDATE, DELETE and TRUNCATE from the table owner's ordinary statements. **Trust boundary:** the database owner or a superuser can still disable that trigger or drop the table. The guarantee is "no API role, including the service role, can rewrite history"; it does not hold against database administrators. Retention or archival needs a separately reviewed owner-level migration.
- **spaces**: the minimal tenant-owned content table. `tenant_id`, `created_by` and `revision` are server-controlled, and a trigger forbids moving a space between tenants. `unique (tenant_id, id)` lets later tables use composite keys.
- **storage bucket `tenant-media`**: private, 50 MB, JPEG/PNG/WebP. Keys are `<tenant_id>/<space_id>/<file>`. The space must belong to that tenant, and empty, `.`, `..` and non-lowercase-UUID segments are rejected. Reads need `media.read` and uploads `media.write` *in that space*, so editors are limited to their assignments. There are no update or delete policies: objects are immutable to clients. The migration refuses to adopt a pre-existing bucket unless it is identical and empty (see R1).

### Permission matrix

| Permission | owner | editor | reviewer | operator* |
| --- | :-: | :-: | :-: | :-: |
| tenant.read, member.read | ✓ | ✓ | ✓ | ✓ |
| space.read, media.read | ✓ | assigned | ✓ | ✓ |
| space.update, media.write, hotspot.write | ✓ | assigned | | ✓ |
| member.manage (invite, remove and assign editors/reviewers) | ✓ | | | |
| space.create | ✓ | | | ✓ |
| space.delete | ✓ | | | |
| review.approve | ✓ | | ✓ | |
| ai.generate, release.publish | | | | ✓ |
| audit.read | ✓ | | | |

"Assigned" means only in spaces listed in `space_assignments` for that editor. Two server-callable checks exist, and both run under the caller's own JWT:

- **`public.has_tenant_permission(tenant, permission)`** answers account-wide rights. It is false for an editor's space-scoped permissions.
- **`public.has_space_permission(space, permission)`** answers per space. It looks the tenant up from the space and never accepts it from the caller.

Policies use the internal `app_private.space_permission(tenant_id, space_id, permission)` with the row's own IDs, so `INSERT … RETURNING` works. That helper also requires the assignment's tenant to match. Unknown permissions raise an error, and unknown or foreign tenants and spaces return false.

\*Operator rights need an active, unexpired, unrevoked assignment for that tenant **and** an `aal2` (MFA) session. Admins have no content access without an audited self-assignment. Roles are not copied into JWT claims, so removals take effect on the next query. Exception: storage signed URLs that were already issued stay valid until they expire.

`hotspot.write`, `review.approve`, `ai.generate` and `release.publish` have no tables yet. They fix the contract for P2/P3.

## Review fixes (revision 2)

| Finding | Fix | Regression tests |
| --- | --- | --- |
| **R1** Existing `tenant-media` bucket silently kept (`ON CONFLICT DO NOTHING`) | The storage migration inserts the bucket only if absent. If one exists, it aborts unless the bucket is private, has a 50 MB limit and exactly JPEG/PNG/WebP (in any order), **and** holds no objects. It never alters or adopts another bucket. | "storage bucket provisioning": six conflicting configurations each abort and leave the bucket unadopted, with no OpenView policies created. A matching bucket that holds objects aborts. An identical empty bucket is accepted. The rollback test also asserts that a clean install creates a private bucket. |
| **R2** service_role had ALL on `audit_events` | The service role gets `SELECT` only on `audit_events`, and appends through `record_service_audit`. All `GRANT ALL` to service_role is replaced with SELECT/INSERT/UPDATE/DELETE on operational tables, so no TRUNCATE, REFERENCES or TRIGGER. An append-only trigger blocks owner UPDATE/DELETE/TRUNCATE. The trust boundary is documented above. | Service role: UPDATE, DELETE, TRUNCATE, direct INSERT and `setval` are each denied; reads and the controlled append work, and actions outside `service.*` are rejected; it can still bootstrap staff. Clients and anon cannot call the append function. The owner's ordinary statements hit the append-only trigger. A least-privilege scan covers every public table and API role. |
| **R3** Inherited sequence privileges | `revoke all on sequence public.audit_events_id_seq from public, anon, authenticated, service_role`. Only the table owner, inside the audited append path, uses it. | No USAGE/SELECT/UPDATE on any public sequence for PUBLIC, anon, authenticated or service_role, and `setval`/`nextval` are denied. A scan also confirms anon can execute no OpenView function. |
| **Editor scope** (shared contract) | Implemented the architecture as written ("client editor: own assigned spaces") rather than changing the product model. `space_assignments`, space-scoped permissions and `has_space_permission` are enforced for space rows and media. Owners, reviewers and assigned operators keep account-wide access. | Client A has two spaces. An editor assigned to one cannot read, write, list or upload to the other, while owners, reviewers and operators see both. Assign and unassign take effect on the next query. Assignments cannot be self-granted, cross-client, given to non-editors, spoofed (`granted_by`) or created by operators. A stale assignment grants nothing after demotion, even through a mismatched tenant/space pair. Membership removal cascades. The TypeScript and SQL matrices are compared per role, both account-wide and per space. |

Mutation check (development evidence only): reintroducing each original defect makes the suite fail.

| Reintroduced defect | Failing tests |
| --- | ---: |
| R1 `ON CONFLICT DO NOTHING` | 2 |
| R2 `GRANT ALL` | 2 |
| R2 trigger removed | 1 |
| R3 sequence revoke removed | 2 |
| Account-wide editors | 7 |
| Assignment tenant match removed | 1 |
| Spaces readable by all | 11 |
| Operator access without MFA | 1 |

Every original was restored after each run.

## Verification status

| Check | Status |
| --- | --- |
| Migration SQL executes on PostgreSQL 18.3 (PGlite 0.5.8) | Passed |
| 43 database policy tests under `SET ROLE anon` / `authenticated` / `service_role` | Passed on PGlite with **simulated** Supabase auth and storage |
| Regression mutations for R1–R3 and editor scope | Passed (table above) |
| Rollback removes everything; clean re-apply creates a private bucket | Passed in PGlite, inside a rolled-back transaction |
| Same suite against a disposable real Supabase database | **Not run: blocked** |
| Supabase's real default grants on sequences and functions (R3) | **Not verified**; only the shim models them |
| Storage API behaviour (public-bucket bypass for R1, upload/download, signed URL expiry) | **Not tested** |
| PostgREST JWT verification, GoTrue sign-in and MFA | **Not tested** |
| Next.js session handling | **Not implemented** (static export) |

What PGlite simulates ([simulated-supabase.sql](../supabase/tests/simulated-supabase.sql)):

- the `anon`, `authenticated` and `service_role` roles (service_role with BYPASSRLS)
- Supabase's default public-schema grants on tables, functions and sequences
- a three-column `auth.users`
- `auth.uid()` / `auth.jwt()` reading `request.jwt.claims`
- minimal `storage.buckets` / `storage.objects` tables

Tests set claims directly, including `aal`; no token signature is checked. This is development evidence about the SQL. It is not proof that the Supabase stack isolates tenants, and it does not complete P1.

## Run the tests

~~~sh
npm run test:db        # PGlite, simulated Supabase platform
~~~

These steps against a disposable real Supabase stack are documented but **not yet executed**. They are required before tenant isolation can be called verified.

1. Install Docker Desktop and a pinned Supabase CLI. Record the version here.
2. If `supabase/config.toml` is absent, run `supabase init`; it keeps `supabase/migrations`. Configure invite-only auth, and verify the key names against the generated file:
   - `[auth] enable_signup = false`
   - `[auth.email] enable_confirmations = true`
   - TOTP MFA enrollment and verification enabled
3. Start the stack and apply the migrations:
   ```sh
   supabase start
   supabase db reset
   ```
4. Run the suite against the local database:
   ```sh
   OPENVIEW_TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run test:db
   ```
   Non-local hosts are refused unless `OPENVIEW_TEST_DATABASE_ALLOW_REMOTE=1` is set deliberately. Every test is rolled back.
5. Record exact results. Expected adjustments to watch for, all unverified:
   - seeding `auth.users` with three columns
   - inserting fixture rows into `storage.objects` as `postgres`
   - dropping and recreating storage policies in the R1 tests
   - hosted Supabase rejecting direct DELETE on storage tables (affects the rollback test and script)
6. Inspect the real defaults to confirm the R3 privilege scans: `has_sequence_privilege`, `has_function_privilege` and `has_table_privilege` for anon, authenticated and service_role.
7. Through the Supabase client and Storage API, with two signed-in users per client:
   - sign-in, MFA `aal2` and invitation acceptance
   - an editor's upload and download in assigned versus unassigned spaces
   - signed URL expiry after removal
   - that a public bucket really bypasses object RLS (the R1 rationale)

Mocks and PGlite cannot cover these.

## Apply, roll back and pilot procedures

The Supabase CLI applies `supabase/migrations` in filename order. Do not push to any hosted project until Codex approves and the owner provides it. If the storage migration aborts on an existing bucket, inspect who created that bucket; do not force it.

Bootstrap the first admin with the service role:

~~~sql
insert into public.platform_staff (user_id, role) values ('<auth user id>', 'admin');
~~~

**Ownership transfer and recovery (pilot procedure, service role only):**

1. Verify the requester's identity and authority out of band.
2. Confirm the new owner's `auth.users` row exists with a confirmed email.
3. In one transaction:
   ```sql
   insert into public.tenant_memberships (tenant_id, user_id, role)
     values ('<tenant>', '<new owner>', 'owner')
     on conflict (tenant_id, user_id) do update set role = 'owner';
   ```
   Then demote or remove the previous owner if requested.
4. Record the reason:
   ```sql
   select public.record_service_audit('<tenant>', 'service.ownership.transfer', 'tenant', '<tenant>', '{"ticket": "<reference>"}');
   ```

Membership triggers record the row changes. Recovering a client with no reachable owner uses the same steps after identity verification. Never edit `auth.users` passwords directly; use Supabase's recovery flow.

**Rollback** is manual and destructive, for disposable or staging databases only:

1. Export `audit_events` and tenant data.
2. Back up and empty `tenant-media` through the Storage API.
3. Run [the storage rollback](../supabase/rollback/20261018000100_tenant_media_storage.down.sql), then [the foundation rollback](../supabase/rollback/20261018000000_tenant_foundation.down.sql).
4. Remove both versions from `supabase_migrations.schema_migrations`.

The storage rollback fails while the bucket holds objects.

## Server-runtime migration (remaining P1 work)

The app is `output: "export"` and is served from `out/` by scripts/serve.mjs. The installed Next.js 16 static-export guide lists cookies, Proxy, Server Actions and request-dependent Route Handlers as unsupported. Proposed sequence, for Codex to decide:

1. Remove `output: "export"`, use `next start`, and deploy to a server runtime only with owner approval.
2. Add `@supabase/supabase-js` and `@supabase/ssr`, after an advisory review. Only the URL and publishable key reach the browser. The secret key stays in narrowly scoped server/worker modules and is never named `NEXT_PUBLIC_*`.
3. Add a `proxy.ts` that only refreshes session cookies and does optimistic `/app` redirects.
4. Add a `server-only` data access layer: verify sessions with `auth.getClaims()`/`getUser()`, and implement `AuthorizationBackend` (`hasTenantPermission`, `hasSpacePermission`) with a per-request client carrying the user's JWT.
5. Add origin/CSRF checks on cookie-authenticated mutations, host-scoped secure cookies and CSP.
6. Build sign-in (no sign-up), invitation acceptance, password reset, an editor space-assignment UI, and required MFA before operator or admin routes.

## Remaining P1 work and known limitations

- **Session and sign-in work:** server-runtime migration and Supabase SSR sessions; sign-in, MFA and invitation UI; transactional email for invitation tokens; rate limiting.
- **Real-Supabase verification:** the suite on real Supabase, plus the Storage API and end-to-end auth tests above.
- **Environment and data:** a staging project, a backup/restore drill, and authenticated seeding of Room 101/USquare.
- **Demoted editors:** demoting an editor to reviewer leaves their assignments inert, and re-promotion restores them. Decide whether demotion should clear assignments.
- **Reviewers** read every space in their client. The architecture's "own preview" was read as tenant-wide; confirm.
- **Admin access:** admins need a self-assignment for content; this needs confirming as intended.
- **Operator reads are not audited.** Triggers cannot log SELECT; the future media gateway should log through `record_service_audit`.
- **Uploads:** the bucket MIME allowlist trusts the declared type. Real image validation, quotas, resumable uploads and quarantine are P2. Someone with dashboard access could later make the bucket public; the release checklist must re-verify bucket privacy.
- **Performance:** permission helpers run per row. That is fine at pilot scale; profile before large listings.

## Dependencies

Unchanged in revision 2. Development only, at exact versions:

| Package | Purpose | Checks |
| --- | --- | --- |
| @electric-sql/pglite 0.5.8 | Real PostgreSQL (18.3) in WebAssembly to execute the actual migrations without Docker | Apache-2.0, no dependencies, no GitHub advisories; ran on Node 22.14 |
| pg 8.23.1 | Runs the same suite against a disposable real Supabase database | MIT, node >= 16. The only advisory, GHSA-wc9v-mj63-m9g5, affects < 7.1.2. The transitive pg-* packages have no advisories. |
| @types/pg 8.23.1 | Types for the harness | MIT |

None of these packages is imported by application code or shipped in `out/`. `npm audit --omit=dev` reports 0 vulnerabilities. The full `npm audit` reports five high-severity dev-tool advisories (eslint-config-next → braces). I confirmed they match the base branch by running `npm audit --package-lock-only` on `origin/codex/usquare-nadir-repair`'s package.json and package-lock.json in a scratch directory: the same five packages and counts. This is a point-in-time audit, not a security certification.

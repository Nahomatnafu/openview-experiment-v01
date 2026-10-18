# P1 tenant and authorization foundation

October 18, 2026. Branch codex/claude-tenant-foundation, contributed by Claude Code for Codex review. **Provisional shared contract. Not production-ready. Tenant isolation is not verified on Supabase.** The checks that would verify it could not run in this environment (no Docker, Supabase CLI or Supabase project); see [Verification status](#verification-status).

This slice is the database and authorization layer only. It does not add sign-in, sessions, UI, uploads or deployment. The existing static viewer, hotspots, local AI Studio and phone demo are unchanged.

## What is implemented

| Piece | Location |
| --- | --- |
| Tenant schema, roles, RLS, audited workflows | [supabase/migrations/20261018000000_tenant_foundation.sql](../supabase/migrations/20261018000000_tenant_foundation.sql) |
| Private tenant-media bucket and storage policies | [supabase/migrations/20261018000100_tenant_media_storage.sql](../supabase/migrations/20261018000100_tenant_media_storage.sql) |
| Manual rollback scripts | [supabase/rollback/](../supabase/rollback/) |
| Permission matrix mirror (UI hints only) | [src/lib/auth/permissions.ts](../src/lib/auth/permissions.ts) |
| Framework-agnostic server authorization helpers | [src/lib/auth/authorize.ts](../src/lib/auth/authorize.ts) |
| Database policy tests and harness | [supabase/tests/](../supabase/tests/) |

### Data model

- **tenants**: one paying client account. Created only by an MFA-verified OpenView admin through `admin_create_tenant`. There is no self-service tenant creation or public sign-up path.
- **tenant_memberships** `(tenant_id, user_id)`: role `owner`, `editor` or `reviewer`. Rows are created only by accepting an invitation, or by the service role. Owners can change a non-owner's role between editor and reviewer, and remove non-owners. Any non-owner may leave. Ownership changes are service-role only for now.
- **tenant_invitations**: email-bound, single-use, at most 14 days. The token is 244 random bits from two v4 UUIDs. Only its SHA-256 is stored; `token_hash` cannot be selected by API roles, and the raw token is returned once to the inviter. Acceptance requires a signed-in user whose `auth.users` email is confirmed and matches. Every failure returns one generic message.
- **platform_staff**: OpenView `admin` / `operator`. Not writable by any API role; bootstrap the first admin with the service role or SQL.
- **operator_assignments**: an operator's access to one tenant. It needs a reason and expires (default 8 hours, maximum 30 days). It is revocable and visible to that tenant's owners. Only an MFA-verified admin can grant it.
- **audit_events**: append-only and written only by triggers and security-definer code. Every insert, update or delete on the tables above records actor, actor kind (`member` / `operator` / `admin` / `user` / `service`), tenant and old/new values, never `token_hash`. Owners read their tenant's events; admins read all.
- **spaces**: the minimal tenant-owned content table. `tenant_id`, `created_by` and `revision` are server-controlled, and a trigger forbids moving a space between tenants. `unique (tenant_id, id)` exists so P2 tables can use composite foreign keys `(tenant_id, space_id) → spaces (tenant_id, id)`.
- **storage bucket `tenant-media`**: private, 50 MB, JPEG/PNG/WebP only. Keys are `<tenant_id>/<space_id>/<file>`; the space must belong to that tenant, and `.`/`..`/empty or non-lowercase-UUID segments are rejected. Reads need `media.read` and uploads `media.write`. There are no update or delete policies: stored objects are immutable to clients, and deletion is reserved for service-role retention jobs.

### Permission matrix

`public.has_tenant_permission(tenant, permission)` is the single check used by every policy. Client code can call it as an RPC under the user's own JWT. Unknown permission names raise an error; unknown or foreign tenants return false.

| Permission | owner | editor | reviewer | operator* |
| --- | :-: | :-: | :-: | :-: |
| tenant.read, member.read, space.read, media.read | ✓ | ✓ | ✓ | ✓ |
| member.manage (invite/remove editors and reviewers) | ✓ | | | |
| space.create | ✓ | | | ✓ |
| space.update, media.write, hotspot.write | ✓ | ✓ | | ✓ |
| space.delete | ✓ | | | |
| review.approve | ✓ | | ✓ | |
| ai.generate, release.publish | | | | ✓ |
| audit.read | ✓ | | | |

\*Operator rights apply only with an active, unexpired, unrevoked assignment for that tenant **and** an `aal2` (MFA) session. Admins have no content access without assigning themselves, which is audited. Tenant roles are deliberately not copied into JWT custom claims, so removing a member or revoking an assignment takes effect on the next query. Exception: storage signed URLs that were already issued stay valid until they expire.

`hotspot.write`, `review.approve`, `ai.generate` and `release.publish` have no tables yet. They exist so that later P2/P3 policies and server code use the same contract.

## Verification status

| Check | Status |
| --- | --- |
| Migration SQL executes on PostgreSQL 18.3 (PGlite) | Passed |
| 29 policy tests on PGlite under `SET ROLE anon` / `authenticated` (non-superuser, no BYPASSRLS) | Passed; uses **simulated** Supabase auth and storage |
| Mutation check: weakening a policy, the MFA requirement, the AI grant, the storage space check or the anon revoke each makes tests fail | Passed (9, 1, 2, 1 and 1 failures respectively), then restored |
| Rollback scripts remove everything and migrations re-apply | Passed in PGlite, inside a rolled-back transaction |
| Same suite against a disposable real Supabase database | **Not run: blocked.** No Docker or Supabase CLI here |
| PostgREST JWT verification, GoTrue sign-in/MFA, Storage API upload/download/signed URLs | **Not tested** |
| Next.js session handling | **Not implemented** (static export; see below) |

What PGlite simulates ([simulated-supabase.sql](../supabase/tests/simulated-supabase.sql)):

- the `anon`, `authenticated` and `service_role` roles
- Supabase's default public-schema grants
- a three-column `auth.users`
- `auth.uid()` / `auth.jwt()` reading `request.jwt.claims`
- minimal `storage.buckets` / `storage.objects` tables

Tests set JWT claims directly, including `aal`; nothing verifies a token signature. Passing PGlite tests is development evidence about the SQL. It is not proof that the full Supabase stack isolates tenants, and it does not complete the P1 milestone.

## Run the tests

~~~sh
npm run test:db        # PGlite, simulated Supabase platform
~~~

Against a disposable real Supabase stack (required before tenant isolation can be called verified). These steps are documented but not yet executed:

1. Install Docker Desktop and a pinned Supabase CLI version. Record that version in this document.
2. If `supabase/config.toml` is absent, run `supabase init`. It keeps the existing `supabase/migrations`. Set invite-only auth, and verify the key names against the generated file:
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
   The harness refuses non-local hosts unless `OPENVIEW_TEST_DATABASE_ALLOW_REMOTE=1` is set deliberately. Every test runs in a transaction that is rolled back.
5. Expected adjustments to watch for on real Supabase, all unverified:
   - seeding `auth.users` with only id, email and confirmation time
   - inserting fixture rows into `storage.objects` as `postgres`
   - the rollback test re-creating the bucket
6. Add end-to-end tests through the Supabase client with two real signed-in users per tenant: sign-in, MFA `aal2`, invitation acceptance, Storage upload/download and signed URL expiry after removal. Mocks and PGlite cannot cover these.

## Apply and roll back

The Supabase CLI applies `supabase/migrations` in filename order (`supabase db reset` locally, `supabase db push` for a linked project). Do not push to any hosted project until Codex approves and the owner provides the project. After applying, bootstrap the first admin with the service role:

~~~sql
insert into public.platform_staff (user_id, role) values ('<auth user id>', 'admin');
~~~

The rollback is manual and destructive. It is intended for disposable or staging databases.

1. Export `audit_events` and tenant data.
2. Back up the `tenant-media` bucket, then empty it through the Storage API.
3. Run [the storage rollback](../supabase/rollback/20261018000100_tenant_media_storage.down.sql), then [the foundation rollback](../supabase/rollback/20261018000000_tenant_foundation.down.sql).
4. Remove both versions from `supabase_migrations.schema_migrations`.

The storage rollback intentionally fails while the bucket still contains objects.

## Server-runtime migration (remaining P1 work)

The app is `output: "export"` and is served from `out/` by scripts/serve.mjs. Per the installed Next.js 16 static-export guide, cookies, Proxy, Server Actions and request-dependent Route Handlers are unsupported there. That means a real cookie-based session boundary cannot exist in the current build. Proposed sequence, for Codex to decide:

1. Remove `output: "export"`, switch `npm start` to `next start` and deploy to a server runtime (Vercel was proposed; owner approval required). The upload-first viewer at `/` stays a prerendered client page.
2. Add `@supabase/supabase-js` and `@supabase/ssr` at that point, after their own advisory review. Only the URL and publishable key reach the browser. The secret/service key lives only in narrowly scoped server/worker modules, never under a `NEXT_PUBLIC_` name.
3. Add a `proxy.ts` that only refreshes Supabase session cookies and does optimistic redirects for `/app` routes.
4. Add a `server-only` data access layer: verify the session with `auth.getClaims()`/`getUser()`, and implement `AuthorizationBackend` from src/lib/auth/authorize.ts with a per-request client carrying the user's JWT.
5. Add origin/CSRF checks on cookie-authenticated mutations, host-scoped secure cookies and CSP.
6. Build the sign-in page (no sign-up), invitation acceptance, password reset, and required MFA enrollment/challenge before operator or admin routes.

## Remaining P1 work and known limitations

- Server-runtime migration and Supabase SSR sessions, sign-in, MFA and invitation UI, transactional email delivering invitation tokens, and rate limiting on auth/invite endpoints.
- Running this suite on real Supabase, plus end-to-end auth and Storage tests (above). Staging project, backup/restore drill and seeding Room 101/USquare through an authenticated import job remain open.
- Editors are tenant-wide. The architecture's "client editor: own assigned spaces" needs a space-assignment table; this is flagged for review.
- Admins need a self-assignment for content access, which is stricter than the architecture's admin row. Confirm this is intended.
- Operator **reads** are not audited, because Postgres triggers cannot log SELECT. Read auditing needs the server gateway.
- Ownership transfer, removing the last owner, and user deletion handling go through the service role only.
- The bucket MIME allowlist trusts the declared content type. Real image validation, quotas, resumable uploads and quarantine are P2.
- `has_tenant_permission` runs per row. That is fine at pilot scale; profile before large listings.

## Dependencies added (devDependencies only, exact versions)

| Package | Purpose | Checks |
| --- | --- | --- |
| @electric-sql/pglite 0.5.8 | Real PostgreSQL (18.3) in WebAssembly to execute the actual migrations without Docker | Apache-2.0, no dependencies, no GitHub advisories; ran on Node 22.14 |
| pg 8.23.1 | Runs the same suite against a disposable real Supabase database | MIT, node >= 16; only advisory GHSA-wc9v-mj63-m9g5 affects < 7.1.2; transitive pg-* packages have no advisories |
| @types/pg 8.23.1 | Types for the harness | MIT |

None of these packages is imported by application code or shipped in `out/`. `npm audit --omit=dev` reports 0 vulnerabilities. The full `npm audit` reports the same five high-severity dev-tool advisories (eslint-config-next → braces) as the base branch.

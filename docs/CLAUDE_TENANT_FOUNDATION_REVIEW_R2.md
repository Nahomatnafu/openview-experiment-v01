# Claude tenant foundation — revision 2 review

> Historical result. [Revision 3 review](CLAUDE_TENANT_FOUNDATION_REVIEW_R3.md) independently reran staging on October 19: R4/R5 SQL fixes passed, 47 passed / 4 skipped / 0 failed. The two actual Storage API checks subsequently passed with the owner-configured key; signed-in client/session gates remain open.

October 18, 2026. Draft [PR #1](https://github.com/Nahomatnafu/openview-experiment-v01/pull/1), independently reviewed at **00c893ae593a4316140a39d04c5e79c924b51229**. Prior review: [R1–R3 report](CLAUDE_TENANT_FOUNDATION_REVIEW.md). Readiness: [Vercel and staging status](VERCEL_STAGING_STATUS.md).

## Owner summary

Claude fixed the three earlier issues and implemented assigned-space editors. Independent development checks pass. A first run against the new real Supabase project produced **39 passed / 4 failed**: provider compatibility and rollback gaps are actionable below. **This is a database foundation, not completed login or cloud tour saving.** Keep the PR in draft; this report does not merge it or certify production security.

## Findings reconciled

| Earlier item | Current source and independently checked evidence | Status |
| --- | --- | --- |
| R1: pre-existing public/permissive media bucket silently accepted | Storage migration lines 18–49 now rejects mismatched or nonempty existing buckets and accepts only an exact empty configuration. Provisioning regression cases pass in the actual PGlite migration suite. | Fixed in development and relevant SQL tests passed on real Supabase; actual Storage API still pending |
| R2: service key could rewrite audit events | Foundation lines 415–428 add append-only triggers; lines 536–562 remove broad grants and give service_role SELECT on audit events; lines 771–826 provide a controlled service append RPC. Service update/delete/truncate/direct insert/sequence tests pass. | Relevant denial tests passed on real Supabase; database owner/superuser remains a trust boundary |
| R3: inherited sequence privileges | Foundation line 541 revokes the identity sequence from PUBLIC/anon/authenticated/service_role. Privilege and nextval/setval denial tests pass. | Privilege tests passed against actual Supabase defaults |
| Editor contract: account-wide versus assigned spaces | Composite FKs at lines 121–130, permission predicates at 278–318, RLS at 510–529 and the TypeScript mirror enforce assignments. Tests cover another same-account space, cross-client IDs, revocation, non-editor assignments and role changes. | Assignment tests passed on real Supabase |

The helper at src/lib/auth/authorize.ts remains an interface and guards. No concrete Supabase backend implements verifySession/hasTenantPermission/hasSpacePermission, and the running viewer does not import it. Application src/app/page.tsx still calls IndexedDB storage. next.config.ts still specifies output: export. These are declared remaining implementation tasks, not proof of a broken login feature that was delivered.

## Independent checks on this head

- npm run typecheck: passed.
- npm run lint: passed.
- npm test: **14 passed**.
- npm run test:studio: **19 passed**.
- npm run test:db: **43 passed**, using PGlite with simulated Supabase claims, roles and storage tables.
- npm run build: passed; generated static / and not-found routes.
- npm audit --omit=dev: **0 reported vulnerabilities**. Point-in-time package result, not a security guarantee.
- git diff --check: passed; review source checkout remains clean.

No paid AI requests, real property uploads, production data changes or automatic retries were used for the code review. git-ai history was unavailable; implementation intent was inferred from the code/comments and PR, not a recovered author transcript.

## Actual Supabase gate

The owner created a fresh Free project named **openview-staging**, project reference **dytqhyolnsvpfeqscfuz**, in us-west-2. Automatic new-table exposure was disabled and automatic RLS enabled during setup. The dashboard showed Healthy. It is an isolated test project, even though Supabase labels its default branch main/PRODUCTION.

The owner supplied the password through a Git-ignored local file. Both reviewed migration files were applied successfully in one transaction after an empty-project guard (no public tables, buckets or Auth users). Connection used verified TLS with the CA downloaded from the Supabase dashboard. The first unmodified real-platform suite completed in about 187 seconds: **39 passed, 4 failed**. No secret is included in this report, the repo, build or Vercel deployment. Migration hashes and application time are retained in ignored private-fixtures/review/staging-migrations.json. This was direct SQL application; Supabase CLI migration history has not been stamped. Repair/baseline that history before any later CLI deployment, never reapply blindly. Passwords, MFA codes and service credentials must not be pasted into chat. Direct database tests still do not verify GoTrue sign-in, JWT enforcement through PostgREST, Storage API uploads/downloads or signed-link expiry.

Before integration: apply the reviewed migrations only to the fresh test project, reproduce the SQL suite against real Supabase, resolve differences without weakening policies, then run signed-in API/storage tests for two clients. Use client JWTs for authorization, never the service key to make a denied client test pass. Keep migration provenance and rollback procedures. Real sign-in/MFA and application session integration are separate acceptance gates.

## New actionable real-platform findings

### R4 — P2: scope the anonymous function scan to OpenView functions

Location: [supabase/tests/tenant-isolation.test.ts, lines 745–754](https://github.com/Nahomatnafu/openview-experiment-v01/blob/00c893ae593a4316140a39d04c5e79c924b51229/supabase/tests/tenant-isolation.test.ts#L745).

The test scans all non-extension functions in public/app_private, but the new project has Supabase's **public.rls_auto_enable** helper because automatic RLS was enabled at project creation. The test returns that helper and fails despite no OpenView function being identified as anonymously executable. This is a false positive in the claimed OpenView-function assertion, not evidence of a cross-client leak. Independent metadata inspection confirmed its return type is event_trigger and prosecdef=true. The provider helper must be considered separately; do not revoke or alter provider functions merely to make a test green.

Requested change: derive the OpenView public function set from the actual migration definitions (or an explicit contract checked for completeness), scan those and the owned app_private schema, and keep assertions strict for every OpenView function. Add a regression fixture representing an unrelated provider helper so the scope is proven. Do not simply skip the anonymous-execute test or ignore arbitrary future application functions.

### R5 — P2: make rollback and deletion assertions compatible with real Storage

Locations: [storage rollback line 11](https://github.com/Nahomatnafu/openview-experiment-v01/blob/00c893ae593a4316140a39d04c5e79c924b51229/supabase/rollback/20261018000100_tenant_media_storage.down.sql#L11), [delete assertion line 793](https://github.com/Nahomatnafu/openview-experiment-v01/blob/00c893ae593a4316140a39d04c5e79c924b51229/supabase/tests/tenant-isolation.test.ts#L793), and rollback tests at lines 801/882.

Actual Supabase raises **“Direct deletion from storage tables is not allowed. Use the Storage API instead.”** The client deletion test expects a zero-row result, the nonempty-bucket rollback test expects a foreign-key error, and the clean rollback issues direct metadata DELETE statements. These produce the other three failures. The platform denial is stronger than the simulator modeled; it is not a successful unauthorized deletion.

Requested change: use the Storage API for object/bucket cleanup in a disposable API test and make the manual rollback an explicit safe sequence that never relies on forbidden direct DELETE. Prove refusal with content present and success after API cleanup. Accept only the specific expected platform denial in the immutability test and still assert all original object rows are unchanged; do not catch every error or disable Supabase's storage guard. Keep separate SQL-policy and real-API evidence where one cannot prove the other.

## Real run scope and follow-up

The 39 passing tests include tenant boundaries, assigned-space editors, operator MFA/expiry, client AI/publish denial, invitations, audit protections and sequence privileges under actual Supabase database roles. JWT claims are still supplied by the test; this is not a real GoTrue sign-in or MFA-device test. Anonymous HTTP requests to actual /rest/v1/spaces and /rest/v1/tenant_memberships additionally returned 401 / PostgreSQL code 42501 with the public key. Signed-in API/storage behavior and link expiry remain untested.

Post-run independent counts confirmed **zero Auth users, tenants, spaces, audit events and storage objects** remained; the installed tenant-media bucket was still private. Synthetic test fixtures run in rolled-back transactions. Keep migrations installed only on this new staging project. The production app and existing marketing project were not touched.

## Next implementation slice

1. Fix R4/R5 with focused coverage, rerun the real suite and Storage API checks, and record any remaining gaps. Coordinate shared contracts with Codex; keep Claude's isolated branch and leave the draft PR open while verification is incomplete.
2. Move Next.js to a server runtime, install the agreed Supabase SSR/client packages as a reviewed dependency change, implement verified sessions and the AuthorizationBackend adapter, invite-only client entry, operator MFA and logout/expiry handling.
3. Build space list and resumable direct-to-private-storage upload, image validation/derivatives, persisted scenes/hotspots, and cross-device reload. Do not route 25 MB panoramas through a Vercel Function body.
4. Move AI generation from the loopback/disk prototype to authenticated, budgeted durable jobs and private media, then implement exact-version review and deliberate operator publication.
5. Verify phone/cellular use, client isolation, approved sharing and Stripe sandbox separately before domain integration or paid public launch.

[Owner-ready Claude follow-up prompt](CLAUDE_REAL_SUPABASE_FOLLOWUP.md) records the fixes and next bounded session slice. It has not been sent automatically.

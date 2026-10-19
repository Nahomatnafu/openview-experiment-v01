# Codex review of Claude's tenant foundation

> Superseded for current status by the [revision 2 review at 00c893a](CLAUDE_TENANT_FOUNDATION_REVIEW_R2.md). The findings below describe the original 8a2c8c0 head and are retained as review history.

October 18, 2026. Draft [PR #1](https://github.com/Nahomatnafu/openview-experiment-v01/pull/1), reviewed head **8a2c8c077d93575cba9f9e9be4437725736c3bb8**, base codex/usquare-nadir-repair. Review checkout: codex/review-tenant-foundation. This report is saved on the separate commercial research/documentation branch; it does not change Claude's implementation or submit a GitHub approval.

## Owner summary

The implementation has useful foundations and its supplied development checks pass independently. Keep the PR in draft. Before integration, harden storage provisioning and audit privileges, resolve editor assignment scope, and run real Supabase verification. Sign-in, MFA/session UI and the production server boundary remain unimplemented. No production deployment or merge is approved by this report.

## Reproduced findings

### R1 — P2: reject or secure an existing tenant-media bucket

Location: [storage migration, line 16](https://github.com/Nahomatnafu/openview-experiment-v01/blob/8a2c8c077d93575cba9f9e9be4437725736c3bb8/supabase/migrations/20261018000100_tenant_media_storage.sql#L16).

The bucket insert uses ON CONFLICT (id) DO NOTHING. If tenant-media already exists as public, or with different size/MIME limits, migration success leaves that configuration unchanged. A synthetic pre-existing bucket with public=true and null restrictions remained exactly that after both actual migrations ran. The normal clean-database test does not cover this case.

Impact is conditional on a pre-existing conflicting bucket; no real property exposure was observed. Supabase documents that public-bucket retrieval bypasses access control, so the new object RLS is insufficient to restore privacy in that state. [Supabase bucket access models](https://supabase.com/docs/guides/storage/buckets/fundamentals).

Requested change: either assert all required bucket invariants and abort on mismatch, or explicitly reconcile public=false, allowed MIME types and maximum size after checking ownership/expected use. Do not silently commandeer an unrelated bucket. Add a migration test with an existing public/permissive bucket, alongside the clean-install test. Verify the actual Storage API when real Supabase is available.

### R2 — P2: keep service workers from rewriting the audit history

Location: [foundation migration, line 416](https://github.com/Nahomatnafu/openview-experiment-v01/blob/8a2c8c077d93575cba9f9e9be4437725736c3bb8/supabase/migrations/20261018000000_tenant_foundation.sql#L416).

GRANT ALL includes public.audit_events for service_role. Independent synthetic queries using SET LOCAL ROLE service_role successfully updated an existing event and deleted it. Client roles are denied as the supplied tests demonstrate, but the ordinary service credential is not covered by the claimed append-only invariant. Server/retention workers are expected to use this credential, so a worker bug could alter its own evidence.

Requested change: grant the service role only the audit privileges actually required, with no UPDATE/DELETE/TRUNCATE; prefer the existing controlled append path for writes. Keep a separately documented administrative archival/retention operation if needed. Test the service-role denial as well as client denial. A database owner/superuser still controls the database: describe the guarantee within that trust boundary rather than claiming nobody can ever edit it.

### R3 — P2 hardening: revoke inherited audit-sequence privileges

Locations: [audit identity column, line 90](https://github.com/Nahomatnafu/openview-experiment-v01/blob/8a2c8c077d93575cba9f9e9be4437725736c3bb8/supabase/migrations/20261018000000_tenant_foundation.sql#L90) and [privilege revocations, line 401](https://github.com/Nahomatnafu/openview-experiment-v01/blob/8a2c8c077d93575cba9f9e9be4437725736c3bb8/supabase/migrations/20261018000000_tenant_foundation.sql#L401).

The shim models broad Supabase default sequence grants, but the migration revokes table/function privileges only. Independent has_sequence_privilege checks returned UPDATE=true for both anon and authenticated on audit_events_id_seq. PostgreSQL sequence UPDATE permits setval and nextval; the table's RLS does not protect its sequence. [PostgreSQL privileges](https://www.postgresql.org/docs/current/ddl-priv.html).

This is a role-level least-privilege gap, not a demonstrated remotely callable PostgREST exploit: this PR exposes no general SQL RPC or direct login for those roles. Revoke unnecessary sequence privileges from PUBLIC/anon/authenticated, explicitly grant only the controlled writer where required, and test the sequence permissions. Verify the deployed Supabase defaults rather than relying solely on the shim.

## Shared-contract decision before integration

**Editor access is tenant-wide, not assigned-space scoped.** Locations: foundation migration lines 134–140 and 386–392; TypeScript permission mirror; docs/PRODUCTION_ARCHITECTURE.md client-editor row. Independent probes with two same-tenant spaces show the editor can read both, and the policy contains no assignment predicate/table. This is the known deviation Claude disclosed, not a newly discovered cross-client leak.

Recommended resolution: implement explicit space assignments and enforce them for space/media/hotspot reads and writes where required, while keeping owners' intended account-wide access. Test two spaces under one client with an editor assigned to only one, plus cross-client denial. Alternatively, approve and document an intentional tenant-wide-editor product model before other features depend on it; the current architecture has not been changed to that model. An owner-facing UI label alone cannot enforce assigned access.

Other reviewed choices: explicit expiring staff access plus MFA is a reasonable baseline; self-granting admin content access must remain audited and visible. Service-only ownership transfer is acceptable as a documented pilot procedure, with recovery instructions. Operator read auditing needs a real gateway/logging design before launch; database mutation triggers do not log SELECT. These are explicit follow-up contracts, not proof of a finished account product.

## Independent checks and limits

Installed the exact lockfile in a separate clean review checkout using Node 22.14.0. npm ci completed; it reported five high-severity development advisories. npm audit --omit=dev independently returned zero reported vulnerabilities. This is a point-in-time package audit, not a security certification. Claude's assertion that the development advisories match the base branch has not been separately reproduced in this review.

- npm run typecheck: passed.
- npm run lint: passed.
- npm test: 12 passed.
- npm run test:studio: 19 passed.
- npm run test:db: 29 passed on PGlite with simulated Supabase auth/storage.
- npm run build: passed; generated static / and /_not-found routes. No independent browser smoke test was repeated in this review.
- Additional local-only synthetic probes reproduced R1/R2/R3 and the editor scope difference. No actual client accounts or property images were used.

No Docker, Supabase CLI or psql was found on this machine's PATH. No disposable project or database credentials were supplied. Therefore there was no real Supabase migration/role run, JWT verification, sign-in/MFA flow, actual Storage upload/download, signed URL expiry or deployed session integration test. The tests set claims directly. Those gaps still block integration/launch according to the PR handoff; passing 29 development tests does not remove them.

The independent probes are retained locally under the review checkout's ignored private-fixtures/review/security-probes.mjs. They execute the actual shim/migrations, pre-seed the conflicting bucket, create two synthetic spaces, switch to restricted roles/service_role, and inspect privileges. No source changes, policy weakening or rollback were applied to a real database. No paid generations were run.

## Follow-up to give Claude

Continue on your existing PR branch. Address R1/R2/R3 with focused regression tests, resolve the assigned-space contract explicitly, and retain the real Supabase gate. Update the PR/setup document with exact fixes, test output and remaining limitations. Do not switch to Clerk, deploy, apply hosted migrations or merge. Codex will re-review the resulting head. If real Supabase remains unavailable, deliver the fixes with that gap clearly open; it is not a reason to claim the platform is production-ready.

# Claude tenant foundation — revision 3 review

October 19, 2026. Reviewed draft [PR #1](https://github.com/Nahomatnafu/openview-experiment-v01/pull/1) at **6e76440ce68ccf0bc8643a436eb00de8f27fae73**. [Previous review](CLAUDE_TENANT_FOUNDATION_REVIEW_R2.md) · [Staging status](VERCEL_STAGING_STATUS.md).

## Plain-English result

**R4 and R5 now pass the real Supabase SQL checks.** No new blocking finding in these compatibility fixes. Independent real staging result: **47 passed, 4 skipped, 0 failed** (51 declared cases). The four skips are two simulator-only cases and two unconfigured real Storage API cases; no skipped case is counted as passed. The PR remains draft and unmerged. This clears the prior SQL compatibility failures, not the entire login/storage/security launch gate.

Codex confirmed the three proposed test-only environment names. The remaining owner input is an existing staging server secret (or legacy service_role key) in the ignored local file specified below. It is used only for disposable-bucket administration tests, never to impersonate a client. No additional key needs to be pasted into chat.

## Source review

| Item | Independently reviewed implementation | Assessment |
| --- | --- | --- |
| R4: unrelated provider helper broke the anonymous-function scan | [Migration-derived function manifest and classification](https://github.com/Nahomatnafu/openview-experiment-v01/blob/6e76440ce68ccf0bc8643a436eb00de8f27fae73/supabase/tests/tenant-isolation.test.ts#L747) assert application function presence and anon denial; only exact public.rls_auto_enable() returning event_trigger is excluded. Impostor overload and unlisted public/private functions are regression fixtures. | Passed locally and on real staging. Provider helper not altered. |
| R5: direct Storage deletes in tests/rollback | [Storage rollback](https://github.com/Nahomatnafu/openview-experiment-v01/blob/6e76440ce68ccf0bc8643a436eb00de8f27fae73/supabase/rollback/20261018000100_tenant_media_storage.down.sql) refuses while objects or the bucket remain; foundation rollback refuses while Storage is installed. Immutability tests accept only the provider deletion denial and compare all rows. | Real SQL refusal and immutability cases passed. Full successful removal/reapply remains simulator-only. |
| Storage cleanup bytes and metadata | [Storage API helper](https://github.com/Nahomatnafu/openview-experiment-v01/blob/6e76440ce68ccf0bc8643a436eb00de8f27fae73/scripts/supabase/storage-cleanup.mjs) enumerates folders/pages and deletes through the provider API in batches. [Two real API tests](https://github.com/Nahomatnafu/openview-experiment-v01/blob/6e76440ce68ccf0bc8643a436eb00de8f27fae73/supabase/tests/storage-api.test.ts) use a random disposable bucket and synthetic PNGs. | Local fake-server probe passed for 1,203 nested/paginated objects and 500/500/203 deletion batches. Actual provider API tests remain skipped until key supplied. |
| Remote database TLS | [Test connection](https://github.com/Nahomatnafu/openview-experiment-v01/blob/6e76440ce68ccf0bc8643a436eb00de8f27fae73/supabase/tests/database.ts#L77) requires remote opt-in and provider CA, explicitly verifies certificate/hostname and does not let URL TLS flags disable verification. | Verified against staging; independent missing-CA probe refused before connection. |

Both installed migration SHA-256 hashes still match the local provenance from revision 2. No SQL migration was reapplied or changed. The previously reviewed assigned-space editor, MFA/expiry, audit and privilege protections remain exercised by the suite.

## Exact independent checks

| Check | Result |
| --- | --- |
| npm run typecheck | Pass |
| npm run lint | Pass |
| npm test | 14 passed |
| npm run test:studio | 19 passed |
| npm run test:db, PGlite simulated provider | 49 passed / 2 skipped (unconfigured real API) |
| Same unchanged suite, actual openview-staging SQL roles | **47 passed / 4 skipped / 0 failed**, 200.94 seconds |
| npm run build | Pass, static export |
| npm audit --omit=dev | 0 reported vulnerabilities at run time |
| Independent local fake Storage server | 2 passed: pagination/folders/deletion batches; remote HTTPS/opt-in refusal |
| Independent missing-provider-CA probe | Refused remote connection before network access |
| Five independent local regression mutations | All caught by their targeted assertions |
| Reviewed source tree / git diff --check | Clean / passed |

The five mutations ran only in an ignored copy of source, without any remote credentials: grant anonymous RPC execution; add an unsafe UPDATE policy; remove the storage rollback guard; remove the foundation rollback guard; over-broaden the provider-function allowlist. Each failed the intended assertion, not dependency setup. No modified mutation ran on staging.

### Why four cases skipped on actual Supabase

1. Simulated Storage-API deletion with RLS is simulator-only. Real client deletion must be exercised through Storage with issued client JWTs.
2. Full rollback/reapply success is simulator-only: executing it on shared staging would require permanently deleting tenant-media first. Codex did not remove the shared bucket.
3. Real Storage API private-bucket configuration check: no server key configured.
4. Real disposable-bucket upload/MIME/refusal/cleanup check: no server key configured.

## Staging safety and evidence

Project openview-staging, dytqhyolnsvpfeqscfuz. Connection used the existing owner-provided password and dashboard CA, over verified TLS to the provider pooler. Before and after the run: **0 Auth users, 0 tenants, 0 spaces, 0 audit events, 0 storage objects**; tenant-media remained installed and private. Every SQL fixture/DDL test runs in a rolled-back transaction. These are actual database roles and policies, with JWT claims still supplied by the harness. They are not evidence of GoTrue sign-in, genuine MFA or PostgREST token verification.

Credential-free results and provenance are retained under ignored private-fixtures/review in the isolated review checkout. No secret, synthetic mutation, private property image or build artifact is committed. No Vercel/marketing/DNS/Stripe changes or paid image requests occurred.

## Test environment contract — confirmed by Codex

- OPENVIEW_TEST_DATABASE_CA_FILE: accepted, required for remote database tests; points to the existing provider CA file. sslrootcert URL fallback remains supported, but the independent run sets the explicit variable.
- OPENVIEW_TEST_SUPABASE_URL: accepted optional test-only URL, constrained by the local runner to this staging project.
- OPENVIEW_TEST_SUPABASE_SECRET_KEY: accepted optional server-only test secret, never NEXT_PUBLIC, never printed, committed, deployed or passed as a shell argument.

Owner setup file (already created and confirmed Git-ignored):

C:/Users/15073/Documents/ChatGPT/Mind Palace 360/.worktrees/openview-tenant-review/private-fixtures/review/staging-api.env

It contains the staging URL and an empty OPENVIEW_TEST_SUPABASE_SECRET_KEY entry. Fill it from Supabase → openview-staging → Settings → API Keys, using an existing server secret or legacy service_role key. Save locally and tell Codex it is saved. Never paste the value into chat. Codex prepared an ignored run-storage-r3.mjs that runs only the two disposable-bucket API tests after that file is configured; the full SQL suite need not be repeated just to run those cases. The database password and CA are already configured; do not copy them again or search another checkout for credentials.

## Remaining work and integration decision

1. Run the two actual Storage API tests after the owner configures the local key. Delete only their randomly named disposable bucket, not tenant-media. Check no disposable objects/bucket remain.
2. Exercise signed-in Auth/PostgREST/Storage with synthetic clients, assigned/unassigned spaces, revoked memberships, denied client AI/publish and signed URL expiry. Server-key administration tests cannot stand in for client JWT tests. Genuine MFA and app sessions need their own tests.
3. Reconcile Supabase CLI migration history with the two exact installed migration hashes before any db push. Do not reset or reapply the database. No migration history change was performed in this review.
4. Prepare a separately reviewable Next.js server-runtime/Supabase SSR session slice: verified user/session checks, concrete AuthorizationBackend using the caller JWT, invite-only entry, logout/expiry and operator MFA. Preserve current imported filenames and Kuula editing controls when preparing the integration base.
5. Cloud room/scene/hotspot persistence, resumable uploads/byte validation, AI jobs/approval, sharing and billing are still later acceptance gates.

Do not merge PR #1 or call P1/production security complete based on SQL tests alone. No further changes to R4/R5 are requested by this review; the next steps are the remaining API/integration checks above. No follow-up message was sent automatically to Claude.

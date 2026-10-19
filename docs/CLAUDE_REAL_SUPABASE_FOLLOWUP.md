# Claude follow-up: actual Supabase compatibility, then server sessions

> This prompt has been completed for R4/R5. See [Codex revision 3 review](CLAUDE_TENANT_FOUNDATION_REVIEW_R3.md) for the independent 47 passed / 4 skipped real SQL result and remaining API/session work. Do not resend the old fix request as if those SQL failures were still present.

October 18, 2026. Owner handoff text; no message was sent to Claude automatically.

## Prompt to paste into Claude Code

Continue on your existing codex/claude-tenant-foundation branch and draft PR #1. Fetch origin first. Read the latest docs/CLAUDE_TENANT_FOUNDATION_REVIEW_R2.md and docs/VERCEL_STAGING_STATUS.md from origin/codex/commercial-launch-research (git show can read them without merging documentation into your feature branch). Codex reviewed head 00c893ae593a4316140a39d04c5e79c924b51229 and independently reran all your development checks.

The owner and Codex have now created a fresh, isolated Free Supabase project openview-staging (reference dytqhyolnsvpfeqscfuz, us-west-2), applied your two exact migrations in one transaction and run your unchanged suite over certificate-verified TLS. Result: **39 passed, 4 failed out of 43**. Anonymous REST reads of spaces/memberships return 401/42501. All synthetic Auth users, tenants, spaces, audit rows and storage-object fixtures were confirmed rolled back to zero afterward; the private empty bucket and schema remain installed. No real customer photos/data were uploaded.

Fix these two reviewed issues before starting the next shared-contract feature:

1. **R4: function-scan scope.** Your anonymous-execute scan at tenant-isolation.test.ts:745–754 includes Supabase's provider-owned public.rls_auto_enable, created by automatic RLS setup. Its return type is event_trigger. This is not an OpenView RPC. Scope the scan to all application-owned functions with an asserted complete manifest/derivation, retain strict denial for every OpenView function and add a provider-helper regression. Do not revoke unrelated provider functions or merely skip the assertion.
2. **R5: Storage API compatibility and rollback.** Real Supabase refuses direct DELETE from storage tables, including attempts that the test expects to affect zero rows. Three failures are the client-delete assertion at line 793, nonempty rollback at 801 and clean rollback at 882; storage rollback line 11 directly deletes the bucket. Make cleanup use the Storage API and make SQL rollback refuse the wrong/pre-cleanup state safely, without forbidden direct deletion. Tests must still prove content cannot be changed/deleted and rollback refuses nonempty media then succeeds after proper API cleanup. Do not disable the provider deletion guard, swallow arbitrary errors, silently remove tests or label skipped API checks as passed. If a separate API test needs project-scoped credentials, use owner-configured local secrets and state the remaining gap.

Keep the already-fixed bucket invariants, append-only audit controls, sequence revokes, assigned-space editors and MFA/expiry enforcement. Record the scope in TASKS.md before changes. Keep credentials in ignored local/provider configuration, never in output, commands, commits or prompts. Coordinate new environment contracts with Codex. Use the provider's CA certificate for database TLS; never use rejectUnauthorized:false to make tests pass. The staging migrations were applied directly and are NOT recorded in Supabase CLI history yet: baseline/repair history deliberately before any CLI db push, without reapplying or resetting blindly.

Run typecheck, lint, app tests, Studio tests, database tests on simulated and real Supabase as applicable, production build and runtime audit. Report exact pass/fail/skip counts and the head SHA. Push to the same PR, keep it draft and unmerged. Do not touch marketing/DNS, deploy unreviewed auth, run paid generations, charge Stripe, reset the owner project or upload private property files.

After Codex reviews the compatibility fixes, the next separately reviewable feature is the Next.js server runtime and Supabase SSR sessions: concrete AuthorizationBackend, verified user/session checks, invite-only client entry, logout/expiry and operator MFA. Cloud photo/scene/hotspot persistence follows that. The existing static Vercel viewer is only a protected prototype; do not claim it already has client login/cloud saves or AI jobs.

## Context for Codex

Protected viewer: https://openview-platform-preview.vercel.app. Existing website is on a different Vercel project and unchanged. Actual signed-in Auth/PostgREST/Storage, object-byte validation, signed URL expiry, cloud job/publish workflow and physical phone checks remain open. See the review and status docs for exact current evidence.

# Claude login/session assignment

October 19, 2026. Integration owner: Codex. [Shared ownership contract](PARALLEL_BUILD_CONTRACT.md).

## Prompt to paste into Claude Code

You are continuing OpenView as the login/session contributor. Codex is implementing cloud photos/tour persistence in parallel and will review/integrate your work.

1. Verify this checkout's origin is Nahomatnafu/openview-experiment-v01. Preserve any uncommitted work; do not reset or overwrite it. Fetch origin. Create a NEW branch codex/claude-login-sessions from origin/codex/platform-integration-base, not from your old tenant-foundation branch. Keep PR #1 draft/unmerged.

2. Read AGENTS.md, README.md, docs/TASKS.md, docs/PROJECT_STATUS_SUMMARY.md, docs/PARALLEL_BUILD_CONTRACT.md, docs/CLAUDE_TENANT_FOUNDATION_REVIEW_R3.md and the relevant installed node_modules/next/dist/docs guides. The shared base already contains the reviewed tenant foundation plus the latest exact-filename and Kuula size/reposition controls; preserve both.

3. Implement ONLY your owned slice from PARALLEL_BUILD_CONTRACT.md: move Next from static export to a server runtime; add the reviewed Supabase SSR/client dependencies; create invitation-only email/password login, logout, callback/confirmation and invitation acceptance, account home, session refresh/expiry and required operator MFA. Implement the concrete AuthorizationBackend and the committed getVerifiedRequestSession(request?) bridge with its exact VerifiedRequestSession return type. The base bridge returns null intentionally until you replace it. Verify sessions using Supabase's current official guidance; never trust getSession() or a decoded cookie alone. Permission RPCs must use the caller JWT; no service-role bypass for client authorization.

4. Own auth/config/SDK/dependency/lockfile files only. Codex owns cloud schema, private uploads, photos, scenes/hotspots, /spaces and /api/spaces/**. Do not edit those, shared model/viewer files, marketing/DNS/Stripe, AI code or TASKS.md/README concurrently. Write decisions/results to docs/CLAUDE_LOGIN_SESSIONS_RESULT.md. Coordinate interface/dependency/scope changes before implementing them. Link the account home to /spaces for later integration. Keep the original root local viewer and current phone/Kuula behavior intact.

5. Enforce safe same-origin redirects and mutation/CSRF handling, no shared caching of authenticated data, truthful errors, secure cookie behavior and server-side route checks. Proxy refresh is not authorization. Test unauthenticated/expired/malformed/tampered sessions, logout, cross-user leakage, denied operator access without genuine MFA, invitation mismatch/reuse and browser/API behavior. No public self-signup. Do not send real emails/invitations, hunt credentials, reset Supabase, delete shared storage or deploy unreviewed changes. If your checkout lacks secrets, state which real-provider tests are not run; Codex will run them using staging configuration. Never print/commit keys/passwords/tokens.

6. Run typecheck, lint, app tests, Studio tests, database simulator tests, production build and runtime dependency audit. Record actual pass/fail/skip counts and limitations; include genuine real-provider evidence only if actually run. Push ONLY codex/claude-login-sessions and open a new draft PR targeting codex/platform-integration-base. Do not merge or deploy. Return the exact head SHA, PR URL, changed paths, env requirements, test results and any integration blockers.

Target a small end-to-end staging demo first. Codex will review your commit, combine it with cloud-tour work, run actual two-client/device checks and present it to the owner for feedback.

## Official implementation references

- [Supabase SSR client and cookie refresh guidance](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs)
- [Supabase private bucket access](https://supabase.com/docs/guides/storage/buckets/fundamentals)

The installed Next.js guides are the first reference for this repository version. Provider documentation does not establish that local code has passed an end-to-end test.

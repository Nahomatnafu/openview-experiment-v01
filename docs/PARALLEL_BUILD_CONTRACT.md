# Parallel build contract — login and cloud tours

October 19, 2026. Integration owner Codex. User explicitly requested parallel partitioning, a new Claude branch, consistent image quality and Photoshop-style contextual generative fill.

## Shared base and branch rules

Both contributors start from **origin/codex/platform-integration-base**, a development combination of reviewed foundation 6e76440 and viewer/business head 42570f5. This does not merge/approve draft PR #1 or deploy auth. Do not start from the older tenant-foundation branch: it lacks the latest filename/Kuula controls. Do not merge or push to the integration base, commercial branch or another contributor's branch. Report proposed shared-contract changes first.

| Owner | Branch | Exclusive files / scope |
| --- | --- | --- |
| Claude | codex/claude-login-sessions | package.json/package-lock.json, next.config.ts, .env.example, src/proxy.ts (or installed-version convention), src/lib/supabase/**, src/lib/auth/**, src/app/login/**, src/app/auth/**, src/app/accept-invite/**, src/app/account/**, src/app/operator/**, own auth tests and docs/CLAUDE_LOGIN_SESSIONS_RESULT.md |
| Codex | codex/cloud-tours | new supabase/migrations/20261019000000_cloud_tours.sql and rollback/tests, src/lib/cloud/**, src/app/api/spaces/**, src/app/spaces/**, src/components/CloudWorkspace.tsx, image validation/quality pipeline, cloud integration tests and docs/CLOUD_TOURS_IMPLEMENTATION.md |
| Frozen base | shared contract | src/lib/platform/session-contract.ts, src/lib/model.ts and the existing viewer's props/Kuula behavior. Coordinate any required change with Codex. |

Do not have both contributors edit TASKS.md/README or a common lockfile concurrently: each writes its own result document; Codex updates shared status at integration. Existing local root viewer and AI Studio are preserved. No new dependency is required on Codex's initial framework-independent cloud slice; Claude is the sole dependency/lockfile owner after this base is committed.

## Auth bridge (committed in base)

Claude implements **getVerifiedRequestSession(request?: Request): Promise<VerifiedRequestSession | null>** in src/lib/auth/request-session.ts. The base implementation returns null deliberately, never a fake logged-in user.

VerifiedRequestSession in src/lib/platform/session-contract.ts has userId (verified subject UUID), aal (aal1/aal2 from a verified token), accessToken (the same user's token, SERVER ONLY), and expiresAt (verified Unix seconds). Null means unauthenticated; provider failures must fail closed. Never return/log this object/token to the browser. User-facing session info can contain only safe identity/MFA fields.

Verify signature/expiry/user with the installed Supabase guidance; never certify a session merely by decoding a JWT or reading getSession(). Concrete AuthorizationBackend must call permission RPCs using the user's JWT, never a service-role client. Client-supplied tenant IDs/roles/MFA flags are not authority.

Cloud endpoints call this bridge and use their own authorization/RLS/Origin/size checks. Proxy refreshes cookies but is not the only authorization boundary and must not turn API 401 JSON into login HTML. Authenticated content is not shared-cacheable.

## Runtime, routes and environment

Claude moves static export to a Next server runtime, updates start/build instructions in its own result doc and adds Supabase SSR/client dependencies after advisory checks. Read the installed Next guides first. Until that commit is integrated, Codex builds cloud domain/data/HTTP-handler modules and tests without adding request-dependent Next route files that would break the static build. Thin route/UI wiring is an integration dependency, not proof of a missing login failure.

Claude owns login, logout, callback/confirm, invitation acceptance, account home and operator MFA. Codex owns /spaces, /spaces/[spaceId] and /api/spaces/** including upload/asset/graph endpoints. Account home may link to /spaces (not a new alternative tour editor). Keep root local viewer intact.

Use existing environment names NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for browser-safe configuration; SUPABASE_SECRET_KEY is server-only for tightly scoped administration/finalization, never client data authorization. Test variables remain the OPENVIEW_TEST_* contract. Do not copy/search credentials from other checkouts. Codex alone configures/reviews staging secrets/deployments.

## Codex cloud data boundary

Preserve original files byte-for-byte. Cloud data belongs to a tenant and a space; scene/hotspot graphs use existing engine-independent IDs/yaw/pitch/surface/size and exact original filenames. Add immutable media versions, server-verified dimensions/type/bytes, private object paths and optimistic revision saves. Clients cannot set tenant ownership or bypass assigned-space permissions. Upload bytes directly to private Storage, never a 25 MB Vercel request body. Any privileged finalizer must recheck the verified caller's permission and expose no service key. Incomplete/failed uploads or saves must remain visibly incomplete/failed.

Only Codex applies reviewed new migrations or repairs CLI history on the isolated staging project. Neither contributor resets a shared project, deletes tenant-media, makes a bucket public or sends real invitations/emails without named-recipient authorization. Synthetic tests are clearly identified and their cleanup reported.

## Image quality and floating AI direction

File size alone is not quality. The latest built-in bedroom concept is 1774 × 887; phone originals are 4096 × 2048. JPEG quality cannot recreate missing pixels; do not inflate/upscale to disguise it. Preserve full originals and generated native masters; derive consistent viewer sizes/encoding, record native versus displayed resolution, and flag/reject below-target generations for client publication. Use a working 4096 × 2048 editing/delivery target or higher when the selected model supports it; inspect geometry/seams/poles and cross-view consistency. Provider resolution, selected quality and price must be visible before paid generation. No new paid call is authorized by this planning assignment.

AI UI, including the owner's additional Photoshop removal references: provide Select/Brush, Fill, Remove and Add image modes; a brush-size slider; add/subtract selection; undo and deselect. Remove uses the painted selection and a room-context fill rather than pasting a cutout. Selection/red mask remains on the scene; a compact floating contextual bar appears near the selection with a prompt field, Generate, Cancel and Deselect. It stays within the viewport, becomes a safe-area-aware bottom panel on phones, supports keyboard/focus, shows model/cost/progress and preserves the prompt on errors. Show a compact cancellable progress panel (e.g. Preparing selection, Generating, Blending, Reviewing), using real provider/job percentages only; otherwise show an indeterminate state. Cancellation must distinguish a queued cancellation from a dispatched generation that can still incur charges; preserve job/cost reconciliation. Never label a fabricated timer as provider progress. This is a product requirement for the next operator AI slice, not Claude's login scope.

## Integration and tonight's acceptance target

First target: two distinct synthetic clients sign in; each sees only their own space; one imports two photos, edits/saves a Kuula connection, then opens that cloud tour on a second device. Expired/revoked/foreign access fails. Inspect image clarity and full mobile viewing, with PC off for hosted features. Claude supplies the auth branch/commit/draft PR and exact tests; Codex reviews, integrates cloud code, tests actual staging and deploys only the reviewed test build. Existing protected downloads/previews must be preserved or deliberately relocated before any server-runtime deployment.

Tonight is a focused staging-demo target, not a guarantee of production readiness. Live Stripe/domain changes, public launch and full-quality multi-angle AI acceptance have their separate gates.

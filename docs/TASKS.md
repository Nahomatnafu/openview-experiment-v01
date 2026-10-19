# OpenView v01

Integration owner: Codex. Branch: codex/openview-v01.

Scope: independent private repository, existing Pannellum viewer and floor/wall movement hotspots, upload one or multiple panoramas, manually connect a walkthrough, local persistence. No memory/practice/AI features.

- Complete: upload-first page; sequential imports with per-file errors; scene navigation, rename and removal; hotspot placement, destination/style editing, repositioning and deletion; transactional local saving with visible failures.
- Complete: production build, typecheck, lint, seven automated tests, and production-browser verification using all nine supplied photographs. See VERIFICATION.md for exact evidence and physical-device limitations.
- Delivery: private GitHub repository Nahomatnafu/openview-experiment-v01, source branch codex/openview-v01.

Original source project is unchanged. The new model, persistence contract and dependencies are owned here independently of Mind Palace integration. Property photos stay outside the repository.

## Production planning and Room 101 pilot

Updated October 16, 2026. User expanded scope beyond v01. Integration owner: Codex; branch: codex/openview-production-plan.

- Architecture drafted: docs/PRODUCTION_ARCHITECTURE.md covers client/space/variant ownership, shared graphs, private assets, client photo/hotspot editing, operator-only AI, asynchronous jobs, subscriptions, pricing and release gates.
- Confirmed commercial rule: three AI variations at signup, hosted while subscribed; additional variations paid separately.
- Local Studio demo: scripts/room101-demo reuses panorama styling and supports original/design selection, shared adjustable connections, variation duplication and metadata export. No cloud auth, billing or live AI in this prototype.
- Three-model object-matching pilot complete: six OpenRouter calls cost $0.267657 against the authorized $10 cap. See docs/ROOM101_MODEL_BENCHMARK.md. Image-editor comparison and segmentation remain planned.
- Required before client presentation: photographer confirms both hotspot positions and arrival headings. Current hotspot positions are explicitly provisional.
- Production dependencies: provision auth/database/private media, complete tenant and role tests, build client authoring, operator AI, Stripe sandbox lifecycle and secure publishing. The existing local app remains the fallback.

- Verification: build, typecheck, lint, seven application tests and four demo tests passed. Browser variant switching and hotspot navigation checked. See ROOM101_STUDIO_VERIFICATION.md for test-runner warning and remaining manual checks.

## Room 101 AI editing and production/business revision

October 16, 2026. Integration owner: Codex; branch codex/room101-ai-editor.

- Implemented isolated loopback operator AI studio: live Gemini proposals, original-derived perspective crops, editable red polygons, paired OpenAI image editing after Gemini image rate limit, exact outside-selection preservation, draft review and atomic variation saving.
- Added Sharp as an explicit dependency; original Next static app remains intact. New viewer adapter restores classic CSS circle and queues scene changes to avoid load races.
- Saved and browser-verified one-chair white-leather variation in both Room 101 images. Full-resolution pixel verification passed; mask-edge quality needs refinement.
- Expanded PRODUCTION_ARCHITECTURE.md and created BUSINESS_PRICING_AND_UPDATES.md plus separate simplified summaries. Proposed bundled size tiers supersede the earlier $150 + $59 pricing draft. No live website, Stripe products or production cloud accounts changed.
- Checks: build/typecheck/lint, seven app tests, nine studio tests, local API restrictions, save/reload and full-resolution preservation. See ROOM101_AI_VERIFICATION.md for exact spend, measurements, remaining issues and audit notes.
- Dependencies for production: tenant/auth storage migration, durable jobs/locking, segmentation/edge cleanup, billing lifecycle, backup restoration, mobile quality/tile delivery, photographer-confirmed graph and owner-approved prices/terms. Development-tool audit advisory has no patched braces release; runtime audit currently clean.

## Brush selection and realistic blending refinement

October 17, 2026. Integration owner: Codex; branch codex/studio-brush-blending.

- Complete: painted/erased masks, inward feather, visual mask reference, aspect-ratio rejection, separate job/cumulative cost display, larger responsive viewer and supplied Kuula-style hotspot. No new dependency or application data-model migration.
- Live paired plant test saved; $0.087234 for both images. Full-resolution verification: zero changed pixels outside painted regions, original source hashes unchanged.
- Required checks passed: production build, typecheck, lint, seven application tests, thirteen studio tests. Desktop/browser phone widths and hotspot navigation checked. See ROOM101_BRUSH_BLENDING_VERIFICATION.md.
- Pending: physical phone checks, secure phone preview, further cross-view geometry/occlusion/registration quality work. Earlier generated drafts retain their original artifacts; they were not silently replaced.

## Blue table retest and phone preview

October 17, 2026. Integration owner: Codex; branch codex/blue-table-phone-preview.

- Complete: paired blue finish on original oval table, with chair-excluding masks and 4px soft edges; saved variation and verified unchanged pixels outside both table regions. Cost $0.087454 for both views.
- Complete: separate read-only LAN phone viewer, pairing code and expiring session, original/variation comparison, shared navigation, Studio pairing dialog; no new dependencies, cloud publication, or firewall changes.
- Checks: typecheck/lint/build, seven app tests and fifteen studio tests passed; paired LAN browser, portrait and landscape verified. Physical phone test requested from user, pending. See ROOM101_BLUE_TABLE_PHONE_VERIFICATION.md.


## Nano Banana whole-room comparison

October 17, 2026. Integration owner: Codex; branch codex/nano-banana-room-variation.

- Complete: separately saved two-view Nano Banana Pro experiment from the originals: blue table, ivory chairs, new art, both whiteboards removed, trash can replaced by a plant. Nano Banana 2.1 returned quota error; Pro used through existing OpenRouter credits.
- Corrected copied camera and misplaced plant; retained cabinet using localized generation and protected blending. 4800×2400 outputs, originals hash-verified unchanged; whole-room generation does not promise unchanged background pixels.
- Cost $1.120320 including rejected attempts/corrections. Confirmed pilot total $1.881105; $2.50 remains reserved for reconciliation under the $10 cap.
- Both viewpoints render in Studio; new variation and original comparison verified in paired phone page. Existing phone service was confirmed loading on physical phone by the user.
- No app source/dependency changes. Remaining: exact artwork/furniture/plant consistency, geometry preservation, source-resolution fidelity and photographer review. See ROOM101_NANO_BANANA_VERIFICATION.md.


## Blue walls and cabinet removal

October 17, 2026. Branch codex/blue-walls-no-cabinets; integration owner Codex.

- Complete: new variation from the previous Nano Banana Pro design, removing both brown cabinets/stands with their clutter and painting the room walls muted blue in both views.
- Two Nano Banana Pro calls, $0.490266 total, no retries; remained below the $1.50 round limit despite the user updating available credit to $13.
- Verified both original and parent hashes unchanged, 4800×2400 output, distinct viewpoints, Studio navigation and phone catalog availability. No app source/dependency changes.
- Remaining: photographer review of generated wall/floor texture and inherited cross-view detail differences. See ROOM101_BLUE_WALLS_VERIFICATION.md.

## USquare bedroom, exports and phone fullscreen

October 17, 2026. Branch codex/usquare-mobile-fullscreen; integration owner Codex.

- Exported native 4800 x 2400 blue-wall/no-cabinet Room 101 JPEGs and byte-identical originals, plus a ZIP. Private files stay ignored.
- Saved both USquare angles as a modern bedroom using Nano Banana Pro, $0.491124 total. Original hashes unchanged; cross-view furniture/art details still need review.
- Added a private space selector and portrait/landscape fullscreen controls to the read-only phone tour. USquare navigation uses position switching until its graph is reviewed. No dependency changes.
- Build, typecheck, lint, seven app tests and nineteen studio tests passed. Browser comparison, position switching and portrait fullscreen checked; landscape fullscreen has an in-app simulation scaling issue and requires a physical phone check.
- See USQUARE_MOBILE_FULLSCREEN_VERIFICATION.md for exact limitations and verification. The operator AI editor is still Room 101-specific; production multi-space authoring remains a separate dependency.

## USquare rug removal and GitHub synchronization

October 18, 2026. Branch codex/usquare-remove-rug; integration owner Codex.

- Saved Modern bedroom · no rug for both USquare captures using the previous staging as input. Total cost $0.486272; both source originals and parent masters verified unchanged.
- Kept the previous staging available; new variation appears last/default in the private space catalog. Fine texture changes remain possible with whole-image edits.
- Typecheck, lint, production build, seven application tests and nineteen Studio tests passed. See USQUARE_NO_RUG_VERIFICATION.md.
- Synchronize this branch and its five previously unpushed ancestor commits to the private GitHub repository. Property photos, local generation records and credentials remain excluded.

## Production completion roadmap and nadir defect

October 18, 2026. Branch codex/production-completion-plan; integration owner Codex.

- Drafted canonical PRODUCTION_ARCHITECTURE.md, simplified summary and PRODUCTION_LAUNCH_PLAN.md with six milestones, ownership/dependencies, role model, tenant/storage contracts, mobile acceptance, multi-model AI/cost accounting, approval/release transactions, domain integration, billing and operations. Updated business planning with the production allowance and quality dependencies.
- User-reported severe USquare first-view nadir/bed distortion overrides earlier incomplete visual acceptance. Historical verification notes corrected. P0 requires source/parent/output comparison, pole-aware review, camera-placement checks and a repair/rejection decision before client release. No new image generation was run for planning.
- Recommended operating allowance $100–150/month plus variable usage, existing website/domain costs, payment fees and labor; pricing tiers remain proposals. Suggested controlled-pilot estimate 8–12 working weeks is conditional, not a committed date.
- P1 cloud/account foundation can proceed independently of P0 research. Operator-only AI and three variations at signup remain confirmed requirements. Owner supplies account/site access, approves prices/terms/budgets and accepts the demo before live launch.
- Documentation-only revision: validate local Markdown links, required coverage and git whitespace; runtime checks last passed on a6b3e26 and are not evidence of panorama realism. Push the reviewed planning branch to the private GitHub repository; no public deployment or billing changes.

## Targeted nadir repair and Claude Code handoff

October 18, 2026. Branch codex/usquare-nadir-repair; integration owner Codex.

- Saved a localized downward-view repair as Modern bedroom · repaired bed and floor. Original hashes and second viewpoint preserved; zero lossless-master changes outside the selected mask. Eight geometry/mask tests and live viewer inspection completed. See USQUARE_NADIR_REPAIR_VERIFICATION.md. Wider P0 quality/photographer acceptance remains open.
- Claude Code is assigned an isolated P1 tenant/account foundation slice on codex/claude-tenant-foundation, based on this branch. See CLAUDE_CODE_HANDOFF.md for scope, contracts, security checks and delivery. Schema/persistence/dependency proposals must be recorded before implementation and reviewed by Codex before integration. No concurrent shared-contract implementation is assigned to Codex in this handoff.
- Codex retains review, merge and release ownership. Cloud provisioning, live billing, DNS changes and public launch are not part of this assignment.

## P1 tenant and authorization foundation (Claude Code) — PROPOSAL, provisional

October 18, 2026. Branch codex/claude-tenant-foundation from codex/usquare-nadir-repair. Contributor: Claude Code. Integration owner and reviewer: Codex. Everything below is provisional until Codex reviews the shared contracts; no other branch should depend on them yet.

Scope (database and authorization foundation only):

- Supabase SQL migrations under supabase/migrations: tenants, tenant_memberships (owner/editor/reviewer), tenant_invitations (hashed, single-use, expiring, email-bound), platform_staff (admin/operator, not client-editable), operator_assignments (explicit, expiring, revocable, reasoned), append-only audit_events and a minimal tenant-owned spaces table. Every table has RLS enabled; anon gets no table access; authenticated gets column-limited grants only.
- One permission matrix as the source of truth: SQL has_tenant_permission(tenant, permission) used by every policy, mirrored by a TypeScript matrix that a test proves identical. AI generation and release publication are granted to no client role; operator access requires an active assignment and an aal2 (MFA) session.
- Private tenant-media storage bucket (JPEG/PNG/WebP only) with path <tenant>/<space>/<file>; read/upload policies check the tenant permission and that the space belongs to that tenant. No client update/delete of stored objects (immutable assets).
- Security-definer functions for tenant provisioning (admin), invitation create/revoke/accept and operator grant/revoke; all audited. Tenant roles are not placed in JWT claims, so membership removal takes effect on the next query.
- Framework-agnostic server authorization helpers (fail closed, validate IDs, ask the database, never trust client-supplied roles). Not wired into Next.js in this slice.

Persistence: new cloud schema only; the existing IndexedDB walkthrough, local Studio and phone demo are untouched. Manual rollback script provided and tested.

Dependencies (devDependencies only, exact versions): @electric-sql/pglite (real PostgreSQL compiled to WASM, used to execute the actual migrations in tests without Docker), pg and @types/pg (run the same suite against a disposable real Supabase database later). No runtime dependency changes; @supabase/ssr and @supabase/supabase-js are deferred to the server-runtime migration.

Out of scope, remaining P1: Next.js server-runtime migration (static export forbids cookies, Proxy and server actions), Supabase SSR session handling, sign-in/MFA UI, email delivery, staging project, backup/restore drill, seeding Room 101/USquare, and a run of these tests against real Supabase Auth/Storage. PGlite results simulate Supabase auth claims and storage tables; they do not verify tenant isolation on Supabase.

### Implementation status (Claude Code, for Codex review)

- Implemented as proposed: two migrations, manual rollback scripts, TypeScript permission mirror and fail-closed authorization helpers, 29 database policy tests and 5 helper unit tests. See TENANT_FOUNDATION.md.
- Database tests run the actual migration SQL on PGlite (PostgreSQL 18.3) under restricted anon/authenticated roles. They cover two synthetic clients, a nonmember, anonymous access, each client role, operators with and without MFA/assignment/expiry/revocation, admins, invitations, membership removal, audit immutability, storage paths and rollback. Supabase auth claims and storage tables are SIMULATED. Mutation checks confirmed that weakened policies fail the suite.
- NOT verified: the suite against real Supabase (no Docker or Supabase CLI available here), PostgREST JWT verification, Auth sign-in/MFA, the Storage API and signed URLs. Tenant isolation is unverified on Supabase, and neither this slice nor P1 is complete or production-ready.
- Checks on this branch: typecheck, lint, 12 application tests, 19 Studio tests, 29 database tests and the static production build all passed. The static viewer was smoke-tested from out/.
- Codex review points: role and permission matrix; editors are tenant-wide rather than space-assigned; admins need self-assignment for content; owner transfer is service-role only; operator reads are unaudited; storage objects are immutable to clients; server-runtime migration sequence.
- Remaining P1: server-runtime migration with Supabase SSR sessions, sign-in, MFA and invitation UI with email, rate limiting, a real Supabase test run plus end-to-end auth/storage tests, a staging project, backup/restore drill and authenticated seeding of Room 101/USquare.

### Revision 2 after Codex review (Claude Code)

- Addressed docs/CLAUDE_TENANT_FOUNDATION_REVIEW.md (codex/commercial-launch-research) for reviewed head 8a2c8c0:
  - **R1:** the storage migration aborts instead of adopting a conflicting or non-empty existing bucket.
  - **R2:** the service role is read-only on audit_events and appends through record_service_audit. Its truncate/references/trigger privileges are removed everywhere, and an append-only trigger guards owner statements (trust boundary documented).
  - **R3:** audit sequence privileges are revoked from all API roles.
- Editor scope resolved to the architecture as written. Editors act only in spaces assigned through the new space_assignments table, enforced by has_space_permission for space rows and media. Owners, reviewers and assigned operators remain account-wide. This is a new shared contract: table space_assignments, RPC has_space_permission and AuthorizationBackend.hasSpacePermission.
- Checks: typecheck, lint, 14 application tests, 19 Studio tests, 43 database tests (PGlite, simulated Supabase) and the static production build passed. The runtime audit is 0. Mutation runs confirmed each reintroduced defect fails the suite.
- Still open: real Supabase verification (no Docker or Supabase CLI here), the Storage API and auth end-to-end tests, and server-session integration. Tenant isolation remains unverified on Supabase; P1 is not complete.

### Revision 3 scope: real Supabase compatibility (Claude Code) — recorded before changes

Responds to docs/CLAUDE_TENANT_FOUNDATION_REVIEW_R2.md (codex/commercial-launch-research) for reviewed head 00c893a. Codex's first run on the isolated staging project openview-staging: 39 passed / 4 failed.

- **R4:** scope the anonymous-execute scan to application-owned functions. Derive the OpenView function manifest from the migration files with a completeness check, require every manifest function to exist and stay denied to anon, require every app_private function to be in the manifest, and fail on any unknown public function unless it matches an explicit provider-helper identity (public.rls_auto_enable returning event_trigger). Regression fixtures: a provider helper is excluded; an impostor or an unlisted application function is still reported. No provider function is revoked or altered.
- **R5:** never directly DELETE from storage tables. The storage rollback becomes a guard-and-drop script: it refuses while tenant-media holds objects or the bucket still exists, and directs cleanup through the Storage API. The foundation rollback refuses while storage policies or the bucket remain. The client immutability test accepts only the provider's specific deletion denial and asserts every object row is unchanged. The simulator models the provider's statement-level deletion guard. A new Storage API cleanup helper and a separate, opt-in API test on a disposable bucket use owner-configured local secrets; unset secrets are reported as skipped.
- Test harness: database TLS must verify against a provided CA file for any remote host (never rejectUnauthorized false). New local-only environment contract, to coordinate with Codex: OPENVIEW_TEST_DATABASE_CA_FILE, OPENVIEW_TEST_SUPABASE_URL and OPENVIEW_TEST_SUPABASE_SECRET_KEY.
- No migration file is modified, so the staging migrations stay valid. Supabase CLI migration history still needs a deliberate baseline (migration repair --status applied) before any db push. This revision documents that step but does not run it.
- Next separately reviewable slice after Codex review: Next.js server runtime and Supabase SSR sessions.

Implementation status (revision 3):

- Done as scoped above. Neither migration file changed. See the revision 3 section of TENANT_FOUNDATION.md.
- Checks on PGlite: 49 database tests passed and 2 Storage API tests skipped (not configured). Typecheck, lint, 14 application tests, 19 Studio tests, the production build and the runtime audit all passed. Mutation runs confirmed that each reintroduced R4/R5 defect fails the suite.
- **Not run by Claude:** the real staging rerun and the Storage API test. The staging credentials are not configured in this checkout, and Claude did not search for them. With the new variables set, the expected staging result is 47 passed plus 2 simulator-only tests skipped in tenant-isolation, and 2 Storage API tests passed when the keys are configured. That expectation is unverified until Codex or the owner reruns it.

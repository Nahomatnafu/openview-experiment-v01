# Cloud tours implementation — Codex

**Integration update, October 19:** the initial slice described below has since been connected to reviewed sessions, tested against actual Supabase and deployed to the protected Vercel preview. Read [CLAUDE_AUTH_INTEGRATION_REVIEW.md](CLAUDE_AUTH_INTEGRATION_REVIEW.md) for current evidence, the additive PT409 repair and remaining onboarding/launch gates. The original slice status below is historical, not the current deployment status.

October 19, 2026. Branch codex/cloud-tours, based on shared ef4fe56. Scope recorded before implementation: tenant/space-owned immutable asset reservations and verified image metadata, private direct upload flow, optimistic revision tour documents using existing filenames/Kuula properties, framework-independent repositories/handlers while Claude owns runtime/auth. New migration 20261019000000_cloud_tours.sql; no edits to the two reviewed foundation migrations, auth/config/dependencies/lockfile. The insert Storage policy will be tightened to unexpired reserved original paths; adapt its focused regression to reserve the allowed upload rather than allowing arbitrary new paths. No cloud DDL/deployment/paid generation until local review/tests pass.

## Plain-English status

The cloud storage foundation is implemented for review, independently of Claude's login work. It preserves the uploaded file and its exact filename, verifies the image on the server, creates a consistent viewing copy and saves a space's scene/hotspot connections with a revision number. A stale save fails visibly instead of overwriting somebody else's newer work.

This is **not yet a working cloud editor or a deployed feature**. The current app still exports statically. Claude owns the server-runtime/session change; Codex will review that change, connect the routes/editor and test the combined candidate on staging. The existing local viewer is unchanged. No new migration was applied to shared staging and no property photographs or credentials were committed.

## Implemented boundaries

- `space_assets` reservations belong to an existing tenant/space. Storage accepts only the verified user's reserved original path before expiry; clients cannot overwrite originals or write derivative paths. Reservations expire after 30 minutes, with per-user pending and per-space asset limits.
- The browser uploads original bytes directly to private Supabase Storage using a short-lived signed capability, avoiding a large Vercel request body. Upload destination validation prevents sending the file to an unexpected host. Uploading, verifying and ready are separate states; ready does not imply the tour graph was saved.
- Normal reads, reservations, permission checks and graph saves use the verified caller's JWT and database row-level security. The server key is limited to derived-file writes and the finalizer. Finalization verifies the original's bytes, hash, dimensions and format, then rechecks the verified actor's media permission. It is not a client authorization shortcut.
- Only JPEG, PNG and WebP panoramas are accepted, up to 50 MiB and 80 megapixels, with exact 2:1 dimensions, a single frame and normal orientation. File signatures and decoder output are checked; a renamed SVG/HTML file is rejected.
- Scene data retains original filenames and engine-independent IDs. Connections retain yaw, pitch, floor/wall surface and size. SQL checks asset ownership/readiness, graph structure and bounds in addition to application validation.
- Revision checks reject concurrent stale saves with a conflict. Authentication failures, malformed inputs, provider failures and cross-origin writes fail visibly. Responses are private/no-store; provider details and tokens are not returned to the browser.
- New rollback refuses populated cloud tables. Storage cleanup remains a separate reviewed API operation; rollback does not directly delete Storage rows or delete a shared bucket.

## Quality policy

The uploaded original is retained byte-for-byte with a SHA-256 checksum. Generated images must likewise retain their native master. The viewing derivative is JPEG quality 92, sRGB, 4:4:4 chroma, at up to 4096 × 2048 without enlargement; the thumbnail is separate. These settings reduce avoidable delivery loss but cannot restore missing source detail.

The current USquare concept is 1774 × 887, compared with the 4096 × 2048 original viewing image. It is flagged as below the delivery target, rather than enlarged to disguise the difference. Client-publication enforcement and higher-native-resolution model generation remain integration/AI work. A larger JPEG file alone is not evidence of improved quality.

## Interface ready for runtime integration

`createCloudHandler` takes the committed verified-session bridge and provides framework-independent handlers for:

- GET/POST `/api/spaces`: list/create spaces under existing permissions.
- GET `/api/spaces/:spaceId`: load the saved graph and short-lived private viewing URLs.
- PUT `/api/spaces/:spaceId/tour`: save `{expectedRevision, document}`.
- POST `/api/spaces/:spaceId/uploads`: reserve an immutable original and return an upload capability.
- POST `/api/spaces/:spaceId/uploads/:assetId/finalize`: verify the upload and prepare derivatives.

The browser `CloudApi` client implements those requests and direct uploads. It does not fall back to a pretend local success when cloud saving fails. Thin Next route files and `/spaces` editor pages are intentionally absent until Claude's reviewed runtime/session commit is integrated, as agreed in `PARALLEL_BUILD_CONTRACT.md`.

## Local checks

Checked on October 19, 2026; exact final counts are recorded with the review submission:

- Type check, lint and production build pass.
- App tests: 31 passed. They cover metadata/graph validation, image quality and format checks, caller-token authorization headers, upload destinations, persistence conflicts and error responses.
- Database simulator: 59 passed, 2 skipped. The skips are optional real Storage API tests without provider credentials in this run. The ten added cloud tests exercise actual migration SQL under restricted roles, including cross-client/cross-space denial, reserved-path uploads, privileged finalization, invalid graphs and stale revisions. The foundation suite now reserves its permitted upload and runs cloud rollback before foundation rollback.
- Studio: 19 passed. Runtime dependency audit: zero reported vulnerabilities. No dependencies or lockfile changes.

Simulator results do not establish real Supabase Auth, JWT/MFA, Storage or browser-session behavior. Earlier real-provider evidence for the two foundation migrations does not validate this new cloud migration.

## Remaining integration and launch gates

1. Review Claude's separate login/session draft PR; combine the exact reviewed heads and wire routes plus `/spaces` UI. Preserve current hosted downloads/layout previews when switching away from static export.
2. Record reviewed migration history and apply this new cloud migration only to staging. Update the function-manifest tests in the combined candidate; do not add cloud functions behind an old test checkout's back.
3. Run real two-client sign-in, isolation, private upload/download, exact filename, conflict, expiry/revocation and second-device tests. Exercise retry behavior after partial derivative/finalization failures. Current repository transport tests use synthetic responses, not a live provider.
4. Add clear pending-upload recovery/expiry cleanup through the Storage API, derivative URL refresh, operational rate limits, error monitoring and a backup/restore exercise before public launch. Current asset caps are not a complete abuse-control system.
5. Verify assigned-space editor restrictions using real signed-in client tokens. The current reviewed foundation includes `space_assignments`; cloud simulator tests deny unassigned editor uploads and graph saves through that existing permission function. A simulator result does not establish real API/session behavior.
6. Implement the operator AI selection/floating bar from the shared contract after the cloud/session flow works. Show actual provider cost/resolution, retain native masters, inspect geometry/seams/poles and cross-view consistency, and require approval before publication. No paid generation ran for this slice.

First acceptance target remains a protected Vercel staging demo: sign in, upload two images, save/reopen a resized Kuula connection, then verify the same cloud tour on a phone. Public sharing, Stripe billing, domain integration and production launch remain separate reviewed milestones.

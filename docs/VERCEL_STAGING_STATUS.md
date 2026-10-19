# OpenView — Vercel preview and next integration steps

> Viewer update, October 19: application **cbdbaeb**, deployment **dpl_Ay62cRoosQcDNc3A3HMddtrWKtWe**, is promoted on the same protected preview. Website branding/type, large viewer, bottom thumbnails, separate image library, hotspot drawer, centered controls and permission-aware phone motion are implemented. App 83 / Studio 19 checks, typecheck/lint, local/remote builds and real hosted API/browser checks pass. Responsive dimensions were verified; physical motion/fullscreen still needs owner acceptance. All 12 isolated test objects/account data were removed; owner demo preserved. Hosted AI is Claude's separate next branch. See [verification](TOUR_EDITOR_REDESIGN_VERIFICATION.md) and [Claude prompt](CLAUDE_OPERATOR_AI_EDITOR_HANDOFF.md).

> Directory update, October 19: application **25b59c0**, deployment **dpl_349UM5NdpwyfZ1fKEpYVmKhKArdh**, is now on the same protected preview. Saved tours have explicit Open tour buttons; Create another space is separate. The owner clarified that the original tour name was visible but did not look like a link. Local/hosted browser checks and cleanup passed; see [verification](SAVED_SPACE_DIRECTORY_VERIFICATION.md). This supersedes the application deployment below and preserves its auth/cloud functionality and private artifacts.

> Latest, October 19: reviewed login and private cloud tours are connected and promoted on the same protected preview. Application commit **453a3f1f640b97514312eac6b018a7dafa2b08f0**, deployment **dpl_ENRjbswvLTKiD8mNJ2jJpkJePqmN**. Remote Linux build and hosted sign-in/original uploads/hotspot save-reload-navigation passed. Downloads and the USquare layout were preserved, including a base-path repair for download links. All-deployment authentication remains enabled. Owner invitation and recovery now work through Resend, with the tenant-owner account active; see [email evidence](RESEND_STAGING_SETUP.md). Physical-phone feedback is pending. See [integration evidence and remaining gates](CLAUDE_AUTH_INTEGRATION_REVIEW.md) and [current owner summary](PROJECT_STATUS_SUMMARY.md). Earlier sections are historical; no GitHub PR merge or public launch occurred.

October 18, 2026. [Latest Claude review](CLAUDE_TENANT_FOUNDATION_REVIEW_R3.md) · [Production roadmap](PRODUCTION_LAUNCH_PLAN.md).

## What you can open now

- **Hosted viewer:** https://openview-platform-preview.vercel.app — a separate Vercel test project protected by Vercel Authentication on all deployments. It requires your Vercel sign-in. It does not change openviewhomes.com.
- **Saved AI experiments:** http://localhost:3013 — existing loopback-only operator Studio, including the saved blue-wall/no-cabinet Room 101 variation, red selections/brush and both viewpoints. No new paid generation was run. It still requires this computer/process and is not the cloud app.
- **Supabase staging:** https://supabase.com/dashboard/project/dytqhyolnsvpfeqscfuz — owner-created Free project openview-staging, us-west-2, Healthy. This is a new isolated test database, despite its default branch being labeled PRODUCTION by the provider.

## What exists and what is still being connected

| Capability | Current state |
| --- | --- |
| Import multiple 2:1 panoramas, 360 view, rename, add/edit connections | Working browser prototype; verified on the Vercel test URL |
| Durable local save/reload | IndexedDB in this browser/origin; verified on Vercel |
| Responsive viewer | 390 × 844 browser check passed; physical iOS/Android/cellular tests still required |
| Object proposals, red brush, prompts, both-view edits, saved variations/cost ledger | Existing local Room 101 Studio; not deployed or connected to cloud accounts |
| Client accounts, assignments, database permissions/audit | Claude revision 3; real SQL 47 passed, then real Storage API 2/2 passed; signed-in client tests still pending |
| Client login, invitation/MFA/session UI | Not built/connected yet |
| Cloud photo uploads, scenes/hotspot saves, cross-device access | Not built/connected yet |
| Durable AI jobs, multi-space editor and exact-version approval/publish | Planned; local disk jobs are not a hosted job system |
| Client-facing share/embed/QR and Stripe | Planned, not configured as live features |

Do not mistake Vercel's outer preview login for OpenView's own client login or tenant isolation. A separate phone/browser has no copies of the locally imported photos yet. It can load the viewer and import its own photos; cross-device data is a later cloud-storage acceptance check.

## Exact preview deployment and checks

Project: openview-platform-preview, in the owner's existing Vercel team. Deployment ID dpl_DTWXGytzaD75rCRB19Epq5uEUJX3. Built from reviewed head **00c893ae593a4316140a39d04c5e79c924b51229**. Vercel marked this first deployment production inside the separate test project and assigned its stable vercel.app alias; it is not the public OpenView launch or an update to the existing marketing project.

The initial deployment uploaded only the built static output: 37 files, 1,162,859 bytes. No property image files, raw originals, AI masters, prompts, ledger, SQL, source credentials, database passwords or local fixture catalogs were deployed. Local Vercel metadata/staging artifact live under ignored private-fixtures/vercel-preview; no Git integration is connected yet. Future app deployments should use reviewed source/CI after the server-runtime slice.

Protection was configured before deployment as ssoProtection.deploymentType=all and independently re-read afterward. An anonymous HTTP request redirects to Vercel authentication (302); authenticated browser access renders OpenView. Auth checks are not equivalent to a full penetration test. The output adds noindex/nofollow, nosniff and no-referrer headers.

Browser verification: imported the two 4096-pixel original Room 101 viewer copies into browser-only storage; renamed Right/Left; added test links in both directions; saved, navigated through a hotspot and reloaded; then switched scenes at 390 × 844. Test hotspot centers are illustrative, not photographer-approved navigation positions. No property photos were added to server hosting by this test. Screenshots remain private/local. The tested build is the earlier simple viewer, whose UI still needs unifying with the newer Studio and supplied Kuula marker.

## The next build order

1. **Finish the foundation's real-platform gate.** Reviewed migrations are installed on the empty staging project. The initial SQL failures are resolved: revision 3 passed with 47 passed / 4 skipped / 0 failed. The two former unconfigured API cases subsequently passed in a targeted run after owner key setup; the other two cases are intentionally simulator-only. Next execute actual signed-in Auth/PostgREST/Storage tests with two separate synthetic clients. Record migrations correctly before later automated deployments. Keep the draft PR unmerged while this gate is incomplete.
2. **Connect sign-in on Vercel.** Move Next.js from static export to a server runtime; add the concrete Supabase SSR authorization backend, invite acceptance, sign-in/logout/expiry and operator MFA. Deploy this to the test project, using staging-only environment variables. Do not expose a service/AI key in NEXT_PUBLIC variables. Keep account scope enforced by the database and server.
3. **Complete one original-tour flow.** Space creation → resumable direct upload into private Storage → byte/dimension checks and viewer derivatives → rename/reorder scenes → Kuula-style hotspots/connections → save → reopen on another device. Show failed writes truthfully. A 25 MB panorama must bypass the Vercel Function request body; Vercel documents a 4.5 MB payload limit. [Vercel guidance](https://vercel.com/kb/guide/how-to-bypass-vercel-body-size-limit-serverless-functions).
4. **Connect AI and review.** Put the editor/brush into the same app, use durable budgeted background jobs and private stored assets, compare models, review both views, approve exact immutable versions and publish deliberately. Preserve originals and reject geometry defects. Keep the existing paid experiment cap and reconcile held charges before more spending.
5. **Test sharing, phones and billing.** Cell-data access with PC off; iOS/Android portrait/landscape; expiring private links and approved public releases; embed/QR; Stripe sandbox success/failure/cancellation and server-side entitlements. Keep live charging disabled until the service is ready.
6. **Connect the brand/domain.** After the end-to-end gates pass, add app.openviewhomes.com and tours.openviewhomes.com, match the current website UI, then update login/demo/pricing/FAQ links in a reviewed marketing preview. Existing openviewhomes.com stays untouched during testing.

## Owner setup already completed and remaining input

Completed this session: Vercel account found; separate protected project deployed; owner completed browser MFA; owner created Supabase staging and saved its password locally in an ignored file for tests. No new provider subscription was purchased. Supabase's server root certificate was downloaded from its dashboard to preserve verified database TLS; certificate validation was not disabled. Both migrations applied, and real SQL testing completed with 39 passed / 4 failed; anonymous REST reads of spaces/memberships were denied (401). Direct SQL migration provenance is recorded locally; CLI history still needs a reviewed baseline/repair before automated releases.

Next owner participation: confirm the client/staff email identities when we build invitations, review one original/AI example and its hotspot positions before release, and run the physical phone checks. Keep passwords, MFA codes and server secrets in local/provider settings, never in chat or Git. Stripe live legal/bank verification and production spend are later setup tasks; they do not block starting sign-in/cloud tour integration. No need to choose providers, pricing direction or brand again.

The project is not end-to-end production ready yet. Today's hosted viewer is a concrete testable starting point; the remaining steps above describe implementation, not completed capabilities.

The [Claude follow-up prompt](CLAUDE_REAL_SUPABASE_FOLLOWUP.md) is ready for the owner to pass on. Codex has not messaged Claude or approved/merged its PR. Post-test checks confirmed no synthetic users, tenant rows, spaces, audit rows or storage-object rows remain in staging.


## Phone photo downloads — October 18, 2026

The owner requested originals and latest edits for physical-phone upload testing. A separate download page is now deployed at https://openview-platform-preview.vercel.app/downloads/ under the same Vercel Authentication protection. This newer deployment deliberately includes the requested private photos; the initial deployment above did not. No property photos, archives, masters or screenshots were committed to Git.

- Deployment: dpl_EHaWZhs5MJjEdA9VuugfnmagC8ES, stable preview alias unchanged. The existing marketing website and Supabase database were not changed.
- Phone bundle: 8 JPEGs, each 4096 × 2048, 8,185,426 bytes as a ZIP. Includes both original phone derivatives and both latest AI views for Room 101 and USquare Apartment 329. Download, extract in Files/Downloads, then import JPEGs using Upload images → Browse. Original phone copies are compressed derivatives, clearly labeled separately from untouched originals.
- Latest Room 101 source: eba442a2-322b-4172-b5bb-4337f1325599, blue walls / no brown cabinets. Latest USquare source: 71e6401f-1ab2-4bcd-9153-ebc3c6b35413, repaired bedroom / no rug. USquare Right = 08 bedroom; Left = 09 closet side.
- Full-quality ZIPs: Room 101 59,030,178 bytes; USquare 28,100,677 bytes. Both include source-resolution original JPEGs and native 4800 × 2400 AI JPEG exports. No upscaling or additional AI generation.
- Verification: all eight phone images decoded and were exactly 2:1; ZIP entry lists checked (8 phone / 5 Room 101 including README / 4 USquare); all four full-quality originals SHA-256 matched source captures. Authenticated browser downloaded the phone ZIP and its SHA-256 matched the staged ZIP. Page checked at 390 × 844. Anonymous requests to page, ZIP and individual JPEG each redirect to Vercel authentication (302); project protection re-read as all deployments.
- Limitations: physical-phone import remains for owner testing. This is a protected fixture download page, not cloud tour storage, client share links or a new image-quality approval. The preview viewer source was not modified. No new application build, lint or unit test run was needed for this artifact-only export; deployment was built from existing prebuilt output.

Downloads and the index live under ignored private-fixtures/vercel-preview/.vercel/output/static/downloads. Future app deployments must deliberately preserve or replace this owner-test page; it is not a committed application route.


## Latest preview: single-image layout and authoring controls

October 18, 2026: deployment dpl_A5Dsow8Cx6Zq2JjkKXASpbs45WhF replaces the static viewer with the tested codex/usquare-layout-hotspot-controls build. Exact imported filenames, retained source filename, supplied Kuula circle, saved circle sizes and tap-to-edit/reposition/nudge are now available at the same root URL. Previous downloads are retained. New single-panorama concept: https://openview-platform-preview.vercel.app/usquare-layout/ (1774 × 887, built-in image_gen; not Gemini/OpenRouter). See [verification and limitations](USQUARE_LAYOUT_AND_HOTSPOT_VERIFICATION.md). App remains local-only; client auth/cloud tour storage and hosted AI editor remain unconnected. All deployments remain Vercel-auth protected.


## October 19: Claude revision 3 verified on actual staging SQL

Reviewed exact PR head 6e76440ce68ccf0bc8643a436eb00de8f27fae73. R4/R5 now pass the real SQL suite: 47 passed, 4 skipped, 0 failures in 200.94 seconds. Local PGlite 49 passed / 2 skipped; typecheck/lint/build, 14 app tests and 19 Studio tests passed; runtime audit reports zero. Five independent local mutation regressions were caught. No migration file changed or was reapplied; installed hashes match. Before/after test counts for Auth users, tenants, spaces, audit events and storage objects were all zero; tenant-media is still private.

The three new test-only environment variables are accepted by Codex. At the initial review the key was not configured. The owner has since configured the ignored staging-api.env and both actual Storage API cases have passed in a separate targeted run (see update below). No credential search through other checkouts, key creation or secret upload is needed. Read the [current review](CLAUDE_TENANT_FOUNDATION_REVIEW_R3.md) for exact skipped-case reasons, key setup and remaining Auth/MFA/client-JWT/CLI-history gates. PR remains draft/unmerged; no hosted viewer change or client login deployment occurred during this review.


## October 19: actual Storage API tests passed; current position

Owner configured the existing staging server key in the designated ignored file. The two actual provider API tests passed in a targeted run (2 passed, 0 skipped, 0 failed; 6.24 seconds): private tenant-media configuration, synthetic PNG uploads to a random disposable bucket, SVG denial, nonempty bucket deletion refusal and API cleanup/deletion. Independent inspection confirmed zero disposable test buckets, zero storage objects and zero test users/tenants/spaces/audit events; the original shared bucket remains private and installed. No credentials were printed, committed or deployed.

The earlier SQL run remains 47 passed / 4 skipped as historical evidence; the two API skips are now resolved separately, while the two simulator-only checks remain intentionally unexecuted on the shared real project. Real client sign-in/JWT/MFA and cross-client API tests remain open. PR #1 is still draft/unmerged, and the hosted app still uses IndexedDB. See [current plain-English project status and next steps](PROJECT_STATUS_SUMMARY.md).

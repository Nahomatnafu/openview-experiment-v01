# Login and cloud integration review

October 19, 2026. Codex integration review branch: `codex/session-cloud-integration`. Exact submitted auth head: `663d8f8fc46425c00096dd311dba87a13919413f` (draft PR #3), combined locally with cloud head `6f5b79e8dc8b10f27faf644d0fb236174b178c73` for testing. GitHub PRs remain draft and unmerged; a local review merge is not approval or deployment.

## Assigned scope before integration changes

Independently review auth/session/token, Origin/redirect, invitation/MFA, caching and environment boundaries. Reproduce the combined checks; require strict verification for the cloud bridge rather than knowingly accepting a signed-out session until JWT expiry. Wire the reviewed cloud handlers/editor after session review, preserve private downloads/layout assets before any server-runtime deployment, and test the combined candidate on isolated staging using the owner's designated local credentials. Record actual provider evidence and failures, not the fake provider's predicted behavior. No public launch, production domain/billing change, customer invitations or paid generation.

Review and test results will be appended as work completes. The existing prototype remains deployed until the staging candidate passes its applicable gates.

## Independent review and fixes

- **Cloud session revocation (PR #3 integration finding):** the submitted `getVerifiedRequestSession` used signature-only verification, unlike the pages. The integration bridge now requests strict provider verification too, with a regression for replay after revocation. A real no-email Supabase probe confirmed password/session issuance and refusal after logout; a later live application test confirmed 401 for replayed cookies at `/api/spaces`. This tightens the app boundary. Direct PostgREST access with a stolen unexpired JWT and already-issued five-minute Storage links retain their provider lifetimes; do not describe all tokens/links as instantly revoked.
- **Origin checks:** auth mutation comparison now includes the scheme as well as the host. The integration adds a downgrade-origin regression. Private cloud pages/API paths receive the auth frame/referrer restrictions; the original local viewer remains available separately.
- **Real cloud conflict defect (Codex cloud slice):** SQLSTATE `40001` caused provider retries and an application timeout rather than the intended stale-save response. The simulator did not reproduce that API-layer behavior. Added immutable repair migration `20261019010000_cloud_conflict_http.sql` using `PT409` and a SQL-code regression; the original installed migration file is unchanged. The actual Next → Supabase flow then returned 409 promptly. [Supabase's documented behavior and recommended code](https://supabase.com/docs/guides/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b).

No auth signing/MFA/service-key bypass was found in the reviewed production auth paths. This is bounded review/test evidence, not a claim that the system has no security issues. Claude's own result doc remains a record of its exact submitted branch; integration changes are recorded here.

## Connected cloud editor

Added server routes `/api/spaces/**`, `/spaces` and `/spaces/[spaceId]`, using the strict session bridge and caller-JWT repository. Account owners can create a space; upload original bytes directly to private Storage; save/reopen exact filenames and the existing Kuula size/surface/yaw/pitch graph. Read-only controls reflect permission RPCs, with database enforcement on each write. Low-native-resolution warnings, short-lived link refresh and recovered verified-but-unlinked uploads are visible. A confirmed database save followed by a failed viewing refresh is reported as such, rather than falsely calling it unsaved.

The existing root viewer keeps browser-local saving, with a Cloud spaces link. Its panorama engine and CSS hotspot implementation are reused unchanged. AI editing remains the next operator slice; it is not secretly exposed to clients through this editor.

## Evidence so far

- Combined application tests: 73 passed, including strict API replay regression. Typecheck and lint passed before packaging; a later lint run correctly found generated `.vercel` artifacts, which are now excluded as build output and rechecked. No runtime dependency was added during integration; runtime audit reports zero vulnerabilities.
- Database simulator after repair: 60 passed, 2 optional real-API tests skipped. Studio: 19 passed on the combined base; no Studio code changed.
- Real staging SQL before repair: 59 passed, 2 intentionally simulator-only cases skipped; includes both actual Storage API tests. After the additive repair, all 11 cloud SQL cases passed against real Supabase, leaving the pre-existing synthetic browser-fixture/audit baseline unchanged.
- Actual Next production server + actual Supabase: **11 acceptance groups passed**: real password sign-in for two clients/operator; anonymous API 401 JSON; safe strict session info; foreign reads/writes denied; two private original uploads with verified native dimensions/derivatives; exact filename/hotspot saves and stale 409; reopened graph/private image delivery; independent second login session reopening the tour; real TOTP aal1 denial/aal2 allowance; logout-cookie replay denial; membership revocation denial.
- The first failing flow cleaned uploaded bytes and Auth users but its cleanup tried to delete append-only audit records, rolling back tenant cleanup. This was corrected without weakening audit triggers: removed only the identified synthetic tenants and retained test audit history. The successful flow removed its synthetic accounts/tenants/photos and retained audit events intentionally. A separate disposable browser-review account is held temporarily for UI checks and will be cleaned separately. No customer account or invitation email was used.
- Full `next build` passes, including dynamic auth/cloud routes and static `/`. Vercel's local Windows builder additionally compiled successfully, but packaging failed on a Windows symlink permission. Remote Linux packaging is the next deployment step; this is not misreported as a successful local Vercel build.

## Staging configuration and delivery gates

The owner-created Free project remains `openview-staging`, private bucket unchanged. Disabled public signup and verified `disable_signup: true` through the actual settings API; anonymous sign-in was already off. TOTP was already enabled. Site URL and redirect allow-list now target only the existing protected `openview-platform-preview.vercel.app` application. No production domain, Stripe setting or paid subscription was changed.

The dashboard refuses custom invitation/recovery templates on this new Free project without custom SMTP (or an upgrade). No upgrade was purchased, no fake SMTP configured and no customer email sent. This prevents claiming a complete invitation/recovery delivery flow. [Supabase SMTP limits and setup](https://supabase.com/docs/guides/auth/auth-smtp). Owner account recipient and SMTP setup remain inputs for real onboarding; password-based synthetic testing proceeds independently.

The existing photo downloads/layout assets are copied into explicitly Git-ignored public staging folders for the separate protected project. Source-upload dry runs must include every runtime source/vendor file and those intentional assets, while excluding `.env*`, private fixtures, Git internals and local build output. All-deployment Vercel Authentication was independently read as enabled before configuring staging environment variables. Only the browser-safe URL/publishable key and server-only finalization key are configured there; no database password is uploaded.

Pending: final hosted browser/phone-width checks and preview preservation proof; owner physical-phone/iOS checks; SMTP invitation/recovery delivery; real automatic token refresh; CLI migration history baseline; cleanup/rate limits/backups/monitoring; operator AI UX/quality approval; public sharing and billing. No public production launch or GitHub PR merge is implied.

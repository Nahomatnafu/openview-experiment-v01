# OpenView: completion and controlled launch plan

> Current progress, October 19: see [what works today and our next steps](PROJECT_STATUS_SUMMARY.md). Reviewed login, private original uploads and cloud scene/hotspot saving are connected and tested against actual Supabase on the protected Vercel preview. Owner invitation and recovery emails were delivered, both flows completed and owner access is active. Physical-phone acceptance and broader release gates remain. The roadmap below describes the broader planned product; its original snapshot is historical.

> Owner decision, October 18, 2026: the hosted application is **OpenView the Platform**, under openviewhomes.com. **Supabase Auth** and **Stripe** are selected. The owner agreed to the remaining business direction; see [the decision record](OWNER_DECISIONS_PENDING.md) and [current business summary](BUSINESS_PRICING_AND_UPDATES_SUMMARY.md) for the revised Apartment offer. Approved direction does not mean a feature is deployed or a security/quality test has passed.

> October 18 follow-up: the reported first-view bed/floor pinch has been locally repaired in **Modern bedroom · repaired bed and floor** and checked in the 360 viewer. See [repair verification](USQUARE_NADIR_REPAIR_VERIFICATION.md). References below to the defective no-rug image describe the earlier variant; the broader P0 quality gate and photographer approval remain open. Claude’s first implementation assignment is the separate P1 foundation described in [the handoff](CLAUDE_CODE_HANDOFF.md).

October 18, 2026. Proposed roadmap for owner review. Read [the short summary](PRODUCTION_ARCHITECTURE_SUMMARY.md) first; [architecture](PRODUCTION_ARCHITECTURE.md) defines contracts and security. The current demo is not production-ready. This document is a build plan, not authorization to purchase services, change DNS or charge clients.

## Decisions already established

- OpenView is the product; keep openviewhomes.com. Proposed editor and tour subdomains avoid a second domain.
- Clients can upload/replace their photographs and edit hotspots. Operators retain AI execution and final publication control at launch.
- Three AI variations at signup, hosted while subscribed. Additional designs are quoted. No monthly reset.
- Keep real capture and AI concepts separate, labeled and comparable. Preserve originals and prior accepted versions.
- Use the existing viewer and supplied white ring appearance. Build responsive web delivery first.
- Production changes and plans are committed and pushed to the existing private repository. Photos and credentials stay out of Git.

## Honest readiness snapshot

| Area | Existing evidence | Production work still required |
| --- | --- | --- |
| Viewer/hotspots | Local viewing, navigation, upload and editing prototypes | Cloud graph/revision integration, consistent mobile authoring and device QA |
| AI | Gemini proposals, red masks, crop blending, whole-room examples | Pole/camera geometry fixes, generic spaces, model registry, durable jobs and strict QA |
| Saving | Local IndexedDB and private JSON/files | Transactional cloud persistence, conflicts, revisions and recovery |
| Phone access | Paired Wi-Fi demo; user previously confirmed loading | Permanent HTTPS/cellular access, physical fullscreen checks, progressive tiles |
| Accounts/security | Local loopback operator separation | Auth, invitations, MFA, tenant isolation, audited roles and secure media delivery |
| Approval/publishing | Manual local variation saving | Exact-revision client approval, atomic release, rollback and visibility controls |
| Billing/operations | Written proposals and local AI ledger | Stripe sandbox/live setup, entitlements, backups, monitoring and support |

The USquare no-rug first viewpoint has a reported severe nadir pinch. Earlier statements that both views looked good were incomplete. It is blocked for client release pending repair or approved exclusion. Existing automated tests establish software behavior only; they do not certify realistic 360 imagery.

## Build milestones

Estimates below are planning ranges for one focused engineer plus photographer review. They exclude account access delays, legal review and unpredictable AI research. Allow roughly 8–12 working weeks for a controlled paid pilot if the quality gate is achievable; re-estimate after the first two milestones. These are not a delivery commitment or permission to incur a development fee.

| Milestone | Scope and deliverable | Dependencies / owner | Indicative effort | Exit evidence |
| --- | --- | --- | --- | --- |
| P0: quality and scope baseline | Diagnose original/parent/current USquare at poles; protected masks, camera placement rule; fix or reject faulty candidate; freeze launch scope | Engineer + photographer | 3–5 working days, research may extend | Both angles pass a recorded 360 sweep; no furniture at camera; preserve source hashes |
| P1: secure cloud foundation | Separate staging/production; auth/invites/MFA; tenant schema and RLS; private media; seed Room 101/USquare via migration tool | Owner provides accounts/access; engineer implements | 5–8 days | Tenant A cannot access B through APIs, storage or guessed IDs; restored login and backup smoke test |
| P2: complete original-tour workflow | Resumable upload, scene/orientation management, white-ring hotspot editor, durable saves, original release/rollback and public/private viewer | P1; photographer reviews graph | 6–10 days | A client uploads two photos, reconnects them, saves/reloads on another device, obtains review and published link |
| P3: operator AI and review | Generic room editing, sphere-attached brush, cross-view matching, model registry/comparison, budgeted queue, QA and client review | P0/P1/P2 contracts; approved experiment cap | 8–15 days | Close/reopen browser during job; no duplicate spending; reject failed geometry; approve exact candidate; no draft leakage |
| P4: mobile, brand and billing | Progressive tiles, iOS/Android tests, app/tour DNS/HTTPS, marketing links, Stripe sandbox and entitlements | P2/P3; owner pricing and business setup | 5–8 days | Cellular tour works with PC off; end-to-end checkout, access, failure, cancellation and rollback verified |
| P5: launch rehearsal and pilot | Security review, restore drill, performance/usage budgets, support runbooks, approved public demo and 3–5 invited clients | All preceding gates; owner signoff | 5–8 days plus pilot observation | Rehearsal passes, first billing reconciles, no open critical defects, owner accepts demo quality |

Cloud foundation can progress while quality experiments are evaluated. Do not present AI staging as ready just because account/hosting work is complete. Original-only pilots are an explicit alternate offer requiring owner agreement; do not quietly downgrade the three-design promise.

## First implementation slice

Start P0 with the actual USquare defect: compare source/initial staging/no-rug outputs, inspect down-facing cube face and camera footprint, then test one bounded correction. Preserve the failed result as a regression case locally. Do not spend on multiple models before agreeing a new per-experiment ceiling and reconciling unresolved charges.

While the image investigation proceeds, design the tenant/revision schema and a staging migration using synthetic images. First cloud demo should prove one operator and two separate client accounts, two viewpoints per client, upload completion, cloud save/reload and a read-only approved release. This gives us evidence for security and the full workflow before adding a broad dashboard.

## End-to-end user journeys to implement

**Photographer/operator:** create client and space -> capture/upload originals -> confirm orientation/nadir -> connect viewpoints -> approve photographed tour -> select object or brush an area -> enter prompt and shared reference -> choose model(s), resolution and budget -> generate -> inspect every angle and poles -> send client review -> publish approved version -> share link/embed.

**Client editor:** accept invitation -> sign in -> see only own spaces -> upload/replace photo or edit hotspot -> see cloud saving status -> preview draft -> request review. Old published tour stays live. Client cannot run AI by calling a hidden endpoint.

**Client approver:** open scoped review -> compare original and design -> comment at a camera position -> request changes or approve exact revision. Any later changed image, hotspot graph or material display setting invalidates that approval. Operator publishes deliberately.

**Visitor:** open stable HTTPS link/QR/embed without the photographer's PC -> see approved release and original/AI label -> rotate/zoom/walk on phone -> switch design without losing capture position -> enter/exit fullscreen. Private tours require authorization; public tours do not expose originals or drafts beyond the approved experience.

**Failure/recovery:** interrupted upload resumes; failed save stays visibly failed; duplicate job clicks do not duplicate reservations; unknown provider charge is reconciled; one failed viewpoint blocks complete-design publication; revoked user loses access; unpublished release is denied; backup restore recovers both photos and connections.

## Required acceptance matrix

| Gate | Concrete acceptance check | Evidence owner |
| --- | --- | --- |
| Image geometry | Full yaw sweep and pitch to both poles in each original and candidate; seam close-ups; no pinch/warp, furniture intersection or altered doorway | Photographer plus engineer |
| Cross-view consistency | Same intended object/layout/material across all related views; uncertain or hidden objects explicitly reviewed | Photographer |
| Tenant isolation | Two-client read/write tests on every table, media key, job, upload token, graph, invitation, release and export; revoked/stale sessions tested | Engineer/security review |
| Role enforcement | Client credentials fail paid AI, operator invite, cross-client search and publication endpoints | Engineer |
| Save integrity | Reload, second device, offline/reconnect, stale concurrent edit and storage/DB failure; no false Saved state | Engineer + client tester |
| Uploads | Large allowed panorama, malformed image, wrong ratio, excessive pixels, quota race, retry and abandoned multipart cleanup | Engineer |
| Hotspots | Add/move/delete, destination/arrival heading, both directions, duplicate space, replaced photo, broken link and AI version switch | Photographer + engineer |
| Jobs and cost | Double-click, worker restart, network timeout after dispatch, partial view success, provider failure, cancellation, cap race and unknown cost | Engineer |
| Approval and publish | Approval hash matches candidate/graph; concurrent changes rejected; transaction failure retains old release; no mixed-version assets; rollback works | Engineer + owner |
| Visibility | Public/unlisted/invite-only behavior, private media expiry, unpublish, cache purge, embed allowlist and signed URL leakage checks | Engineer |
| Mobile | Physical iPhone Safari and Android Chrome, portrait/landscape, cellular, fullscreen/manual rotate, touch, upload interruption and 20 scene transitions | Owner/device testers |
| Performance/accessibility | Record defined-network timing and bytes, memory/context loss, keyboard focus, scene alternatives, reduced motion and readable controls | Engineer |
| Billing | Test successful and failed renewals, delayed/duplicate webhooks, annual offer, cancellation, downgrade, refund and entitlement restoration | Engineer + owner |
| Recovery and operations | Restore DB plus objects in staging; validate hashes/graphs; alert delivery; revoke key; disable AI without taking tours down | Engineer + owner |
| Marketing and contract | Demo actually passes QA; price/limit/renewal/AI disclosure matches checkout; permissions and support/export policies approved | Owner |

No cross-tenant disclosure, lost acknowledged save, duplicate uncontrolled paid call, unapproved release, critical security issue or severe panorama geometry defect is acceptable at launch. New real-client cases may reveal limitations; keep the first cohort invitation-only with bounded service promises.

## Accounts, decisions and external dependencies

| Item | Proposed default | What the owner must supply/decide before live use |
| --- | --- | --- |
| Domain/marketing | Keep existing site and two subdomains | Registrar and website hosting/repository access; approve link/copy changes |
| Cloud | Supabase + Vercel + Trigger, US region where appropriate | Organization-owned accounts, payout/payment setup, approved region/budget; invite engineer rather than share passwords |
| Email | Branded transactional sender | Sender domain/contact, DNS authorization and support inbox |
| AI | Server-only OpenRouter key; operator-controlled comparison | Provider/data-processing terms and client permission, approved model allowlist and budget; reconcile $2.50 held usage |
| Review/publish | Client approves design; operator publishes | Named approver per client; explicit exception policy for photographer-owned samples |
| Service pricing | Revised Apartment $69 / Suite $149 / Venue $299 hypotheses; full three-apartment Suite $199 test, not active prices | Final tiers/caps, annual promotion, travel/maintenance/revision scope and cancellation terms |
| Billing/legal | Stripe-hosted onboarding and payments | Business/entity/tax details, bank and identity verification directly in Stripe; professional review as needed |
| Rights/privacy | Capture and AI processing rights, separate marketing consent | Client terms, retention/export/deletion policies, approved sample images |
| Devices/pilot | 3–5 invited clients | Test phones and nominated pilot clients; written demo acceptance |

None of these require sending SSNs, bank details or API keys in chat. Final account purchases and public changes must follow the owner's approved budget and reviewable configuration. A plan approval is not approval of an unlimited bill.

## Cost and commercial release discipline

Architecture recommends a $100–150 monthly operating allowance for an early production setup with small staging environment, plus actual AI, traffic/compute overages, existing marketing costs, domain renewal, taxes/payment fees and labor. Earlier $70–105 estimates were a leaner prototype baseline. These allowances are not guaranteed all-in bills. See the vendor anchors in the architecture and commercial calculations in the business plan.

For each paid design, track photography/preparation time, all generation attempts, correction and QA time, storage/traffic and support. Current approximately $0.49 two-view calls are model charges, not the service cost and not evidence every result is usable. Bill for approved scope, not failed experiments. Compare models by accepted-tour cost, not the cheapest first picture. Fund tests with explicit experiment limits; no new generation was run for this plan.

A launch website should explain original photography versus illustrative concepts, the three-at-signup limit, who edits AI, paid extras, initial capture scope, renewal/cancellation and privacy. Do not market perfect 360 AI staging or advanced 3D until demonstrated. Retain accepted legacy quotes when new pricing launches.

## Implementation tracking and GitHub

Use a small issue/PR per milestone slice, with links back to acceptance rows and verification artifacts. Each PR includes the problem, behavior, checks and limitations. Keep schema/storage/locking changes coordinated with the integration owner. Protect the release branch with required checks; deploy previews from PRs with synthetic fixtures and separate secrets. Merge/release is a distinct step from pushing a feature branch.

Before migration, export current local originals, accepted masters, asset hashes, viewpoint/graph metadata and provenance. Keep the local copy. Import through a one-time authenticated job that verifies counts/hashes and does not expose private fixtures in a build. Do not migrate JSON ledger files as authoritative payment state without reconciliation. Link old experiment IDs to new UUIDs in migration records.

Maintain a release checklist, model evaluation register, spend report and incident/restore runbook. Update verification notes when a user finds a missed defect; never treat a previous passing screenshot as permanent certification. Launch review includes owner signoff and a tested rollback. No live website or account configuration was changed by this planning revision.

## Apartment business scope revision — October 18

The [current business strategy](BUSINESS_PRICING_AND_UPDATES.md) replaces the old one-room/six-view limit with a full two-bedroom/two-bathroom apartment at $69/month, up to 18 original positions and three apartment-wide signup concepts (up to 54 changed-view outputs before retries). Larger Suite/venue limits, exact annual promotion and commitment terms remain subject to scope/cost validation. Runtime/security/quality gates remain unchanged. Store entitlement coverage from the accepted quote; never hard-code the superseded six-view designated-room rule.

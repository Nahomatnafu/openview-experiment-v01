# OpenView production architecture

> Owner decision, October 18, 2026: the hosted application is **OpenView the Platform**, under openviewhomes.com. **Supabase Auth** and **Stripe** are selected. The owner agreed to the remaining business direction; see [the decision record](OWNER_DECISIONS_PENDING.md) and [current business summary](BUSINESS_PRICING_AND_UPDATES_SUMMARY.md) for the revised Apartment offer. Approved direction does not mean a feature is deployed or a security/quality test has passed.

> October 18 follow-up: the reported first-view bed/floor pinch has been locally repaired in **Modern bedroom · repaired bed and floor** and checked in the 360 viewer. See [repair verification](USQUARE_NADIR_REPAIR_VERIFICATION.md). References below to the defective no-rug image describe the earlier variant; the broader P0 quality gate and photographer approval remain open. Claude’s first implementation assignment is the separate P1 foundation described in [the handoff](CLAUDE_CODE_HANDOFF.md).

Updated October 18, 2026. Draft implementation specification, not a production-readiness claim. Integration owner: Codex; branch codex/production-completion-plan. This revision supersedes the October 16 architecture and subsequent prototype notes where they conflict.

Start with [the plain-English summary](PRODUCTION_ARCHITECTURE_SUMMARY.md). Delivery milestones and release gates are in [the completion plan](PRODUCTION_LAUNCH_PLAN.md). Commercial proposals remain in [business pricing](BUSINESS_PRICING_AND_UPDATES.md). No vendor accounts, DNS, live prices or production resources were changed by this planning task.

## 1. Product and launch boundary

OpenView is a managed photography and virtual-tour service: one client account owns venues and spaces; a space has photographed viewpoints, an original tour and separately labeled AI design variations. Clients upload/replace photos and edit hotspots. OpenView operators run AI, review quality and publish. Client feedback and approval are recorded before new designs go live. Three variations are included at signup and hosted while subscribed; this does not refresh monthly. Extra variations require an accepted quote.

Launch with connected photographic tours, reliable client authoring, operator-controlled AI drafts, approvals, publish/rollback, branded links/embeds, mobile viewing, billing and support. Do not promise universal room redesign, exact 3D reconstruction or instant generation. Floor plans, guided video and reconstructed 3D are later milestones, not launch dependencies.

## 2. Evidence and known failures

Existing local code provides upload-first panorama viewing, IndexedDB persistence, connection editing, the supplied white Kuula-style ring, red paint/erase selections, Gemini object proposals, crop-based compositing, operator AI jobs, saved variations and a temporary paired phone viewer. These are separate prototypes, not one production account system. The paid editor is Room 101-specific; USquare is a private catalog experiment. Local files, JSON budgets and pairing codes must not become the cloud architecture.

Original captures are 11904 x 5952. Recent whole-room Gemini outputs are 4800 x 2400; older experiments differ. Some masked edits preserve full-resolution source pixels, but whole-room generations do not. A 2:1 shape is necessary for these full panoramas, not proof that generated content maps correctly onto a sphere.

The user reported a severe bed pinch at the USquare first capture's nadir on October 18. The prior review confirmed rug removal but missed this; it does not establish production geometry quality. That generated viewpoint is not client-ready. The leading hypothesis is generated bed content reaching the bottom pole, where all horizontal positions converge to one viewing direction. Other possible contributors include a source cleanup defect, projection metadata, crop/resampling or viewer configuration. Do not attribute the defect to Photoshop without comparison. No corrective generation was performed in this planning task.

## 3. Panorama quality: first release blocker

### Diagnose and prevent the nadir failure

1. Inspect the untouched submitted capture, first staged version, rug-removal version and untrimmed provider response at identical yaw, pitch and field of view. Render each in an independent cubemap preview as well as Pannellum. Inspect downwards, upwards and across the longitude seam, not only the flat image.
2. Verify full versus partial panorama metadata, the 2:1 image window, row extraction, orientation, interpolation, color profile and source hashes. Compare the bottom pole of the original before concluding the generation caused it.
3. Create a downward-facing perspective/cube-face diagnostic. The nadir is the bottom viewing direction, so object detail spanning the entire bottom row cannot represent independent physical points. Correct in a projection with usable local geometry, then reproject; repeatedly repainting a flat stretched strip is insufficient.
4. Preserve a valid original floor/nadir region for edits that do not affect it. Keep seams, ceiling, doors, windows and unselected furniture protected by default. A protected floor cannot simply be pasted over furniture; if the proposed furniture overlaps it, revise the layout or explicitly solve the geometry and occlusion.
5. Record camera locations and a measured placement exclusion footprint. A staged solid object must not occupy the camera position or make the walkthrough pass through furniture. For each capture, review furniture clearance at the camera and along navigation routes. A panorama angular mask alone is not a metric floor plan.
6. If the desired bed placement conflicts with a camera location, move the design, recapture from a free location, or keep that view original/exclude it explicitly from the concept. Do not quietly mix versions or hide the defect by restricting vertical look. Perspective editing is an experiment to validate, not a guarantee of a repair.

Use overlapping perspective crops for ordinary objects and explicit upward/downward projections near poles. Composite approved masks back into immutable source revisions with seam-aware sampling, occlusion protection and shadow regions. Record projection parameters. Compare view directions at seams after compositing and after tiling. Pannellum supports [cube maps](https://pannellum.org/documentation/examples/cube-map/) and [multiresolution delivery](https://pannellum.org/documentation/examples/multiresolution/); those formats do not repair bad generated geometry by themselves.

### Acceptance evidence for every AI version

Review all viewpoints in the actual 360 viewer: level sweep, ceiling, floor, pole close-ups, wrap seam, object boundaries, contact shadows, mirror/window reflections, doors and walk paths. Compare originals at matching camera settings. Check furniture identity, layout, colors and art across every connected angle. Reject any visible pinch, duplicated/missing object, floating furniture, impossible camera occupancy or altered structural opening.

Automate dimensions, file integrity, seam/pole anomaly flags, source/mask validity, protected-region pixel differences for masked composites, and missing-view checks. Treat anomaly models as triage, not approval. Save reviewer, time, asset hashes and findings. Any subsequent pixel or graph change invalidates relevant approvals. A failed view blocks the version; an intentionally excluded viewpoint requires a new coherent graph and explicit approval.

Capture checklist: level tripod, adequate light/overlap, accurate camera labels and height, walkable camera positions, extra angle where furniture might be staged, optional measured floor sketch, preserved camera originals and a separate Photoshop-cleaned revision. For nadir cleanup, keep a source/reference patch where possible. Do not overwrite capture truth.

## 4. Hosting and website integration

Keep openviewhomes.com for marketing, app.openviewhomes.com for accounts/Studio and tours.openviewhomes.com for approved tours. No separate domain purchase is needed. These subdomains are proposed, not configured. Confirm registrar/DNS owner, existing website repository/host and deployment access before implementation. The live marketing site could not be retrieved by the research tool on October 18; earlier observations of its price text are historical and must be rechecked before editing.

Use the existing React/Next code as the starting point, migrate from static-only export to a server-capable Studio deployment, and retain the engine adapter. Public tours remain read-only. Initial recommendation: Vercel hosting, Supabase Auth/Postgres/private Storage and Trigger.dev background processing. One backend and one job system are sufficient initially. Keep image transformations and AI out of request-duration-bound web handlers. Cloudinary is optional later, not a second required storage service.

Proposed topology:

~~~mermaid
flowchart LR
  M[openviewhomes.com] --> A[app.openviewhomes.com: Studio]
  M --> V[tours.openviewhomes.com: approved viewer]
  A --> S[Authenticated application API]
  S --> D[Supabase Auth and Postgres]
  S --> Q[Durable job queue]
  Q --> W[Image and AI workers]
  W --> O[OpenRouter adapters]
  W --> B[Private originals, drafts and tile storage]
  V --> G[Release and media access gateway]
  G --> D
  G --> B
  P[Stripe webhooks] --> S
~~~

Marketing integration: add Client login, approved demo gallery, quote form, privacy/terms and purchase or accepted-quote entry. Preserve existing SEO paths and accepted customer agreements. Embed only approved releases; lazy-load the viewer with poster and open-fullscreen link. Set explicit allowed frame ancestors for approved embedding domains, use exact-origin postMessage if needed, and do not pass Studio session tokens in embed URLs. Private tours should open top-level authenticated pages initially because third-party cookie restrictions complicate embeds.

DNS/TLS steps: prove domain ownership, preserve existing MX/email records, create only approved app/tour records, configure automatic HTTPS, exact auth redirects and custom email domain SPF/DKIM/DMARC, test staging first, then add marketing links. Use host-scoped secure session cookies, explicit origins and no wildcard credentialed CORS. Verify links from outside the home Wi-Fi with the workstation off. No localhost URLs or expiring pairing codes in client delivery.

## 5. Accounts, roles and tenant isolation

For v1, one paying client account is one tenant. A tenant owns multiple venues, spaces and users. OpenView's internal operator access is a separate, audited control-plane role, not a client-editable membership field. A user may belong to multiple clients through explicit invitations. Use one production Supabase project with row-level isolation; stage in a separate project without real client data by default.

Invite-only onboarding for the first cohort. Verified email/password login and password reset through Supabase Auth; optional Google sign-in later. Configure production transactional email and delivery monitoring. Invitations are single-use, expiring, tenant/role/email scoped; membership is granted only after authenticated acceptance. Require MFA for OpenView operators/admins, offer it to client owners, reauthenticate for sensitive actions, and revoke sessions on removal or account compromise. Recovery procedures must not bypass tenant checks. Implement server-validated sessions following [Supabase SSR guidance](https://supabase.com/docs/guides/auth/server-side/nextjs), not trust in browser user objects.

| Role | Allowed actions | Denied by default |
| --- | --- | --- |
| OpenView admin | Tenant provisioning, operator access, billing configuration, emergency unpublish | Unlogged cross-client changes |
| Assigned operator | Capture import, hotspots, masks, AI jobs, QA, publish/rollback | Spending beyond assigned cap |
| Client owner | Own billing, invitations within allowed roles, images/hotspots, review/approval | Operator role grants, AI API calls, publishing unreviewed changes |
| Client editor | Own assigned spaces: photo/hotspot drafts and review requests | Billing, invitations, AI generation and release activation |
| Client reviewer | Own preview, comments, explicit approve/request changes | Image/graph writes, AI, publishing |
| Visitor | Approved release under its visibility rules | Drafts, raw masters, prompts, account data |

Every tenant-owned row and object has server-derived tenant scope. Use composite foreign keys/constraints to prevent cross-tenant or cross-space links even when IDs are guessed. Enforce permissions in API and database/storage RLS; tests use at least two tenants, including jobs, uploads, exports, invitations, releases and signed URLs. Service credentials bypass ordinary policies, so restrict them to narrow server/worker operations with explicit scope validation. See [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security).

Security baseline: rate-limit auth, invites, uploads, previews and paid jobs; CSRF/origin checks for cookie-authenticated mutations; CSP and text-only user labels; no arbitrary uploaded HTML/SVG; validate URLs and forbid arbitrary server-side remote fetches; defend against SSRF and decompression bombs. Never log secrets, signed URLs, raw images or full private prompts by default. Rotate provider keys and audit administrative access. Stored emails, client records and property photos require scoped exports/deletion and a published privacy policy. Confirm AI provider processing/retention policies before sending client media; restrict provider routing to approved processors. Client consent to AI processing is distinct from permission to publish a design.

## 6. Data model and durable save behavior

| Entity | Required relationship or invariant |
| --- | --- |
| Tenant / membership / invitation | Tenant-scoped role, active status, unique membership, invitation expiry |
| Venue / space | Tenant ownership, metadata, revision counter, original version, published-release pointer |
| Viewpoint / capture revision | Stable capture-position identity; immutable photo revisions, orientation and optional surveyed pose |
| Asset | Tenant, immutable object key/hash, bytes/dimensions, purpose, parentage, color profile, status, retention |
| Graph revision / connection | Space-scoped endpoints, yaw/pitch, arrival heading/FOV, style, label, unique edge ID |
| Variation / view mapping | Kind original/AI, parent revision, one asset per intended viewpoint, pinned graph revision |
| Object / observation | Stable room identity; per-capture mask, source hash, visibility and match confidence |
| Edit / candidate / QA | Prompt, reference assets, selection scope, model settings, source hashes, per-view results |
| Job / attempt / budget entry | Durable state, idempotency key, lease, provider ID, reservations and actual costs |
| Approval / release | Exact candidate and graph hashes, reviewer, immutable manifest, visibility, publication history |
| Billing / entitlement | Stripe IDs, paid-through state, plan limits, one-time signup designs and purchased extras |
| Audit / export / deletion | Actor and scope, job status, access expiry, retention and evidence |

Engine-independent application coordinates are yaw [-180,180), pitch [-90,90], degrees; Pannellum objects stay in the viewer adapter. A connection targets a viewpoint, not a photo URL. Return links are separate and store arrival orientation. Original and AI variants normally share a reviewed graph; overrides are explicit and release-pinned.

Autosave drafts to the server with expected revision and transactional writes. Show Saving, Saved at time, Failed with retry, or Conflict; an optimistic UI is not a successful save. Restore a safe local draft after network failure, but never overwrite a newer server edit silently. Reload/export after browser storage is cleared must recover the cloud version. Local drafts are tenant/user namespaced and cleared on sign-out; no private media offline cache at launch.

Replace photo creates a revision; same-position replacement needs alignment review, different-position capture becomes a new viewpoint. Invalidate masks, matching, derived concepts and approvals tied to the old image. Do not inherit hotspot angles onto a differently oriented image without review. Clone-space remaps IDs/edges and creates independent draft history; clone-variation forks its parent and graph. Shared immutable objects remain retained while referenced by any version, release or backup policy.

## 7. Upload, storage, image quality and backups

Use direct signed, resumable uploads to a private quarantine location. V1 accepts decoded JPEG/PNG/WebP only, initially capped at 50 MB and 80 megapixels per image; raise limits through measured worker capacity, not silently. Batch count is limited by plan/quota with a visible remaining allowance. Reserve quota before upload, bind upload IDs to tenant/user, verify actual size/type/dimensions/hash on completion, and make completion idempotent. Wrong ratios, partial panoramas, malformed files and duplicate uploads get clear handling. Never stretch an ordinary photo into a 360 image. Preserve supported partial-panorama metadata or reject it explicitly in v1. Expire abandoned upload sessions and orphaned quarantine objects. [Supabase resumable uploads](https://supabase.com/docs/guides/storage/uploads/resumable-uploads).

Keep original bytes private. Strip sensitive EXIF/GPS from public derivatives while retaining capture provenance privately as needed. Normalize derivatives to sRGB; review color shift against the originals. Keep full-resolution lossless accepted composites and native AI results; label effective generated resolution. No repeated lossy generational edits and no claim that upscaling restores 12K detail.

| Asset tier | Purpose and initial policy |
| --- | --- |
| Original capture | Unmodified master and checksum; never the default browser download |
| Cleaned source | Separate Photoshop/stitch/nadir correction revision with provenance |
| Thumbnail / analysis | Small UI preview; 2560 x 1280 overview only where sufficient |
| Editor detail | High-resolution perspective crops from the master, not just the overview |
| Review panorama | Approximately 4096 x 2048, content-dependent quality and byte budget |
| Delivery tiles | Versioned multiresolution cubemap pyramid, 512-pixel tiles initially; bounded cache/concurrency |
| AI master / masks | Native output plus source-resolution composite when applicable; edits retain source hash |

Prior Room 101 measurements: 4096 x 2048 JPEG quality 93 was 1.83/1.56 MB; quality 88 was 1.36/1.16 MB; 7680 x 3840 quality 90 was 4.11/3.48 MB. These are examples, not fixed requirements for every photo. Select delivery quality by native-resolution visual comparison and real-phone testing. Serve low-resolution first, load only visible detail and conservatively prefetch neighboring scenes; evict old GPU textures. Validate seam, pole and alignment after tiling.

Private buckets store originals, drafts and delivery assets. A release gateway resolves authorized assets: public/unlisted release manifests expose only approved derivatives; private releases require current authorization. Protect private media with short-lived scoped URLs or a same-origin gateway, isolated caches and a bounded revocation window. Suggested private URL lifetime 5 minutes; test revocation no later than expiry. Never put private masters behind permanent public links. Publicly downloaded copies cannot be recalled; communicate that before publishing. Suspension/unpublish must purge relevant caches and deny fresh authorization, not merely hide a card.

Supabase database backups do not contain stored image objects. Maintain an encrypted independent media backup plus metadata snapshots and hash manifests; test restoring both. Proposed operational targets: RPO 24 hours, RTO one business day, not a contractual SLA. [Supabase backup scope](https://supabase.com/docs/guides/platform/backups).

Proposed retention, subject to final terms: approved masters while subscribed; rejected/intermediate jobs 30 days unless needed for a dispute; on termination, 30-day export window and archive up to 90 days before notified deletion. Database and object deletion jobs must honor active references/legal holds and document backup expiry; do not promise instant erasure from immutable backups. Alerts cover backup failure and quota exhaustion.

## 8. Editing UI and client workflow

One Studio replaces the fragmented demos. Navigation: Clients (operators only), Spaces, Tours, Review, Jobs/Costs (operators), Account/Billing. Space header always shows client, capture/version, draft versus live status and save state. Main workspace: large panorama, viewpoint strip, collapsible inspector, undo/redo and explicit preview/publish actions. Keep the supplied white ring CSS, generous touch targets and keyboard access.

Photo flow: drag/drop or phone file picker, multi-file queue, resumable progress, errors per file, scene names/order/orientation and replace versus add choices. Uploading cannot change a published tour. Hotspot flow: select destination, tap/place/drag marker, adjust source and arrival heading, style/label, preview transition, save draft. Validate deleted endpoints and offer deliberate two-way links. Variations show graph compatibility warnings when geometry changes.

Operator AI flow: choose current original or explicit parent version; brush/select object; protect areas; inspect matching selections in each angle; enter prompt and exclusions in a text box; optionally choose a shared design reference. Show model, resolution, views, expected cost range and spending ceiling before Generate. Provide quick actions for recolor, remove, replace and stage without hiding the actual prompt. Confirming a model's guessed object identity remains a human step.

During work show Queued, Preparing, Generating view 1 of N, Checking, Ready for review or Failed. Save jobs independently of browser sessions; leaving the page is safe. Do not claim realtime generation: interaction and selection are immediate, generation is asynchronous. Allow cancel of queued work and explain that already dispatched calls may still be billed. Errors offer safe retry of a failed step and never appear as success.

Review layout: synchronized original/candidate camera angles, per-view and whole-tour checks, model tabs/cards, before/after slider, visible AI concept label, cost and known issues. Preserve alternatives without overwriting the accepted parent. The operator marks technical QA complete, sends the client a scoped review link, and receives approve/request changes. The client sees design outcomes, not provider credentials or internal margin data. Plain-text comments are anchored to viewpoint and camera direction.

Mobile Studio supports uploads, replacing photos, hotspot placement/adjustment, review and approvals with bottom sheets and 44px minimum controls. Start detailed AI masking on desktop; support phone operation later only after usability testing. Mobile viewer uses almost the whole screen, touch/pinch, position strip, original/design toggle and reachable fullscreen exit. Canvas dragging must not steal form interactions.

## 9. AI architecture, multi-model comparison and costs

Keep adapters for detection, segmentation, image editing and optional registration. Gemini analysis produces proposals; it is not a verified object registry. SAM-style segmentation may assist masks later. Repeated identical chairs and occluded objects need ambiguity labels. Shared object identity does not imply shared pixel coordinates across cameras.

Use the existing Nano Banana Pro route as a baseline, not a quality-certified production winner. Compare three editing options initially: Google Nano Banana Pro; an available newer Nano Banana route; an OpenAI image-editing route. An independent FLUX alternative can follow if the newer Google route is unavailable. Do not claim a model is supported until its actual endpoint, limits, data policy and a bounded test pass. Claude/text analysis is not an image-generation substitute.

Model registry records provider/endpoint ID, input/output modes, masks versus prompt guidance, references, aspect/resolution constraints, pricing units, capability-check time, timeout behavior and permitted data processors. Detect deprecated/unavailable models and mark them unavailable; no silent provider/model fallback. OpenRouter exposes model and endpoint capabilities; its public popularity ranking is not a quality benchmark. [Model catalog](https://openrouter.ai/docs/api/api-reference/images/list-image-models), [image-model collection](https://openrouter.ai/collections/image-models/).

A comparison uses identical source revisions, prompt intent, reference design, masks and evaluation views; record native size and quality settings. Group candidates under one experiment and charge each attempted model separately. Evaluate rug removal, protected-chair table recolor, wall art, object replacement and furniture placement near a camera on both pilot spaces. Expand to additional consented rooms before general claims. Score poles/seams, structure, object boundaries, cross-view identity, human correction time, latency and cost per accepted complete variation. A beautiful front view cannot compensate for invalid geometry.

Use database jobs and transactional reservations, replacing the JSON pilot budget. State machine: draft -> validated -> reserved -> queued -> running -> checking -> review-ready; failure/cancel/reconcile-required are explicit states. Each view/attempt has its own record. Snapshot source revisions at dispatch. Persist output before marking completion; QA/save actions are idempotent. Concurrent workers use leases and fencing so an old worker cannot overwrite a newer result. Recheck operator authorization before dispatch. Removing permissions stops queued work and blocks publication.

Budget layers: provider key cap, global daily/monthly cap, tenant project allocation, per-experiment and per-job ceilings, concurrency limits and an emergency stop. Reserve worst-case authorized cost for all selected models/views before dispatch. Reconcile provider usage on completion. Unknown timeout charges remain reserved; do not automatically resend a potentially billed image request. Automatic retries are allowed only for safe non-paid steps or verified provider-idempotent calls. Alert at proposed 50/80/100 percent thresholds; reaching a cap pauses new AI, not clients' existing tours.

Ledger stores estimated/reserved/actual USD, pricing snapshot, provider request ID, model/version, actor, tenant, view, attempt, duration and outcome. Track credit purchase fees, taxes, image-processing costs and labor separately. Cost per accepted variation includes rejected attempts and corrections. Dashboard shows pending liabilities, remaining budget, view/model totals and margins; export CSV. Client design allowance is a service entitlement, not the provider token balance.

Local pilot evidence: USquare staging cost $0.491124 and rug removal $0.486272 for two views each. Confirmed total pilot spend is $3.348767 with $2.50 previously reserved for unresolved calls. These examples do not price all jobs or prove production quality. Reconcile held charges before funding broader experiments. OpenRouter's response usage cost is the charge record to reconcile, rather than comparing unlike token/image price units. [OpenRouter cost guidance](https://openrouter.ai/blog/insights/image-generation-models-compared/).

## 10. Approval, release and sharing

A candidate starts private. Proposed sequence: operator technical QA -> client review -> client approval of the exact revision -> operator publish -> immutable release. A client can request publication of ordinary photo/hotspot changes too; at launch the operator activates all releases. Approval is not publication, and saved is not live. Record rejection reasons and allow a new revision.

Before publish, transactionally check tenant/role, exact approved asset and graph revision, complete viewpoint mapping, processing/QA states, billing entitlement and approved visibility. If anything changed after approval, require review again. Build a complete immutable manifest first; only then atomically replace the live pointer using the expected previous release. Repeated clicks return the same result. Partial AI outputs never leak into a live version. Keep old release pinned for existing loads; refresh adopts the new release coherently. Rollback restores the previous manifest and records actor/reason.

Visibility choices: public, unlisted (anyone with the link), or authenticated invite-only. Password/share-token modes can follow after secure design; an unguessable link is not equivalent to private tenant membership. Public views expose no source prompts, internal jobs or other spaces. AI concepts are labeled during navigation and embeds, with original comparison available. Share QR codes and stable per-tour URLs; revoke or change visibility without changing the tour ID. Log publication and access changes, not sensitive visitor browsing detail.

## 11. Phones, performance and accessibility

Ship a responsive HTTPS web app first, with optional installable PWA shell later; no app-store account required for launch. Do not cache private photos or session pages for offline use at first. A PWA does not guarantee fullscreen/orientation support. Attempt native fullscreen/landscape only on a user action; always provide CSS immersive mode, manual-rotation guidance and an exit. Test iPhone Safari and Android Chrome separately. [Orientation API limitations](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock).

Physical-device matrix: one recent and one older/midrange iPhone/Android class where available, portrait/landscape, orientation lock on/off, browser/fullscreen, embedded/top-level, cellular and Wi-Fi. Exercise touch rotation, pinch, safe-area/notch, keyboard when typing, interrupted upload, background/resume, login expiry, weak network and 20 consecutive scene transitions. No blank/black viewport, collapsed height, stretch, trapped fullscreen or GPU crash may remain. The prior simulator fullscreen scaling issue is still open until this evidence exists.

Proposed measured targets: usable initial scene within 3 seconds at p75 on a defined 10 Mbps/100ms test network; immediate feedback to controls; previews/visible tiles approximately 3 MB or less before first interaction where quality permits. Record device, bandwidth, cache state and sample count. These are engineering targets, not advertised promises. Use texture budget/cache eviction and WebGL context-loss recovery; show a fallback poster and retry if rendering fails.

Keyboard and screen-reader controls need descriptive labels and visible focus; the 360 canvas has an accessible scene list and connection alternatives. Offer reduced motion, large tap targets and non-color-only selection status. No auto-rotation of content by default. Include focus return after dialogs/fullscreen and reliable touch hit testing.

## 12. Billing, operations and go-live

Use Stripe Checkout, Billing and Customer Portal for OpenView selling its own service; no marketplace/Connect layer. A subscription belongs to the tenant's billing account. Webhooks verify signatures, deduplicate IDs and reconcile current state to tolerate delayed/out-of-order events. Only verified billing state grants entitlements; success-page redirects do not. Maintain an audited override for contracted pilots. Sandbox covers paid/failed renewal, cancellation, expiry, refunds, annual promotion, webhook replay and recovery. [Stripe subscription events](https://docs.stripe.com/billing/subscriptions/webhooks).

One-time signup-design grants use a unique contract/space entitlement key; renewal or resubscription cannot mint three more automatically. Debit a design when an agreed design is accepted, not for every failed technical attempt. Revision allowance and paid extra work follow the approved quote. Keep payment state separate from generation costs and publication approval.

Proposed policy remains seven-day failed-payment grace, then suspend public delivery; preserve paid-through access for scheduled annual cancellation. Notify the owner and retain export/archive according to final terms. No unapproved automatic early-cancellation charge. Pricing, commitment, renewal and retention need owner approval before live products or website copy change. SSNs, EINs and card numbers go directly to Stripe, never into OpenView or Git.

Operational baseline: private repository, reviewed pull requests, protected release branch, CI build/typecheck/lint/tests, tenant-policy tests, secret scanning and dependency review. Separate staging/production keys, databases, storage and webhook destinations; migration dry runs and backward-compatible rollout. Keep provider calls mocked in ordinary CI; explicit spend-limited benchmark runs are separate. No private property photos in Git or test artifacts.

Monitor job failures and queue age, actual/reserved AI spend, authentication abuse, storage/egress, tour errors, save failures, billing lag, expired certificates and backup integrity. Assign support/on-call owner and incident runbook: pause paid work, revoke exposed credentials, scope affected tenants, restore/revert, notify appropriately. Rehearse restore and rollback before the first paid client. Feature flags must support disabling AI while continuing approved tour hosting.

Supabase-first storage is recommended. Current vendor anchors checked October 18: Supabase Pro from $25/month, additional project compute from $10/month; Vercel Pro $20/month; Trigger Hobby $10/month with usage-based compute; optional Cloudinary Plus $99/month on monthly billing. Supabase includes 100 GB storage and 250 GB each cached/uncached egress allowances; published overages are $0.0213/GB storage, $0.03/GB cached and $0.09/GB uncached egress. Confirm exact account billing before procurement. [Supabase](https://supabase.com/pricing), [Vercel](https://vercel.com/pricing), [Trigger](https://trigger.dev/pricing), [Cloudinary](https://cloudinary.com/pricing).

Budget approximately $100–150/month for an early production setup including a small separate staging database, email, monitoring, independent backups and contingency; this is our allowance, not a fixed vendor quote. Add AI, traffic/compute overages, existing marketing hosting, domain renewal at the actual registrar rate, taxes, payment fees, capture/edit labor and development cost. Initial base vendors plus a second small database total approximately $65/month before the allowance. Cloudinary would add cost and would not replace Supabase Auth/database.

Capacity planning uses measured masters/tiles and visits: storage = original + accepted masters + derivatives + masks + retained drafts, multiplied by viewpoints and variations; backup is additional. Egress = visits times actual delivered bytes, including traversal and re-downloads. Example only: 100 GB extra storage is about $2.13/month; 100 GB extra cached egress about $3, uncached about $9. Do not confuse total tile-pyramid bytes with bytes every visitor downloads.

Later roadmap: supplied measured floor-plan images and viewpoint pins; reviewed vector plans; richer information/media hotspots and guided routes; then genuine 3D/dollhouse/free-camera animations from appropriate dense calibrated imagery, depth or LiDAR. Two photographs and a generative model are not a verified metric model.

## October 18 commercial research addendum

Read [the quick commercial summary](COMMERCIAL_LAUNCH_SUMMARY.md), [authentication and billing decision](AUTH_BILLING_SECURITY_RESEARCH.md), [sharing/embed/QR specification](SHARING_EMBEDS_QR_PLAN.md) and [competitor/site review](COMPETITOR_PRICING_AND_WEBSITE_REVIEW.md). These add current pricing evidence and proposed implementation details. Supabase Auth remains the recommended baseline; Clerk is an evaluated alternative, not an applied contract change. Existing managed tiers remain proposals, and an additional original-tour option is proposed for approval. No live price, DNS, payment or account changes were made.

## Apartment business scope revision — October 18

The [current business strategy](BUSINESS_PRICING_AND_UPDATES.md) replaces the old one-room/six-view limit with a full two-bedroom/two-bathroom apartment at $69/month, up to 18 original positions and three apartment-wide signup concepts (up to 54 changed-view outputs before retries). Larger Suite/venue limits, exact annual promotion and commitment terms remain subject to scope/cost validation. Runtime/security/quality gates remain unchanged. Store entitlement coverage from the accepted quote; never hard-code the superseded six-view designated-room rule.

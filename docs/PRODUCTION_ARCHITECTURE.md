# OpenView production architecture and launch plan

Updated October 16, 2026. Integration owner: Codex. Working branch: codex/room101-ai-editor.

OpenView will sell photographed virtual tours and optional AI design variations of the same physical space. Keep openviewhomes.com as the public marketing site. Build Studio at app.openviewhomes.com and a read-only tour experience at tours.openviewhomes.com. These domains are proposed, not provisioned.

The first release serves photographers and venue clients. Clients may upload or replace photos and edit hotspots. Only OpenView operators may run AI or create AI design variations. Each subscription includes three variations created at signup, hosted while the subscription remains active. Additional variations are paid work. This is not three new variations every month.

## Current foundation

The existing independent OpenView repository contains a static Next.js application, Pannellum adapter and floor-ring/wall-circle CSS, panorama import, and transactional Dexie persistence. Its Walkthrough ID is a fixed singleton; photos are attached directly to scene IDs. It has no cloud accounts, tenant isolation, subscriptions or AI backend. Retain the viewer and interaction work, but migrate the ownership model before adding production features.

The Room 101 experiments are full-panorama generative edits. Originals are 11904 × 5952; comparison copies are 2560 × 1280; generated variants are 1774 × 887. They demonstrate the concept but also show texture and geometry drift. Do not equate a generated 2:1 image with a geometrically faithful panorama, or upscaled output with recovered original detail.

The public website currently advertises photography from $125 per property, hosting, up to ten panoramas and delivery within 24 hours. Replace this only after approving the bundled, size-based subscription proposal in BUSINESS_PRICING_AND_UPDATES.md. Keep AI design turnaround separate from the original-tour delivery promise.

## Product hierarchy

Organization and membership → client → property or venue → space → viewpoints.

A space owns a graph of viewpoints and connections. It also owns versions: Original, White chairs, Wedding, Conference, Reception and so on. Each version maps every viewpoint to an immutable panorama asset revision. The same physical Room 101 should remain one space with multiple design versions. A duplicate space is a separate operation that receives new IDs and independent editing history.

An AI version can be displayed as its own card under the client without pretending it is another captured room. Its published viewer always shows an AI concept label and offers access to the original capture.

Maintain these distinctions:

- Original master: immutable photographic file with checksum and capture metadata.
- Current photographed tour: approved original or replacement captures, with revision history.
- Design version: an original-based or explicitly parented edit, with prompts, references and provenance.
- Template: reusable instructions, selected object roles and design assets; applying it creates a new draft, not a silently overwritten tour.
- Published release: immutable snapshot of assets, graph and display settings. Draft changes do not alter the live tour until published.

## Production stack

| Component | Initial choice | Responsibility |
| --- | --- | --- |
| Studio | Existing Next.js and React app on Vercel | Authenticated editing, client management, approvals |
| Viewer | Existing Pannellum adapter and CSS | Panoramas, connections, camera state, spherical overlays |
| Metadata and auth | Supabase Postgres and Auth | Organizations, memberships, revisions, permissions |
| Media | Private Supabase Storage initially | Originals, masks, references, derivatives, versioned tiles |
| Background work | Trigger.dev tasks, with durable job records in Postgres | Image processing, AI calls, quality checks and retries |
| AI routing | Server-only OpenRouter adapter plus optional provider-specific adapters | Capability checks, generation, analysis, accounting |
| Billing | Stripe Checkout, Billing and Customer Portal | Bundled subscriptions, optional extra work, invoices and cancellation |
| Operations | Structured logs, error tracking, metrics and scheduled backups | Failures, spend, usage, recovery evidence |

Use one application backend with separate media workers; avoid introducing a fleet of services for the first clients. The current static export cannot host authenticated APIs. Move Studio to server deployment as a deliberate migration; keep the public tour renderer read-only.

Supabase supports database and storage row-level access policies. Service credentials bypass those protections and must stay in trusted server code. [Database policies](https://supabase.com/docs/guides/database/postgres/row-level-security), [storage policies](https://supabase.com/docs/guides/storage/security/access-control).

Long image jobs should not depend on an open browser or a single web request. Trigger.dev is the proposed durable execution layer; keep domain job state in the database so the app remains portable. [Task documentation](https://trigger.dev/docs/introduction).

Generate thumbnail, preview and multiresolution derivatives from the master. Pannellum supports multiresolution panoramas, allowing the viewer to load detail progressively rather than downloading a 20 MB master at every stop. [Pannellum example](https://pannellum.org/documentation/examples/multiresolution/).

## Data contracts and invariants

| Entity | Essential fields and constraints |
| --- | --- |
| Organization, membership | Tenant ID, user ID, role, client scope; enforce on server and database |
| Client and venue | Organization ownership; billing customer mapping belongs to client account |
| Space | Venue ID, title, original version, published release, revision |
| Viewpoint | Stable ID, space ID, capture position label, initial camera, optional surveyed pose |
| Connection | From/to viewpoint IDs, source yaw/pitch, arrival yaw/pitch/FOV, marker style |
| Version | Space ID, parent version, kind, draft/review/approved state, display label |
| Version panorama | Version ID + viewpoint ID unique; asset revision, alignment status, QA result |
| Graph revision | Snapshot of connections; version pins a revision, with explicit overrides when necessary |
| Asset | Tenant, immutable object key, hash, dimensions, bytes, purpose, parent assets, retention |
| Room object | Stable semantic ID, category, user label, confidence and verification |
| Object observation | Object ID, viewpoint, source asset revision, mask, bounding box, visibility and evidence |
| Edit operation | Target object IDs, scope, prompt, design reference, selected source revisions |
| AI job and attempts | State, model/provider, request ID, budget reservation, cost, timings and errors |
| Published release | Immutable graph + version/asset manifest; explicit approved visibility |
| Subscription and usage | Stripe IDs, entitlement state, plan limits, AI ledger, bandwidth and storage use |
| Audit event | Actor, action, target, revision and time; exclude secrets and image payloads |

Coordinates use degrees with yaw in [-180,180) and pitch in [-90,90]. Pannellum-specific types remain inside the adapter. Source-image masks use normalized coordinates plus the exact asset hash; perspective masks also retain projection parameters. A mask from one revision must never silently apply to another.

A connection points to a viewpoint, not a filename. Switching design version preserves viewpoint and camera. The two directions are independent links with independent arrival headings.

Draft variants can inherit the same graph. Publishing pins the graph revision. Updates propagate only through an explicit apply-to-variants action; geometry-changing designs require hotspot review. If a new capture was taken at a different position, create a new viewpoint or require recalibration rather than reusing its predecessor's angles.

Replacing an image creates a new immutable revision and invalidates dependent masks, object matches and alignment checks. Cloning a space remaps all IDs and links while safely sharing immutable files until changed. Cloning a design version shares source assets but creates independent edit history.

## Permissions and publishing

- OpenView administrator: client/organization management, billing configuration and publishing policies.
- OpenView operator: photos, hotspots, object matching, AI jobs, design templates and release approval.
- Client editor: upload/replace images, edit hotspot links and request publication within their assigned client. No AI job execution, model credentials or AI credits API.
- Client approver/viewer: review designs and view allowed tours.
- Public visitor: approved published tour only.

Disabling an AI button is insufficient: reject client roles at the generation API and worker authorization boundary. Tenant checks apply to asset access, signed-upload completion, job IDs, exports and publication.

Clients can edit ordinary tour drafts; overwriting an AI design creates a draft requiring operator review. Public and private modes are explicit. Unlisted links are not private access control. Invite-only tours require authentication; revocable share tokens require expiry and server validation. Only approved derivatives are shared; masters remain private.

Publishing validates every viewpoint asset and connection, then atomically changes a release pointer. Rollback selects the previous release. Incomplete AI results never become a mixed original/edited published tour without explicit review and labeling.

## Selection and consistent editing

The editor should display a red translucent selection attached to the photographed object as the camera moves. The selection is a mask on the sphere, not a fixed rectangle on the screen.

1. Project overlapping perspective crops from the panorama with recorded yaw, pitch and field of view. Keep a coarse full-panorama overview for room context.
2. Detect candidate objects, then obtain masks with a segmentation model or manual polygon/brush. A general vision model's bounding box is not a production mask.
3. Propose cross-view matches using appearance, neighboring objects, visibility and optional geometric evidence. Present doubtful matches for confirmation. Identical chairs, occlusion and changed camera position require uncertainty handling.
4. Store one room-object identity with separate masks in each photograph. The same pixel coordinates cannot be reused between positions.
5. Translate the requested change into a shared edit specification: material, color, shape constraints and approved reference assets.
6. Generate one reference design, then edit corresponding crops from all viewpoints using that reference. Back-project accepted pixels into original-resolution panoramas.
7. Composite only inside reviewed masks and feathered boundaries. Explicitly include affected shadows, reflections and newly exposed background when appropriate.
8. Check continuity, geometry, unchanged regions, seams and cross-view appearance. Review the whole connected tour before saving a new version.

SAM 2 is a candidate for point/box-driven masks; its video tracking should not be assumed to establish identity between two arbitrary room photographs. [SAM 2 repository](https://github.com/facebookresearch/sam2).

Model masks are guidance, not an exact preservation guarantee. OpenAI explicitly notes that edits may not follow their precise shape. Preserve untouched original pixels in our own compositor rather than trusting a model to redraw the full scene unchanged. [Image editing documentation](https://developers.openai.com/api/docs/guides/image-generation).

Use task-specific methods:
- Upholstery recoloring: preserve luminance, texture, seams and silhouette where possible; generation only when needed.
- Flat artwork: generate/select the artwork once, anchor its wall corners in each view and project the same asset onto each wall plane. This should be more repeatable than independently asking for similar landscapes.
- Furniture replacement: shared object reference plus masks, occlusion handling and multi-view review.
- Full wedding/event staging: separate advanced scope. Two captures may not constrain hidden surfaces or new layouts; additional overlapping capture positions or a geometric reconstruction may be necessary.

An immediate highlight and responsive controls are feasible. AI completion is asynchronous; show queued, analyzing, generating, checking, review-ready and failed states. Do not market a latency guarantee until measured. Do not chain repeated lossy full-panorama regenerations; retain originals, accepted layers and edit provenance.

## AI experiments

The first paid experiment is capped at $10 total, authorized October 16. Its first stage compares GPT-5.4, Gemini 4 Argon and Claude Sonnet 4.6 on the exact same two original Room 101 preview images and structured object-matching prompt. Measure detected objects, normalized boxes, bag/chair separation, whiteboard/art separation, cross-view identity errors, uncertainty, latency and reported cost. No model is declared best from a convincing prose answer.

The image-editing shortlist is a separate comparison:

| Candidate | OpenRouter identifier | Reason to test |
| --- | --- | --- |
| OpenAI GPT Image 2.5 Sunburst | openai/gpt-image-2.5-sunburst | Precision-oriented editing |
| Google Nano Banana 2.1 | google/gemini-nano-banana-2.1 | Multi-reference image editing |
| Black Forest Labs FLUX.2 Pro | black-forest-labs/flux.2-pro | Independent multi-reference editing baseline |

[Sunburst](https://openrouter.ai/openai/gpt-image-2.5-sunburst), [Nano Banana](https://openrouter.ai/google/gemini-nano-banana-2.1), [FLUX](https://openrouter.ai/black-forest-labs/flux.2-pro).

These are candidates, not verified winners. Claude's tested endpoint returns text analysis, not an edited bitmap. ChatGPT app results do not establish which API model or hidden workflow generated the earlier experiment.

Before each integration, query the model/endpoint catalog for input images, output images, reference limits, supported masks, resolutions and aspect ratios. OpenRouter exposes different image and chat routes; do not assume identical parameter support. No silent model substitution or paid retries. [OpenRouter image routing guidance](https://openrouter.ai/blog/tutorials/image-generation-models/).

Benchmark edits with the same source assets, constraints and reference design: chairs white, same replacement art, then one bounded decor change. Compare full-panorama editing against perspective-crop compositing. Report cost per accepted two-view variation, including failed attempts and operator time. Evaluate at native output resolution; resampling for display is not evidence of restored detail.

Use human-marked object observations as ground truth before claiming detection accuracy. Score missed objects, wrong identity links, mask IoU, boundary errors and protected-object changes; two photographs are a pilot, not a general reliability benchmark.

## Subscription and Stripe contract

The current commercial proposal is maintained in [BUSINESS_PRICING_AND_UPDATES.md](BUSINESS_PRICING_AND_UPDATES.md). It supersedes the earlier $150 capture plus $59/month draft. Do not create live Stripe prices from the earlier proposal.

Proposed bundles cover one initial photography appointment, editing/stitching, original tour, three operator-created signup variations, hosting, client photo/hotspot controls and bounded ongoing maintenance. Size and viewpoint caps both apply. Additional shoots, complex staging and extra variations are quoted. Annual-prepaid introductory pricing is nine times the monthly rate; renewal is twelve times the monthly rate. Monthly billing has a proposed 12-month service commitment to recover initial capture cost; legal review and clear acceptance are release gates.

Stripe records: Customer belongs to the billing client; Products describe the service tier; immutable monthly/yearly Prices are versioned; an annual-only, first-invoice 25% discount implements the introductory offer. Twelve months of service start immediately: this is not a three-month trial. Create an onboarding-entitlement row with a unique client/space/contract key for the three designs. Renewals and resubscriptions must not recreate the allowance. Track purchased extra design credits separately from subscription access.

Use hosted Checkout and Customer Portal; no card, SSN or EIN storage in OpenView. Webhook signatures use raw bodies. Deduplicate event IDs, reconcile current Stripe subscription state to handle out-of-order events, and update entitlements transactionally. Checkout redirects do not grant access. Handle paid/failed invoices, subscription changes, cancellation, refunds, disputes and delayed payment methods. A 12-month commitment is a contractual policy, not something a monthly Stripe price enforces automatically. The portal must not misrepresent cancellation rights; an early termination policy must be approved before launch.

Proposed expiry behavior: seven-day payment grace, then suspend public delivery; keep owner export access for 30 days and archive for 90 days before notified deletion. Annual cancellation prevents renewal while preserving paid-through access. No surprise early-cancellation charge. Test these policies with sandbox clocks, duplicate events, out-of-order events and tenant isolation before using live keys.

Sources: [Stripe subscription events](https://docs.stripe.com/billing/subscriptions/webhooks), [discounts](https://docs.stripe.com/billing/subscriptions/coupons), [Customer Portal](https://docs.stripe.com/customer-management).

## Delivery sequence and acceptance

1. Room 101 demo: two photographed viewpoints; original and saved AI versions; shared adjustable floor/wall hotspots; variation duplication; original-versus-concept comparison; honest labels. Photographer confirms both connection positions and arrival orientations before client presentation.
2. Cloud foundation: server deployment, tenant model, accounts, private storage, immutable assets, exports and draft/published release separation. Migrate the existing local walkthrough with checksum verification and keep the local backup.
3. Client authoring: upload/replace scenes and edit links with role enforcement, conflict handling, resumable uploads and clear saving errors. Source replacements trigger review of derived designs.
4. Operator AI: object proposals and editable masks; manual cross-view matching first; costed queued edits; immutable results; accept/reject and retry; three included onboarding designs ledger.
5. Billing and publication: Stripe sandbox, entitlement enforcement, scoped share links, embedding and rollout behind feature flags.
6. Pilot launch: restore backups, verify tenant isolation, measure mobile memory/load time and AI costs, rehearse incident handling, test on a physical phone, then onboard a small paid cohort.

Release gates: no cross-client reads/writes; no client access to AI endpoints; no secrets in browser bundles; no private master files in Git or public builds; verified object storage access; version/graph integrity; no false saved state; no silent lost edits; bounded jobs and retry costs; complete publication manifest; visible AI concept labels; payment lifecycle tests; backup restore test; error monitoring and rollback runbook.

## Open decisions

- Confirm hotspot placement and arrival headings with the photographer.
- Set capture travel limits, original-photo rights, AI processing consent and actual storage/transfer quotas before launch.
- Select final model/provider and compositor only after the Room 101 benchmark and more varied rooms.
- Validate the bundled tier prices and variation-production effort with pilot clients.
- Provision cloud projects, production domains and Stripe products in a later implementation step. Nothing here indicates a live paid service has been deployed.

## Image quality and compression pipeline — October 16 revision

A file-size target is not a quality specification. Preserve the original 11904 × 5952 JPEGs and their SHA-256 checksums. The Room 101 originals are about 23.0 MB and 20.3 MB; budget 25 MB per capture for planning. Never overwrite them, repeatedly recompress them or use an AI preview as the next photographic source. Store native Insta360 capture/project files separately when available; stitched JPEGs cannot recover raw sensor detail.

| Asset | Initial policy | Purpose |
| --- | --- | --- |
| Capture master | Original bytes, immutable, private | Re-editing, provenance, recovery |
| Color-normalized working image | Decode once to sRGB; retain original profile metadata separately | Consistent processing |
| Detection preview | 2560 × 1280, approximately 1–2 MB; quality adapts to content | Low-cost object proposals |
| Editing target | 1024–2048 perspective crop extracted directly from master | Spend model pixels on the object |
| Edited master | Full-resolution lossless composite plus source, mask and crop transform | Unchanged decoded pixels remain exact outside approved mask |
| Viewer fallback | 4096 × 2048 JPEG, initial quality 90–93, 4:4:4 | Compatible prototype viewer |
| Production delivery | Cube-face pyramid, 512 px tiles; JPEG/WebP after device tests | Load only detail currently visible |
| Thumbnail | 512 × 256, initial quality 75–85 | Lists and preview cards |

The current 2560 preview spans only about 640 horizontal pixels in a 90-degree view; a 11904 master supplies about 2976. This explains why shrinking every room to 2 MB can look soft when looking around or zooming. Use progressive detail, not one small universal panorama. Do not describe an upscaled AI patch as restored photographic detail.

For production, benchmark JPEG qualities 85/90/93 and WebP 82/88 on Room 101 plus foliage, textured fabric, fine lettering and low-light rooms. Compare perspective renders at the same field of view and display size. Inspect wall gradients, chair stitching, seams, ceiling/nadir and specular highlights. SSIM/PSNR are regression signals, not substitutes for visual review. Record encoded bytes, initial payload, time-to-first-useful-view and peak GPU memory on a midrange phone. Initial targets: useful preview within 2 seconds on a tested 10 Mbps connection; first view under 2 MB; further tiles on demand. These are release targets, not measured guarantees.

Processing contract: validate decoded MIME/pixel dimensions, reject HTML/SVG, limit decompression size, honor EXIF orientation, apply explicit color management, create derived keys by source hash + transform version. Never crop or stretch the 2:1 master. Retain only one canonical decoded/color workflow to avoid seams between patches. Viewer thumbnails and delivery tiles may be lossy; preservation guarantees apply to the lossless master composite, not to recompressed JPEG pixels.

Editing contract: Gemini proposes identities and regions in both images. A photographer verifies matches; repeated furniture and wall art can be misidentified with high confidence. Extract perspective crops using a recorded spherical camera transform, refine separate masks per view, and lock a common material/design brief. Generate the first crop, use it as a reference for the second, inverse-project only approved pixels, and inspect both. A fixed frame/art insertion should eventually use one shared artwork asset with per-view homography; pure color changes should favor a deterministic material recolor when that produces better consistency. Generative edits remain useful for texture and replacement. Neither two independent prompts nor two input photos guarantee physical consistency.

The current prototype uses editable polygon masks with hard boundaries. Production needs segmentation-assisted masks, brush add/subtract, holes for occluders, inward feathering, shadow/reflection scopes and edge cleanup. Masks and observations belong to an asset revision: replacing a photograph invalidates them. Wider replacements require explicitly expanded approved regions. Full event staging may require many linked selections, depth/occlusion reasoning and additional captures; do not extrapolate one-chair success into guaranteed whole-venue consistency.

## Local AI editor implementation boundary

scripts/room101-ai is a loopback-only operator experiment at port 3013. It has live Gemini detection, paired perspective crops from the full-resolution originals, adjustable red polygons, two sequential OpenAI image edits with a shared reference (Gemini image editing returned HTTP 429 in the pilot), full-resolution compositing, draft review and explicit save. Files and job records live in ignored private-fixtures. The original static upload/connection app remains separate. Local Studio is not a deployed multi-tenant backend.

The server keeps API credentials private, validates Host and Origin, rejects cross-site requests, requires an ephemeral action token, serializes paid jobs, persists budget reservations before calls, retains uncertain charges against available allowance after a timeout or provider error, and does not automatically retry paid requests. Prior pilot spend is included in the $10 ledger. Conservative per-call reservations reduce overrun risk; a provider-side restricted-key spending limit is still required for a strict financial cap in production. Persist cost and request IDs. Never reset a ledger as a way to retry a failed job.

Selections are temporary and must be reselected after server restart. Running jobs become visibly failed on restart; paid calls are not silently rerun. Draft and saved images persist. Both images must finish before a variation can be saved. Atomic manifests prevent a partially completed pair from appearing as saved. Local file saving is not cloud backup. Production must replace the process mutex and filesystem ledger with database locks, durable workers and transactional entitlements.

## Supabase, Cloudinary and deployment costs

Recommended initial platform: Supabase for user authentication, client records, permissions and private image storage. Cloudinary is a media service, not a replacement for user/account data. Adding it would still require Supabase or another auth/database service. Start with one media backend; add Cloudinary only when its transformations or operational savings justify the cost.

Checked October 16, 2026, USD before tax. Supabase Pro starts at $25/month, includes one Micro compute allocation through credits, 100 GB media storage, 8 GB database and 100,000 monthly active users. Additional projects/compute increase cost. Storage above quota is $0.0213/GB/month; cached and uncached delivery have independent 250 GB quotas and rates of $0.03 and $0.09/GB. Database backups do not substitute for separate object-file backups. [Plan](https://supabase.com/pricing), [storage](https://supabase.com/docs/guides/storage/pricing), [egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress).

Cloudinary Free offers 25 credits; Plus is $99 monthly or $89/month with annual billing for 225 credits; Advanced is $249 or $224/month annually for 600 credits. A credit covers 1 GB storage OR 1 GB image bandwidth OR 1,000 transformations, sharing the same allowance. These are not separate full quotas. Verify image dimension, file-size and transformation limits against 70.9 MP masters before adopting it. [Cloudinary plans](https://cloudinary.com/pricing).

Budget Vercel Pro $20/month for one developer seat plus usage beyond included credit; Trigger.dev Hobby $10/month including $10 execution credit (Free is suitable for experiments, with $5 credit and shorter logs). Worker compute remains usage-based; AI provider charges are additional. [Vercel](https://vercel.com/pricing), [Trigger.dev](https://trigger.dev/pricing).

Planning baseline: $55/month for Vercel + Supabase + Trigger, then $15–50 allowance for transactional email, monitoring, independent backups and domain renewal amortization: about $70–105/month before AI, payment processing, labor, taxes and overages. This allowance is our budget, not quoted vendor fees. Cloudinary Plus would add $99/month rather than replace all $25 of Supabase. Existing website charges must be added if hosted separately.

Example capacity model (assumptions, to measure): 100 clients × 10 viewpoints × [25 MB original + 3 × 80 MB lossless concept masters + 4 × 15 MB delivery pyramids + 2 MB previews/masks] ≈327 GB, before backups and intermediates. Supabase storage overage ≈227 × $0.0213 = $4.84/month. 100 clients × 1,000 visits × 20 MB average delivery = 2,000 GB/month; if all cached, excess delivery ≈1,750 × $0.03 = $52.50. If all uncached, ≈$157.50. Real cache mix, maps and metadata alter this. Traffic and labor can dominate storage cost. Keep temporary AI intermediates 30 days after approval, retain approved masters while subscribed, and delete only under the published retention policy.

Backups: encrypted independent media copy, daily metadata backup, weekly manifest consistency check, quarterly restore drill into staging. Target RPO 24 hours / RTO one business day initially; do not sell an uptime SLA without operational evidence. Track errors, generation latency, spend per approved variation, egress per tour, upload failures and orphaned files. Restrict signed URL lifetime, avoid logging property data/prompts by default, and require operator MFA.

## Domain and rollout detail

Keep openviewhomes.com; no second domain purchase is needed for subdomains. app.openviewhomes.com hosts Studio and its same-origin APIs; tours.openviewhomes.com hosts published tours. Use DNS records pointing to the selected host, automatic HTTPS, exact auth callback allowlists, host-scoped secure cookies and strict CORS. Supabase's optional branded API domain is not required for these app URLs. Actual domain renewal remains whatever the current registrar charges; inspect that invoice instead of inventing a price.

Deploy separate staging and production projects/secrets, apply reviewed migrations, test RLS for every tenant-owned table and bucket, use signed uploads and scanned content, and rate-limit AI and delivery. Production gates include billing lifecycle tests, object backup restoration, failed-job recovery, original-vs-AI labeling, authoring persistence, keyboard access, mobile GPU testing and owner-approved pricing. Client AI endpoints must reject client roles server-side even if a hidden button is manually invoked.

## Floor plans and 3D roadmap

Phase 1: upload a measured floor-plan image, place viewpoint pins and show a minimap; dimensions are supplied/verified, not inferred as survey-grade from two photos. Phase 2: custom vector floor plans built from measured dimensions or an appropriate scan workflow; store floor level and viewpoint pose. Phase 3: guided camera routes and video exports from panoramas. Phase 4: reconstructable 3D from dense calibrated imagery/depth or LiDAR, evaluate photogrammetry/Gaussian splats, then add real free-camera animation and a dollhouse-like overview. Two Room 101 panoramas alone do not provide a reliable metric building model. Treat staged geometry as a concept and keep capture truth separate.

### Measured Room 101 compression results

Sharp JPEG 4:4:4 encoding, October 16: Right/Left at 4096 × 2048 quality 93 were 1.83/1.56 MB; quality 88 was 1.36/1.16 MB. At 7680 × 3840 quality 90 they were 4.11/3.48 MB. These are decimal MB, measured file sizes, not universal guarantees. The AI studio now uses the 4096 quality-93 originals for fairer viewing against its 4096 edited derivatives. This retains more spatial detail than the earlier 2560 quality-100 experiment within a similar size budget. Final visual/mobile acceptance and tiled delivery are still required. Run scripts/room101-ai/prepare-previews.mjs to reproduce without modifying originals.

## October 17 quality refinement: painted regions and blend boundaries

The local pilot now accepts per-view paint/erase strokes over detector proposals, with an explicit reviewed region, inward feather, and two-view design reference. Paint region includes room for replacement geometry and contact shadows; foreground occluders must be erased/protected. Server masks are validated before spending. The red guide is a model reference, not an API-enforced segmentation contract. Full-resolution outside-region pixel preservation is independently checked. Incorrect aspect ratios fail without stretching.

This reduces hard polygon cut artifacts but does not establish general photorealistic or geometrically consistent room editing. Production acceptance still requires paired angle QA for object identity, physical scale, perspective, contact shadows, reflections and boundary continuity; reject camera drift. Next quality work: align generated output to the source, detect changes near protected edges, improve segmentation for foreground occlusion, offer crop enlargement and reusable edits with no new generation, and benchmark against a native masked inpainting endpoint where available. Do not silently expand a user-approved edit region.

Mobile foundation: taller responsive viewport, narrower portrait camera field, stacked mask views, pointer events and 44px controls. Physical phone, orientation, memory pressure, touch brush ergonomics and secure authenticated preview remain release gates. The local paid editor stays bound to loopback.

## Local phone preview delivered — October 17

A separate read-only server on port 3014 now serves saved viewer derivatives to paired devices on the same Wi-Fi. The paid operator server remains loopback-only. Eight-digit pairing, failed-attempt limiting, expiring HttpOnly session cookies, strict asset allowlists and no mutation APIs limit preview access. Current hotspot graph is copied by the operator when opening Phone preview. This HTTP local-network test does not replace production HTTPS authentication, tenant isolation or secure public publishing. Physical-device acceptance remains pending.

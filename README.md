# OpenView

A simple 360° panorama viewer and walkthrough builder. Upload one or many images, then connect viewpoints with the same Pannellum floor rings and wall circles used in Mind Palace 360.

[Current project status and next steps](docs/PROJECT_STATUS_SUMMARY.md) — October 19, 2026. The viewer, local AI Studio and tested staging backend are separate pieces; client login/cloud tour saving are not yet connected.

## Run

Requires Node.js 22 or later.

~~~sh
npm ci
npm run dev -- --port 3011
~~~

For a production preview:

~~~sh
npm run build
npm start
~~~

Open http://localhost:3011. The production output is static in out/. No API keys or external service are needed.

## Use

1. Choose **Upload images** on the opening screen. Select one or multiple JPEG, PNG, or WebP equirectangular 360° photos. Add more later with **Add images**.
2. Imports keep the exact filename, including its extension. You can rename the scene; its original filename remains in the sidebar. Select a scene, drag to look around, and scroll or use the buttons to zoom.
3. Choose **Connect a scene**, select its destination and floor-ring or wall-circle style, then **Choose hotspot position**. Tap a location in the panorama, or use **Place at center** for keyboard placement.
4. Choose **Save connection**. Tap the ring to walk to the destination. Add a separate return link if you want to walk back.
5. Click an existing connection in the sidebar, or enable **Edit hotspots** and tap its white Kuula circle. Adjust **Circle size**, use the arrow buttons for fine positioning, or choose **Reposition hotspot** and tap a new position. Click **Save connection** to keep changes. **Done editing** restores normal navigation.

There is no fixed image-count limit. Available browser storage and device memory determine capacity. Each image must be at most 50 MB and 80 megapixels, close to a 2:1 ratio. Ordinary perspective photos are not 360° panoramas. Imports run sequentially and report individual errors without discarding successful images.

## Saving and privacy

Images and connections are stored only in this browser's IndexedDB under openview-experiment-v01. Refresh restores the walkthrough. The app reports saved only after the transaction commits; failures remain visible and connection drafts stay available to retry. Concurrent-tab edits are rejected with a reload message.

Original files are never changed. The app keeps an original Blob, a viewer image (up to 3840 pixels wide), and a small thumbnail. Photos are not uploaded to a server. Browser data is specific to the browser and URL; clearing site data removes the walkthrough. Export, cloud sync, sharing, memory cards, and AI are outside this first experiment.

## Development

~~~sh
npm run typecheck
npm run lint
npm test
npm run build
~~~

Application models are engine-independent. Pannellum types and loading live in src/components/Viewer.tsx. The Pannellum distribution and MIT license are included in public/vendor/pannellum.

This is an independent repository derived selectively from Mind Palace 360, with fresh Git history. Private property test photographs are excluded from source and build output. See docs/VERIFICATION.md for exact testing and limitations.

## Room 101 AI experiment

Run npm run studio:ai for the private local operator editor at http://localhost:3013. It requires the original Room 101 files and server-side OpenRouter configuration; see scripts/room101-ai/README.md. Run npm run test:studio for its targeted checks. This experiment is separate from the static upload-first application and is not a deployed client service.

Start planning review with docs/PRODUCTION_ARCHITECTURE_SUMMARY.md and docs/BUSINESS_PRICING_AND_UPDATES_SUMMARY.md; the corresponding full documents contain implementation and cost detail.

For a temporary read-only phone tour on the same Wi-Fi, run `npm run studio:phone` alongside `npm run studio:ai`, then use **Phone preview** in the Studio for the address and pairing code. See scripts/room101-ai/README.md for expiry and network requirements.

## Production completion roadmap

Start with [the plain-English production summary](docs/PRODUCTION_ARCHITECTURE_SUMMARY.md), then [milestones and acceptance gates](docs/PRODUCTION_LAUNCH_PLAN.md). The [architecture](docs/PRODUCTION_ARCHITECTURE.md) and [business summary](docs/BUSINESS_PRICING_AND_UPDATES_SUMMARY.md) distinguish proposed production work from the local demo. The USquare nadir defect is an open quality blocker; passing software tests does not certify generated geometry.

For later owner review, start with [the review inbox](docs/REVIEW_INBOX.md), which links all summaries and the [unanswered decision list](docs/OWNER_DECISIONS_PENDING.md).

The hosted product brand is **OpenView the Platform**, under openviewhomes.com. Supabase Auth and Stripe are selected. See the [revised apartment business summary](docs/BUSINESS_PRICING_AND_UPDATES_SUMMARY.md) and [recorded owner decisions/setup inputs](docs/OWNER_DECISIONS_PENDING.md).

## Hosted test preview

The separate authentication-protected Vercel viewer is https://openview-platform-preview.vercel.app. It is currently the static browser-storage prototype, not the complete hosted AI platform. See [current deployment and next steps](docs/VERCEL_STAGING_STATUS.md) and [Claude revision 2 review](docs/CLAUDE_TENANT_FOUNDATION_REVIEW_R2.md). The existing marketing domain remains unchanged.


## Shared platform integration base

The codex/platform-integration-base branch combines reviewed tenant foundation head 6e76440 with the current filename/Kuula viewer and planning work. PR #1 remains draft/unmerged. This is a development base, not a deployment or security approval. See docs/PARALLEL_BUILD_CONTRACT.md for exclusive ownership and docs/CLAUDE_LOGIN_SESSIONS_HANDOFF.md for the next Claude assignment. The new request-session adapter initially returns null (fail closed) until Claude implements verified sessions.

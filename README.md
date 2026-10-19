# OpenView

A simple 360° panorama viewer and walkthrough builder. Upload one or many images, then connect viewpoints with the same Pannellum floor rings and wall circles used in Mind Palace 360.

[Room model comparison results](docs/ROOM_MODEL_COMPARISON_RESULTS.md): controlled paired-view OpenAI/Gemini artwork experiment, cost/quality findings and repeated-panorama seam proposal. This local experiment is separate from hosted operator AI implementation.

[Current project status and next steps](docs/PROJECT_STATUS_SUMMARY.md) — October 19, 2026. The integration branch connects reviewed login/session code with private cloud tours. See [integration evidence and remaining gates](docs/CLAUDE_AUTH_INTEGRATION_REVIEW.md); deployment and real-device status are recorded separately from local checks.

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

Development uses the port passed to Next; `npm start` uses port 3000 by default. This is now a Next server application, not a static `out/` export. To run a production preview explicitly on port 3011, use `node node_modules/next/dist/bin/next start --port 3011` after building.

The root `/` viewer still works locally without Supabase. `/login`, `/account` and `/spaces` need `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` at build and runtime. Private image finalization additionally needs the server-only `SUPABASE_SECRET_KEY`. Copy `.env.example` locally; never commit real values. Client invitations are not a public signup flow. Configure and test SMTP/email templates before sending invitations or offering password recovery.

## Use

1. Choose **Upload images** on the opening screen. Select one or multiple JPEG, PNG, or WebP equirectangular 360° photos. Add more later with **Add images**.
2. Imports keep the exact filename, including its extension. You can rename the scene; its original filename remains in the sidebar. Select a scene, drag to look around, and scroll or use the buttons to zoom.
3. Choose **Connect a scene**, select its destination and floor-ring or wall-circle style, then **Choose hotspot position**. Tap a location in the panorama, or use **Place at center** for keyboard placement.
4. Choose **Save connection**. Tap the ring to walk to the destination. Add a separate return link if you want to walk back.
5. Click an existing connection in the sidebar, or enable **Edit hotspots** and tap its white Kuula circle. Adjust **Circle size**, use the arrow buttons for fine positioning, or choose **Reposition hotspot** and tap a new position. Click **Save connection** to keep changes. **Done editing** restores normal navigation.

There is no fixed image-count limit. Available browser storage and device memory determine capacity. Each image must be at most 50 MB and 80 megapixels, close to a 2:1 ratio. Ordinary perspective photos are not 360° panoramas. Imports run sequentially and report individual errors without discarding successful images.

## Saving and privacy

Images and connections are stored only in this browser's IndexedDB under openview-experiment-v01. Refresh restores the walkthrough. The app reports saved only after the transaction commits; failures remain visible and connection drafts stay available to retry. Concurrent-tab edits are rejected with a reload message.

That paragraph describes the original root viewer. **Cloud spaces** is a separate signed-in entry point at `/spaces`: authorized account owners create spaces, import private panoramas and save scene/hotspot connections to Supabase. Editors operate within assigned spaces; reviewers cannot upload or edit. Exact source filenames and immutable originals are retained. Native images below the 4096 × 2048 delivery target are flagged. The cloud editor has no AI-generation or public-sharing controls yet.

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

The separate authentication-protected Vercel project is https://openview-platform-preview.vercel.app. See [current deployment and next steps](docs/VERCEL_STAGING_STATUS.md) and [the current auth/cloud integration review](docs/CLAUDE_AUTH_INTEGRATION_REVIEW.md) for the exact deployed candidate and limitations. The existing marketing domain remains unchanged. `/public/downloads` and `/public/usquare-layout` are Git-ignored owner-test artifacts preserved only on that protected project; a public deployment must exclude them.


## Shared platform integration base

The codex/platform-integration-base branch combines reviewed tenant foundation head 6e76440 with the current filename/Kuula viewer and planning work. PR #1 remains draft/unmerged. This is a development base, not a deployment or security approval. See docs/PARALLEL_BUILD_CONTRACT.md for exclusive ownership and docs/CLAUDE_LOGIN_SESSIONS_HANDOFF.md for the next Claude assignment. The new request-session adapter initially returns null (fail closed) until Claude implements verified sessions.

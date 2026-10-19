# OpenView — where we are and what comes next

Updated October 19, 2026. Owner summary. [Detailed launch plan](PRODUCTION_LAUNCH_PLAN.md) · [Latest backend review](CLAUDE_TENANT_FOUNDATION_REVIEW_R3.md) · [Pricing decisions](OWNER_DECISIONS_PENDING.md).

## Our current position

**We have a working tour demo, a local AI editing prototype, and a backend foundation tested on real Supabase. They are not connected into one client-ready product yet.** The next milestone is a client signing in, saving a tour to the cloud, and reopening the same photos and hotspots on a phone.

## What we have accomplished

| Area | What exists today | What that means |
| --- | --- | --- |
| Tour builder | Import multiple panoramas, look around, connect viewpoints, rename scenes and save locally; exact filenames on new imports; supplied white Kuula circle with size/reposition/nudge controls | A usable prototype. Saved tours belong to that browser/device; they are not synced to a client cloud account. |
| AI experiments | Local Studio has Gemini object proposals, red selections/brush, prompt-based edits and saved original/design comparisons. Room 101 and USquare have multiple experiments. | Editing works as a local operator experiment. The hosted tour builder does not yet have the AI highlighter/prompt workflow. |
| Images and quality | Originals preserved; optimized phone copies and full-quality downloads; targeted blending and floor repair; new single-view bedroom layout from your B/O/T/P sketch | We have reviewable examples, not a guarantee of realistic geometry or identical furniture across every viewpoint. The newest 1774 × 887 layout is a concept preview, not a camera-quality master. |
| Phone and hosting | User confirmed a local phone demo loads; protected HTTPS Vercel viewer and downloads; portrait-width authoring checks | The Vercel viewer works independently of your PC, but the local AI Studio still needs your computer. Full iPhone/Android/cellular/rotation testing remains. |
| Backend foundation | Supabase staging project; client accounts, memberships, assigned-space editors, invitations, operator permissions, audit rules and private media policies | Schema is installed and reviewed/tested in staging. Real client login, sessions and cloud saves are not connected to the app. |
| Business plan | OpenView the Platform under openviewhomes.com; Supabase and Stripe selected; service, travel, referral and pricing strategy documented | No need to choose those providers again. Live Stripe billing, legal/business verification and marketing updates are still setup/implementation work. |

Your working managed prices remain Apartment $69/month, Suite $149/month and Venue $299/month, with package limits in the pricing document. Three AI designs are included once at signup and hosted while subscribed; they do not renew monthly. Photography is included; outside-Mankato travel is $100. These are recorded pilot decisions, not live checkout products.

## What the latest backend tests actually prove

Claude's compatibility fixes at PR head 6e76440 were independently reviewed.

- Real Supabase SQL checks: **47 passed**. Two simulator-only cases deliberately do not run against the shared project. Two previously unconfigured API cases were subsequently run separately.
- Actual Storage API checks after you saved the key: **2 passed, zero skipped/failed**, in 6.24 seconds. Checked private bucket settings, raster upload restrictions, refusal to delete a nonempty temporary bucket, and proper API cleanup.
- Independent post-check: no disposable test bucket remains, no test users/client rows/spaces/audit rows/storage objects remain, and the shared media bucket is still private.
- Reviewed backend branch also passes typecheck, lint, build, 14 application tests, 19 Studio tests and 49 simulated database tests. Five intentionally weakened versions failed their intended checks.

These results test database permissions and provider administration; they do not prove genuine client sign-in, MFA, issued-token authorization or browser session security. Those are the next gates. PR #1 remains draft/unmerged; the current Vercel demo was not replaced by this backend review. The server key stays local and out of Git/browser code. No more key setup is needed for the checks just completed.

## The next steps, in order

1. **Connect secure sign-in.** Prepare one integration base that preserves Claude's foundation and our filename/hotspot changes. Reconcile the installed migration history before future database deployment. Move the app to a server runtime; add Supabase invitation/sign-in/logout/session expiry and required operator MFA. Run actual client-token API tests for two synthetic clients, including assigned versus unassigned spaces and revoked access. Codex reviews before integration/deployment.
2. **Finish a cloud-backed original tour.** Upload originals directly to private storage with progress/retry and byte/dimension checks; save scene names, orientation and hotspot positions/sizes to the database. Prove a second device opens the same saved tour, and failures never appear as Saved. Preserve originals; create smaller viewing copies/tiles for phones.
3. **Bring your AI workflow into the hosted editor.** Add the red brush/object selector and prompt input, operator-only access, model selection/comparison, background jobs, budgets/cost tracking and saved variations. Use the same room graph for variations and inspect every viewpoint, seam and pole. Keep failed candidates out of the published tour.
4. **Add review and sharing.** Approve an exact original/design revision, publish deliberately, preserve the previous release and provide stable links, embeds and QR codes. A draft edit must not silently change the live client tour.
5. **Connect the business and launch.** Finish physical phone and recovery/security tests, Stripe sandbox subscriptions/cancellations/failed payments, then live business verification. After the full flow passes on Vercel, connect app.openviewhomes.com and tours.openviewhomes.com and update the existing website's demo/login/pricing pages. Start with a small invited pilot.

A concrete first acceptance demo: Client A signs in, uploads two original panoramas, connects them, adjusts/saves a circle, then opens the same tour on a phone using cellular with your PC off. Client B cannot see or change A's tour. This comes before a large dashboard or live paid launch.

## How we divide the work

Claude can implement the next bounded sign-in/session slice on a separate branch; Codex keeps review, integration and verification ownership. This summary is not an automatic message to Claude or permission to merge its draft PR. When preparing the assignment, include the current filename/Kuula controls so they are preserved.

Your next useful participation is reviewing the staged-room layout and hotspot locations, then testing the first real login/cloud-save flow on your phone. Actual client/staff invitation emails and Stripe business/bank verification will be needed at their setup stages, not as a new provider decision today. Business planning is documented; no LLC filing, live payment activation or marketing/DNS change has been performed by this work.

## Links to try now

- Hosted tour builder: https://openview-platform-preview.vercel.app/
- Original/edit downloads: https://openview-platform-preview.vercel.app/downloads/
- Latest one-image bedroom concept: https://openview-platform-preview.vercel.app/usquare-layout/
- Existing local AI Studio: http://localhost:3013/ (requires the local process/computer)
- Existing paired phone demo: http://localhost:3014/ on this computer; the phone uses its paired LAN address, not localhost.

Vercel links remain protected by your Vercel sign-in. That protection is separate from the client login we still need to build. Local service URLs above are existing entry points, not a claim that this review restarted or health-checked those processes.

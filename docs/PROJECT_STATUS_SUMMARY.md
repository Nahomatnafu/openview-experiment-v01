# OpenView — where we are and what comes next

**Latest viewer pass:** the protected preview now uses the website logo/type, a larger tour with bottom thumbnails, a separate Manage images page, and an Edit hotspots drawer. Phone motion is enabled where permitted, with an Enable phone motion prompt when needed; actual device acceptance is still pending. All 83 app / 19 Studio tests and local/remote builds pass. Claude's separate hosted AI-editor assignment is ready in [this copyable prompt](CLAUDE_OPERATOR_AI_EDITOR_HANDOFF.md); Codex will review its draft PR. See [viewer verification](TOUR_EDITOR_REDESIGN_VERIFICATION.md). No paid AI runs or public launch in this pass.

Updated October 19, 2026. Owner summary. [Detailed launch plan](PRODUCTION_LAUNCH_PLAN.md) · [Latest login/cloud review](CLAUDE_AUTH_INTEGRATION_REVIEW.md) · [Pricing decisions](OWNER_DECISIONS_PENDING.md).

## Our current position

**Login, private cloud uploads and saved tours are connected on the protected Vercel preview, and your owner account is active.** Your **OpenView Demo → USquare · Apartment 329** account has both originals and the saved hotspot. Invitation and recovery completed with matching database checks. You now confirm the space tour works on your phone. The **hosted AI editor is not built yet**; existing AI experiments still run in the local Studio. The next implementation is the operator-only selection/brush, floating prompt and saved draft-variation workflow. Public sharing and billing remain later work.

## What we have accomplished

| Area | What exists today | What that means |
| --- | --- | --- |
| Tour builder | The root retains local saving. The separate Cloud spaces editor uploads original panoramas, preserves filenames and saves scenes/connections and supplied Kuula circle sizes/positions in Supabase | Hosted saves work through verified login. A second independent sign-in reopened the same tour in real-provider tests; you confirm basic phone viewing works. Mobile authoring still needs separate acceptance. |
| AI experiments | Local Studio has Gemini object proposals, red selections/brush, prompt-based edits and saved original/design comparisons. Room 101 and USquare have multiple experiments. | Editing works as a local operator experiment. The hosted tour builder does not yet have the AI highlighter/prompt workflow. |
| Images and quality | Originals preserved; optimized phone copies and full-quality downloads; targeted blending and floor repair; new single-view bedroom layout from your B/O/T/P sketch | We have reviewable examples, not a guarantee of realistic geometry or identical furniture across every viewpoint. The newest 1774 × 887 layout is a concept preview, not a camera-quality master. |
| Phone and hosting | Owner confirms the authenticated hosted space tour works on the phone; protected HTTPS Vercel viewer and downloads | Basic viewing is owner-confirmed. Upload/edit/save, fullscreen/rotation, named device/browser and cellular-with-PC-off checks were not separately confirmed. The local AI Studio still needs your computer. |
| Accounts and private storage | Real sign-in, strict server sessions, logout/revoked-access checks, operator MFA and tenant-isolated originals/derivatives | Connected and tested in staging. Your invitation and recovery are complete; staff MFA for your actual owner identity and a self-service Forgot password request form remain. This is not a public client launch. |
| Business plan | OpenView the Platform under openviewhomes.com; Supabase and Stripe selected; service, travel, referral and pricing strategy documented | No need to choose those providers again. Live Stripe billing, legal/business verification and marketing updates are still setup/implementation work. |

Your working managed prices remain Apartment $69/month, Suite $149/month and Venue $299/month, with package limits in the pricing document. Three AI designs are included once at signup and hosted while subscribed; they do not renew monthly. Photography is included; outside-Mankato travel is $100. These are recorded pilot decisions, not live checkout products.

## What the latest checks establish

- **76 application tests**, typecheck, lint, production build and hosted Linux build passed; runtime dependency audit reports zero vulnerabilities. Studio remains **19 passed**.
- **60 simulated database checks passed**, with two optional provider cases skipped there. Real staging SQL passed **59 checks** before the additive conflict repair; all **11 cloud SQL checks** then passed against real Supabase after that repair. The earlier actual Storage API tests also passed. Exact skipped-case distinctions are in the integration review.
- **11 actual app + Supabase acceptance groups passed:** two-client isolation, actual password sign-in and operator MFA, private upload/finalization, saved/reopened graph, independent sessions, stale-save conflict, logout replay denial and membership revocation denial.
- In the hosted browser, both USquare source originals retained **11904 × 5952** and matching hashes. Separate viewer copies are **4096 × 2048**. A 60 px circle saved, reopened and navigated to the other viewpoint.

All GitHub PRs remain draft/unmerged. Vercel remains protected; no production website, billing or public sharing changed. The demo photos now belong to your tenant. The temporary browser-review identity is banned and has no memberships; it is retained only because Storage ownership still references it. Its plaintext test password is removed and audit history is retained. Automated viewport emulation did not change the real page width, so no new mobile-width pass is claimed.

## The next steps, in order

1. **Finish mobile authoring and operator access checks.** Invitation, recovery and basic phone viewing are complete. Still test upload/connect/save/reopen, fullscreen/rotation and cellular with the computer off. Enroll your own staff MFA before operator AI tools are enabled. Safely remove the disabled test identity after resolving Storage ownership without deleting demo images.
2. **Close remaining release checks.** Explicit real token refresh, physical iOS/Android fullscreen/rotation, migration-history reconciliation, rate limits, cleanup, backups and monitoring. The existing original-upload/cloud-save path is working; resolve any problems your complete walkthrough reveals before adding features.
3. **Bring your AI workflow into the hosted editor.** Add the red brush/object selector and prompt input, operator-only access, model selection/comparison, background jobs, budgets/cost tracking and saved variations. Use the same room graph for variations and inspect every viewpoint, seam and pole. Keep failed candidates out of the published tour.
4. **Add review and sharing.** Approve an exact original/design revision, publish deliberately, preserve the previous release and provide stable links, embeds and QR codes. A draft edit must not silently change the live client tour.
5. **Connect the business and launch.** Finish physical phone and recovery/security tests, Stripe sandbox subscriptions/cancellations/failed payments, then live business verification. After the full flow passes on Vercel, connect app.openviewhomes.com and tours.openviewhomes.com and update the existing website's demo/login/pricing pages. Start with a small invited pilot.

A concrete first acceptance demo: Client A signs in, uploads two original panoramas, connects them, adjusts/saves a circle, then opens the same tour on a phone using cellular with your PC off. Client B cannot see or change A's tour. This comes before a large dashboard or live paid launch.

## How we divide the work

Claude's sign-in/session slice has been reviewed and integrated on a separate Codex branch. Codex retains integration and verification ownership; no draft PR was automatically approved or merged. The next implementation assignment should be bounded by the remaining release checks or the operator AI slice, preserving filenames and Kuula controls.

Your next useful participation is testing the cloud tour on your phone and reviewing the room layout/hotspot locations. External client onboarding, staff MFA and Stripe business/bank verification still have their own launch gates. Business planning is documented; no LLC filing, live payment activation or marketing-site routing change was performed. The approved authentication-email DNS records were added separately.

## Links to try now

- Hosted tour builder: https://openview-platform-preview.vercel.app/
- Client login and cloud spaces: https://openview-platform-preview.vercel.app/login
- Original/edit downloads: https://openview-platform-preview.vercel.app/downloads/
- Latest one-image bedroom concept: https://openview-platform-preview.vercel.app/usquare-layout/
- Existing local AI Studio: http://localhost:3013/ (requires the local process/computer)
- Existing paired phone demo: http://localhost:3014/ on this computer; the phone uses its paired LAN address, not localhost.

Vercel links remain protected by your Vercel sign-in, in addition to your new application login. Your tenant-owner account is active; global operator/admin access has not been granted as part of email setup. Local service URLs above are existing entry points, not a claim that this review restarted or health-checked those processes.

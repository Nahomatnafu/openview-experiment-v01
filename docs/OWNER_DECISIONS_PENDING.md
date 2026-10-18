# OpenView owner decisions awaiting review

Saved October 18, 2026. These are open choices preserved for later; this is not a request to answer them all now. “Recommended” means Codex's proposal, not your approval. No new account purchases or live changes are implied.

## Requirements you already confirmed

- Product name OpenView; existing website/domain openviewhomes.com. Continue developing the private OpenView repository.
- Clients may upload/replace images and edit hotspots. You retain AI creation for now; clients do not get AI generation controls.
- Three design variations **at signup**, hosted while subscribed. This is not three new variations every month. More variations are paid extras.
- Preserve originals, compare designs across the same room's viewpoints, save separate variations, use the supplied white ring hotspot appearance, support red object selection/manual brushing and prompt-based edits.
- Phone viewing must support a tall portrait experience and landscape/fullscreen where the browser supports it. A previous local phone tour loaded successfully on your physical phone; full production/mobile acceptance remains open.
- Approved initial paid model-comparison cap: $10 total. Your later $13 OpenRouter balance is available credit, not permission for unlimited future experiments. New budgets need a clear amount/scope. The latest recorded confirmed pilot spend is $3.484839 with $2.50 earlier reservations awaiting reconciliation.
- Keep documentation/GitHub synchronized. Claude contributes on a separate branch; Codex reviews and finalizes.

## Commercial choices still awaiting an explicit answer

| ID | Decision | Current proposal / what an answer would settle | Status |
| --- | --- | --- | --- |
| D01 | Login provider | Keep Supabase Auth for launch. Clerk is an alternative with identity/session migration and potential $25/month Pro cost for MFA. | Awaiting owner choice; no switch made |
| D02 | Payment provider | Stripe Checkout + Billing + customer portal; Square remains viable. | Awaiting owner choice; no live payment setup |
| D03 | Managed plan prices | Room $79 / Suite $149 / Venue $299 monthly, subject to coverage/viewpoint limits and cost validation. | Awaiting approval or revisions |
| D04 | Original-only offer | Add an original tour from $249 once, up to 2,000 sq ft AND ten viewpoints, three months hosting; proposed continuation $99/year or $15/month. This is an additional option, not an approved replacement of the current $125 offer. | Awaiting approval or revisions |
| D05 | Service commitment | Photography included in monthly plans with a disclosed 12-month agreement. A truly cancellable month-to-month alternative needs a separately costed setup fee. | Awaiting preferred structure and reviewed terms |
| D06 | Annual pilot promotion | Twelve months for nine months' price, prepaid in year one; Room example $711 then $948 annual renewal. Proposed limited first-five-client offer. | Awaiting final discount, eligibility and renewal terms |
| D07 | Included design scope | Three signup designs for one designated design space, up to six views per design; not multiplied by every room in a larger package. Extra simple two-view design proposed from $79, larger work quoted. | Signup timing confirmed; scope/extra prices pending |
| D08 | Revisions and maintenance | Proposed one consolidated revision round per design and 15 minutes/month minor support, non-rollover. Extra concepts, visits and substantial changes quoted. | Awaiting scope approval |
| D09 | Capture and delivery scope | Local travel radius, extra area/viewpoint charges, reshoots, room preparation and original-versus-AI turnaround. Retain only delivery promises we can meet. | Awaiting limits and schedule |
| D10 | Hosting and cancellation | Proposed seven-day failed-payment grace, then suspend public viewing; define retention/export/deletion/refund policies and end-of-term handling. | Awaiting policy and service-term review |
| D11 | Production spending | Approximately $100–150/month platform/test-environment allowance, plus AI, usage, processing, existing domain/site costs and labor. Decide alerts and hard limits. Clerk would add cost if chosen outside that allowance. | Awaiting approved operating budget/accounts |
| D12 | New AI comparison budget | Approve models and a per-run/monthly ceiling before more paid experiments; reconcile old reservations. | No new spending approval recorded |
| D13 | Public demo and media rights | Choose approved Room 101/USquare examples, accept image quality, and confirm property/AI-processing/public-marketing permissions. | Awaiting visual acceptance and permitted samples |
| D14 | Website and domain rollout | Keep the current design; proposed app.openviewhomes.com and tours.openviewhomes.com, client login, original/AI examples, pricing/FAQ updates. Root /t/ redirects need website-host support. | Awaiting final copy/prices and deployment access |
| D15 | Business/account setup | Choose business/entity approach with appropriate advice; provide provider verification and bank/tax information directly to the provider. LLC formation and EIN issuance are separate steps. | Owner-managed setup pending; never send sensitive details in chat |
| D16 | Client approval contacts and privacy | Name authorized approvers; choose public/unlisted/restricted tours and approved embed websites per client; approve relevant privacy/AI terms. | Awaiting client-specific decisions |

Coverage limits behind D03: Room 1,000 sq ft/one space/six viewpoints; Suite 3,000 sq ft/three spaces/15 viewpoints; Venue 7,500 sq ft/six spaces/30 viewpoints. All limits apply. These are test proposals, not prices configured in a payment provider.

## Engineering decisions and gates owned by Codex

These do not require you to design database rules. Codex will review Claude's shared contracts, resolve assigned-space editor access, audit behavior and operator/admin boundaries, and document the server-runtime migration. Real Supabase Auth/Storage/session tests, backup/restore and physical mobile checks remain launch gates. General approval of the plan does not certify those tests or authorize merging unverified security changes.

## Decision log

No new answers recorded in this document yet. When you reply, record ID, answer, date and any limits; keep superseded proposals as history rather than treating them as accepted.

# OpenView the Platform — decisions and remaining setup

Updated October 18, 2026. The owner selected the platform brand, Supabase and Stripe, and said “All the other things I agree with.” This records agreed business direction, preserving the latest $69/full-apartment revision. It does not certify engineering checks, create vendor accounts, execute legal filings or invent missing personal/client details. You do not need to repeat approvals already recorded here.

## Confirmed product requirements

- **OpenView the Platform** is the standalone hosted tour/AI product under **openviewhomes.com**, with the existing visual identity. Proposed app.openviewhomes.com and tours.openviewhomes.com implement the approved domain approach when deployed. Keep the repository name; a product brand is not a new legal entity.
- **Supabase Auth** is selected for login, with Supabase Postgres/private Storage. Keep the implementation consistent with Claude's foundation work. Clerk is no longer an open provider decision.
- **Stripe** is selected for hosted checkout, recurring billing and the customer portal. Square remains research history, not a pending launch choice.
- Clients manage photos/hotspots; operators create AI variations and publish approved versions. Three designs are created at signup and hosted while subscribed; no monthly reset. Preserve originals, clearly label AI concepts, use the supplied white rings, manual/red selection and prompting.
- Support full portrait/landscape phone viewing with browser-appropriate fullscreen; public links/embeds/QR use the owned domain. A prior local phone load succeeded, but production/cellular/device tests are still required.
- Claude contributes separately; Codex reviews/finalizes. Keep documents and GitHub synchronized.

## Decision register

| ID | Recorded choice | What still needs implementation or actual input |
| --- | --- | --- |
| D01 | Supabase Auth, with operator MFA and tenant isolation | Staging project/access configured; SQL and Storage administration tests passed. Real client sign-in, session UI, MFA and client-JWT isolation tests still required. |
| D02 | Stripe Checkout/Billing/customer portal | Owner business verification, account access, sandbox lifecycle tests and live activation |
| D03 | Apartment $69/month; Suite $149/month; Venue $299/month as working pilot starting prices | Measure cost and demand; $199 Suite is only an unselected comparison. Quote larger/custom scope. |
| D04 | Keep an original-only alternative available for customers without recurring design needs; earlier $249 capture / three-month hosting and $99/year or $15/month continuation is an agreed quote starting point | Confirm specific scope in the quote; it is secondary to the new managed offer, not a live advertised price |
| D05 | Monthly managed service includes initial photography under a disclosed 12-month commitment, with no separate initial shoot fee | Final service/cancellation wording and enforceability review before sale; do not silently collect an unagreed termination fee |
| D06 | Working Apartment pilot: $628 first year prepaid, exactly $200 off $828; standard annual renewal $828; limit initial promotion to first five pilot clients | Implement a first-year-only discount and disclose renewal accurately. Suite/Venue annual promotions were not numerically specified; quote them. |
| D07 | Apartment covers full up-to-2-bedroom/2-bathroom layout, up to 18 positions and three apartment-wide looks: up to 54 edited outputs before retries. Suite draft covers up to three apartments within 3,000 sq ft combined OR a 3,000 sq ft office suite, up to 54 positions and three coordinated design sets. Venue: 7,500 interior sq ft/30 positions, up to six agreed exterior positions within that count. | Confirm actual capture map, area, covered units and concept complexity per client. The old one-room/six-view restriction is superseded. |
| D08 | One consolidated revision round per look; 15/30/60 minutes monthly minor assisted changes for Apartment/Suite/Venue, non-rollover; quoted additional work | Implement clear scope tracking; use $60/hour as an extra-work quote anchor and never charge unaccepted work |
| D09 | Photography included; no travel surcharge within Mankato; **$100 travel outside Mankato**. Working application per booked capture visit/site, not apartment or renewal. Separate original/AI schedule and two-business-day support acknowledgement. | Identify actual itinerary/sites and included visit before booking; measure round-trip cost/time. Earlier 20-mile radius is superseded; no universal 24-hour AI promise. |
| D10 | Seven-day failed-payment grace; 30-day termination export window; archive up to 90 days before notified deletion; rejected/intermediate outputs 30 days subject to holds | Translate into reviewed terms and tested retention/export/deletion jobs; preserve paid-through access and legal holds |
| D11 | Agreed planning allowance about $100–150/month for early production and a small test environment, plus variable AI/traffic/payment fees and labor | Actual vendor access, configuration and invoices; use alerts/limits. No paid account has been opened here. |
| D12 | Budgeted operator-only AI experiments, no uncontrolled retries. Existing explicit initial pilot cap remains $10 total. | Latest recorded confirmed spend $3.484839 and earlier held $2.50 require reconciliation; $13 account credit is not a new spending ceiling. No new generation or numerical future comparison budget was requested. |
| D13 | Client permission and photographer/quality acceptance before publishing any public example | Identify actual approved Room 101/USquare assets and image/public-marketing rights; plan agreement is not a specific image acceptance |
| D14 | Keep the website identity/domain; add the standalone platform, approved demo, client login and matching price/FAQ/terms updates | Marketing repository/host/DNS access and preview; changes are not yet live |
| D15 | Proceed with the LLC/business-setup planning approach, using Minnesota as a working assumption, then appropriate EIN/bank/bookkeeping/Stripe setup | Confirm actual jurisdiction, ownership/legal name and adviser/filing details. No LLC application, payment or tax election has been made. Sensitive information goes directly to official providers. |
| D16 | Named client approvers, review-before-publication, public/unlisted/restricted sharing and per-client embed permissions | Real people, authorized sites and permissions for each customer; default private until a release is approved |

## Field-cost follow-up — answered

The owner answered all three questions on October 18. These are settled choices, not new requests for approval:

| ID | Confirmed choice | Remaining implementation/measurement |
| --- | --- | --- |
| D17 | **20% sales commission on collected subscription payments on every future renewal**, excluding other fees, travel, taxes and refunded amounts. Sales handles cold calling, scheduling and all client conversations, separately from online marketing/ads. USquare was self-sourced/no cut. | Write referral attribution, collection/payout and reversal terms; record policy version and eligible subscription lines; prevent duplicate payout records. Do not forecast first-year-only commission. |
| D18 | **$50 USquare editor payment covered the entire 15-apartment project. Future $25–50/client covers all initial work**, including stitching, AI variations, consistency, hotspots and QA. | Put actual covered apartments/layouts, views, concepts, revisions and acceptance in each editor brief. Keep provider credits separately budgeted unless an invoice explicitly includes them; do not double-count initial editor labor. |
| D19 | **Keep photography included. Charge $100 travel outside Mankato**, with no universal photography/setup fee. No travel surcharge inside Mankato. | Disclose the booked capture visit/site and fee before booking; not per apartment or renewal. Measure actual travel. The earlier $100–150 photography-fee alternatives and 20-mile radius are superseded. |

Sales should seek high-value accounts with **20+ apartments** where possible. One client account can cover many apartments: use a custom portfolio quote and actual unique captures/design counts. The $69 Apartment plan does not cover unlimited apartments; no portfolio discount is selected here. Ten accounts × twenty distinct captures is 200 apartments, not ten single-apartment jobs. [Field-cost and capacity model](FIELD_COSTS_SALES_AND_SCALING.md).

The reported $40 bus ride is still not established as round-trip; use actual records. Portfolio-specific editor scope, production capacity, API/retry usage and retention need measurement. These do not reopen the answered cost-policy choices.

## Cost and readiness are still evidence questions

Approval of a pilot offer does not prove profit or customer demand. The latest [field-cost model](FIELD_COSTS_SALES_AND_SCALING.md) includes the 22-minute capture example, 20% recurring sales share and the now-confirmed editor/travel policies. Earlier generic total-production scenarios are superseded; production capacity, API usage and full-year obligations still need measuring; initial AI production/QA labor is in the editor scope. Track actual work and revise after pilot evidence. Likewise, agreeing to Supabase does not mean Claude's migrations, real sign-in, MFA, Storage or tenant separation are verified. Codex's [PR review](CLAUDE_TENANT_FOUNDATION_REVIEW.md) and production gates still apply.

## Dated decision log

- October 18: owner replaced one Room/1,000 sq ft/six-view/$79 package with a full Apartment at $69/month, up to two bedrooms/two bathrooms and 18 panoramas, including apartment-wide signup variations. Expanded Suite/office interpretation and requested venue/LLC research.
- October 18, subsequent reply: owner named the hosted product **OpenView the Platform**, selected **Supabase** and **Stripe**, and agreed to the other business direction. Recorded the current $69/$149/$299 working prices and $628 first-year Apartment draft; retained $199 Suite as an unselected comparison rather than changing price by implication.
- Still-needed entries above are missing inputs, exact custom quotes, account actions or verification evidence. They are not requests to approve the same business direction again.

- October 18, field-cost follow-up: owner supplied the USquare capture/sale example, original editor fee, planned 20% referral compensation, travel details and regional staffing goal. Recorded these as actual reports, with D17–D19 preserving the new ambiguities rather than treating a possible photography fee as adopted.

- October 18, answers received: owner confirmed $50 for the whole USquare batch; $25–50/client all initial editor work including AI; 20% subscription-only commission on every future renewal for cold calling/scheduling/client conversations; and $100 travel outside Mankato while photography stays included. D17–D19 are answered. Added 20+ apartment portfolio focus and account-versus-apartment capacity planning.

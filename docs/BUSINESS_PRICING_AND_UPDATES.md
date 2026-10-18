# OpenView business pricing and website updates

Updated October 18, 2026. Pricing and legal proposals below originated October 16 and remain unapproved; current production rollout requirements are added below. Proposal for owner review; no live pricing, billing products or legal entity has been changed. Read [the short approval summary](BUSINESS_PRICING_AND_UPDATES_SUMMARY.md) first. Technical implementation is in [PRODUCTION_ARCHITECTURE.md](PRODUCTION_ARCHITECTURE.md).

## Offer and positioning

OpenView sells a managed visual presentation of a real space plus clearly labeled design possibilities. Initial customers: private meeting rooms, executive suites, conference facilities and event venues. The differentiator is photography plus operator-reviewed alternate looks under one venue, with the original always available. Do not sell this as survey-grade scanning or promise fully automatic, perfectly consistent staging.

Confirmed rules: clients may manage images and hotspots; AI creation stays with the OpenView operator. Three variations are created at signup and hosted while subscribed. This allowance does not renew monthly. Additional variations are paid. A variation is one coherent design across the agreed viewpoints of one covered space, not a new photographed room.

Price using usable photographed square footage AND viewpoint/space counts. Square footage alone misses the labor of many small rooms, mirrors, complicated routes, multiple floors or large event layouts. Quote from a short intake: address/travel, approximate area, number of rooms, intended camera positions, design scope, public/private access and desired delivery. Confirm area before work; no unannounced overage charges. Avoid promising unlimited images, AI edits or maintenance.

## Proposed bundled service tiers

These are hypotheses for the first five customers, not established market rates. USD before applicable tax. Each includes one initial local photography visit, stitching and image cleanup, one original tour, three simple design variations at signup, hosting, share/embed link, client image/hotspot editing, branding and limited maintenance. AI generation remains operator-managed. No setup fee on the proposed 12-month agreement.

| Tier | Coverage cap: all limits apply | Monthly billing, 12-month commitment | Intro first year paid upfront | Standard annual renewal |
| --- | --- | ---: | ---: | ---: |
| Room | Up to 1,000 sq ft, one space, up to 6 viewpoints | $79/month; $948 total first year | $711 | $948 |
| Suite | Up to 3,000 sq ft, up to 3 connected spaces, 15 viewpoints total | $149/month; $1,788 total first year | $1,341 | $1,788 |
| Venue | Up to 7,500 sq ft, up to 6 spaces, 30 viewpoints total | $299/month; $3,588 total first year | $2,691 | $3,588 |
| Large/custom | More area, more viewpoints, complex staging or multiple sites | Written quote | Written quote | Written quote |

The three included variations cover ONE designated design space per subscription (e.g. Room 101 or the event hall), up to six edited viewpoints per variation. Remaining covered rooms receive the original photographed tour. Expanding AI versions to every room requires a quote. This avoids accidentally including 18 separate designs in a six-room package. The public website and quote must make this visible.

Intro annual: pay for nine months, receive twelve months of service immediately. This is a 25% first-year discount, not three months with no payment followed by an annual charge. Show the exact upfront and renewal amounts, renewal date, cancellation policy and commitment before payment. Limit the introductory offer to the first five pilot clients until actual labor margins are known. Do not combine it with other discounts without approval.

All-inclusive monthly is viable only if upfront production is recovered. Proposed monthly contract: twelve paid months, then month-to-month; one initial shoot, not a monthly shoot. Do not silently charge the remaining term after cancellation. Have a local attorney review the service commitment, any fair early-exit amount and how cancellation requests are handled before offering it. If clients want cancel-anytime immediately, offer a separately quoted production fee plus hosting instead of hiding that cost. The old $150 shoot / $59 hosting draft is retired, not a second advertised default.

## Exactly what is included

- Photography: one prepared-space visit within a proposed 20-mile service radius of the operator's base; confirm base and radius before launch. Scope includes normal capture, leveling, stitching, exposure/color cleanup, nadir/tripod treatment where practical, upload and connected walkthrough. Additional travel, parking, after-hours access and return visits are quoted in advance.
- Three signup designs: simple material/color/art changes in the designated space, up to six shared viewpoints each, one consolidated revision round per design. Complete within a proposed 30-day onboarding window after receiving the client's brief. Large furniture rearrangements, weddings with many guests, architectural changes and complex event staging are custom work.
- Hosting and client controls: original and approved designs remain available while paid; client can edit hotspot labels/connections and upload/replace photos subject to storage/viewpoint caps. A replacement capture invalidates object masks and may require paid AI recreation; never imply designs automatically transfer.
- Maintenance: platform updates, backups and error handling, plus up to 15/30/60 minutes of small operator-assisted changes per month for Room/Suite/Venue respectively. Unused time does not roll over. Routine self-service edits are not billable support time.
- Service targets: acknowledge support within two business days; schedule delivery in the quote. Remove the unconditional 24-hour promise for AI designs. Confirm whether 24-hour original-tour delivery remains operationally feasible before advertising it.

Proposed extras: simple two-view variation from $79; up to six views from $149, subject to scope; additional revisions/operator work $60/hour with estimate; capture refresh and larger staging individually quoted. Floor plans, measured plans, 3D reconstruction and cinematic animation are future services, not included launch features. Never bill extra work without an accepted quote.

## Cost model and validation

Use contribution, not gross receipts, to evaluate each tier. Formula: collected revenue − payment fees − production labor/travel − AI attempts − allocated platform/transfer/backup cost − support labor − refunds/chargebacks = contribution before general overhead and tax. Time tracking includes failed AI attempts and correction work.

Room first-year example assumptions: 4 hours onboarding × $40/hour = $160; travel $20; AI attempts allowance $15; 12 months maintenance × 15 minutes × $40/hour = $120; infrastructure allocation $10/month = $120. At $711 annual intro, US domestic-card processing plus Billing at approximately 3.6% + $0.30 is $25.90. Contribution ≈$250.10 (35.2%) before insurance, marketing, bookkeeping, equipment and tax. If onboarding takes eight hours, contribution drops to about $90.10. That is a reason to cap included design complexity, not a guarantee of profit.

At $79 monthly, annual revenue is $948 and approximate annual fees are $37.73 (12 × $3.144, rounded by actual transactions). With the same $435 direct cost assumptions, contribution is about $475.27. At only one collected monthly payment, the initial production cost is not recovered. Annual prepayment improves cash flow but the discount reduces margin.

Updated production allowance: approximately $100–150/month including small separate staging, email, monitoring, independent media backups and contingency. Vendor anchors and assumptions are in PRODUCTION_ARCHITECTURE.md. Add actual AI, overages, payment fees, existing marketing hosting/domain renewal, taxes and labor. The earlier $70–105 estimate was a leaner prototype baseline. At ten clients this allowance allocates $10–15/client/month; at two clients it is $50–75/client/month. Optional Cloudinary is additional, not required for launch.

US standard Stripe domestic cards are 2.9% + $0.30; Billing pay-as-you-go adds 0.7% of billing volume. International cards, currency conversion, disputes, optional Tax and other products have additional fees. ACH may be useful for larger annual contracts but introduces settlement/failure handling. Use actual invoices in profitability reporting. [Payments pricing](https://stripe.com/pricing), [Billing pricing](https://stripe.com/billing/pricing).

AI expense is per attempt, not just approved design. The initial three-model detection pilot cost $0.267657; the local editor maintains a cumulative $10 pilot ledger including later tests. Production needs an operator budget, per-job reservations, request/cost records, and a provider-side restricted-key cap. Do not advertise a fixed per-image AI cost until several representative projects have been measured. Credit purchase fees and tax are separate from reported model usage.

Track the first five clients: total capture/edit hours; successful and failed generation count; review/revision hours; bandwidth per visit; storage per space; support minutes; acquisition cost; collected revenue; cancellations and design requests. Reprice before expanding if target contribution after direct labor is below 40–50%. Treat these targets as business decisions, not market evidence.

## Matterport and Kuula comparison

Checked the live official pages on October 16, 2026. Their subscription prices are software/platform access, not equivalent to a local photographer delivering managed designs.

| Capability | Kuula | Matterport | OpenView current / planned |
| --- | --- | --- | --- |
| Connected panoramas, hotspots | Available | Available within digital twins | Existing local viewer and connection tools |
| Branding, share/embed | Available; plan-dependent | Available; plan-dependent | Public branded delivery planned |
| Tour duplication | Available | Platform workflows vary | Local duplicate/design versions; cloud revisions planned |
| Audio, media/labels, guided presentation | Available | Tags, attachments, guided tours/highlights | Basic movement now; richer media and guided playback later |
| Private sharing/analytics | Business access/password controls and analytics | Team features and traffic analytics | Auth/RLS/private publishing planned |
| Client authoring | Platform access/workflows | Team collaboration | Photo/hotspot roles planned; operator-only AI |
| AI work | Do not assume multi-view staging guarantees | Advertises AI defurnishing | Experimental cross-view edited concepts with human review |
| Measurements, metric spatial data | Panorama workflow; do not equate with surveyed geometry | Measurements and technical exports, with applicable capture requirements | Not available; separate capture/reconstruction roadmap |
| Floor plans, CAD/BIM/3D exports | Check exact supported feature/workflow | Add-on exports, additional charges | Future paid services; no launch promise |
| Free camera/dollhouse-like 3D | Panorama navigation | Digital twin experience | Requires more geometry than two panoramas |

Kuula's live pricing: Basic free; Pro $24 monthly or $20/month billed yearly ($240/year); Business $48 monthly or $36/month yearly ($432/year). Pro includes tour editing, logo branding, audio, duplication and video recording; Business adds custom domain, access controls and analytics. [Kuula pricing](https://kuula.co/page/pricing).

Matterport's current live main page shows Professional starting with ten active spaces: $108 monthly or $90/month billed annually ($1,080/year), ten users; higher active-space tiers and Enterprise custom quotes. It lists measurements, generated galleries/guided tours, AI defurnishing, tags, analytics and extra-charge exports. This differs from older indexed Starter/Business price lists; use the current checkout for any purchasing decision. Hardware/capture services and many outputs cost extra. [Matterport plans](https://matterport.com/plans).

Do not compete on platform hosting price alone. Position OpenView as done-for-you capture and design presentation, with a client editor and a consistent visual catalog. Near-term gaps to close: cloud upload/storage, secure accounts, published embeds, permissions, analytics, responsive authoring, original/AI labels, reliable revisions and billing. Medium term: floor-plan minimap, media hotspots, guided routes/video, reusable style templates. Long term: measured plans and real 3D capture/reconstruction.

## Domain and business setup

Keep openviewhomes.com. Proposed app.openviewhomes.com for editing/accounts and tours.openviewhomes.com for shared tours. No new domain registration is needed for these subdomains. DNS and TLS configuration are still required. The current domain renewal and marketing-hosting invoices are unknown and must be checked; the budget allowance is not a quoted registrar price. A custom Supabase API domain is optional and unnecessary for the customer-facing URLs.

US setup guidance, with Minnesota as a working assumption based on the public site; confirm actual business jurisdiction before filing. An LLC is not generally a prerequisite to opening Stripe as an individual/sole proprietor. Stripe supports those business types but verifies identity and tax details. An LLC may still need the owner's SSN/ITIN for verification. Enter sensitive identifiers directly in Stripe's official onboarding, never in OpenView, chat or the repository. [Stripe US tax-ID guidance](https://support.stripe.com/questions/tax-id-verification-guidelines-by-business-type-in-the-us), [Stripe sole-proprietor verification](https://support.stripe.com/questions/update-your-sole-proprietor-business-data).

TIN is the umbrella term for a taxpayer identification number; SSN and EIN are types of TIN. Forming an LLC with a state does not automatically issue a federal EIN. If forming an LLC, form it first, then apply separately to the IRS for an EIN; the IRS application is free. Tax classification affects which name/TIN Stripe expects, especially a disregarded single-member LLC. Follow IRS/Stripe instructions and confirm with a tax professional instead of assuming the LLC name/EIN always belongs in every field. [IRS EIN application](https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number).

If Minnesota applies, its published domestic LLC filing schedule lists $135 by mail or $155 online/in person. Annual renewal and reinstatement rules differ; verify the correct entity row and maintain good standing. Budget separately for advice, insurance and accounting; those costs depend on the business and are not included in the platform estimate. [Minnesota official fees](https://sos.mn.gov/fees), [LLC forms](https://www.sos.mn.gov/business-liens/business-forms-fees/minnesota-limited-liability-company-forms).

Choose entity structure with a qualified local adviser, considering liability, taxes, banking and insurance. No entity formation or tax election is being performed here. Confirm sales-tax treatment of the photography/digital hosting bundle and where registration is required before collecting tax; Stripe Tax calculation does not determine your registration obligations by itself.

## Stripe launch checklist

1. Choose legal business type and name, ownership and tax classification. If forming an LLC, complete the state filing, obtain the appropriate EIN and set up a suitable payout bank account.
2. Prepare owner/representative verification, business address/contact, payout details, public website, clear service description, prices, delivery/refund/cancellation terms, statement descriptor and customer-support details. Stripe may request additional documents. Owner completes identity and financial fields privately.
3. Build in Stripe sandbox first: tier products, monthly and yearly prices, annual-only first-invoice discount, hosted Checkout and Customer Portal, webhook secret, receipts and customer-to-organization mapping. No Connect marketplace is needed for OpenView charging its own clients.
4. Test paid/failed renewals, expired cards, annual offer expiry, cancellation, upgrades/downgrades, refunds, duplicate and delayed webhooks, and entitlement recovery. Never grant service just because a browser reaches a success page.
5. Publish approved service terms, privacy policy, AI disclosure, property image permissions, retention/export policy, renewal/cancellation wording and support channel. Review the 12-month commitment locally. Obtain explicit acceptance before payment; make account cancellation understandable.
6. Activate live mode only after owner verification and operational tests. Recreate prices/coupons in live mode; keep test and live secrets separate. Start with a controlled first client and reconcile the first payout/invoice.

[Stripe account setup](https://docs.stripe.com/get-started/account/set-up), [subscription webhooks](https://docs.stripe.com/billing/subscriptions/webhooks).

## Proposed openviewhomes.com updates

Historically observed site copy (October 16; live page could not be reverified October 18): from $125 per property (not per room), up to ten panoramas, photography/editing/stitching/hotspots/hosting, and 24-hour delivery. This needs a coordinated update after pricing approval; do not overwrite existing customer agreements.

Draft hero: **Show your space. Then show its possibilities.** Supporting copy: **Professional 360° photography, connected virtual tours and three custom design variations—managed together with ongoing hosting and support.** CTA: **See the Room 101 demo** and **Get a space quote**. Use original/concept labels directly on comparison examples.

Draft pricing card: **Room — $79/month with a 12-month service agreement.** Up to 1,000 sq ft, one space and six viewpoints. Includes one initial shoot, original tour, three simple signup designs, hosting and client photo/hotspot controls. **Pilot annual offer: $711 paid upfront for the first year; renews at $948/year.** Additional work quoted. Display equivalent details for Suite and Venue, including the designated design-space limit.

Draft FAQ answers:
- Are these real photos? The original tour is photographed; AI concepts illustrate possible designs and are clearly labeled.
- Can I edit my tour? You can manage images and hotspots. OpenView creates the AI designs for you.
- Do I receive three designs every month? No. Three are included when you join; extra designs are quoted.
- Is photography included every month? One initial appointment is included. Refresh shoots are separate.
- What happens if I cancel? Hosting remains through the paid service period, subject to the agreed service term. Explain export, grace and retention in the final terms.
- Do you provide measured floor plans or 3D models? Not in the launch package. These are planned services.

Update pricing cards, quote form area/viewpoint fields, FAQ, gallery labels, order-confirmation emails and terms together. Replace a blanket 24-hour promise with an agreed original-tour schedule and a separate design schedule. Keep accepted legacy quotes intact; contact existing clients individually before changing their service. No public-site edit has been published as part of this task.

## Owner decisions before launch

Approve or revise: tier amounts/caps; 12-month commitment and annual renewal policy; designated design-space scope; travel radius; maintenance allowance; extra-work rates; first-five-client discount; original/AI delivery promises. Then confirm jurisdiction, entity/account setup and production vendor accounts. These decisions do not block local demo development.

## October 18 production launch and quality update

Read [the completion plan](PRODUCTION_LAUNCH_PLAN.md) and [short architecture summary](PRODUCTION_ARCHITECTURE_SUMMARY.md). The pricing table remains a proposal; no live Stripe products or website prices have changed. Confirm website repository, host, DNS and current public copy before implementing the migration.

The user identified a severe nadir distortion in the staged USquare first view. It must not be marketed as a finished production example until repaired or explicitly excluded through an approved coherent tour. Previous generation charges bought attempts, not guaranteed acceptable designs. Whole-room staging near camera positions needs a stricter scope/feasibility check; do not include unlimited furniture rearrangement under a simple signup design.

Before accepting a paid package, confirm capture/layout feasibility, deliverable viewpoints, permitted AI processing, exact design scope and the client approver. Photography, corrections, every failed attempt and full 360 review are labor. Keep the three accepted signup variations separate from model-run counts; internal technical retries do not consume an extra client design entitlement. Additional requested concepts or revisions require an accepted quote. If a promised concept cannot pass quality, agree an alternative or remedy under the contract; do not substitute original-only delivery silently.

Current local measured AI charges: USquare two-view staging $0.491124, rug removal $0.486272. Confirmed pilot ledger total $3.348767, with $2.50 still reserved pending reconciliation. These are historical examples, not a price list. Track cost per accepted complete tour and include time fixing geometry. The $13 reported provider balance is not a fresh verified balance or a standing production spending authorization.

Website release requires a passing approved demo, matching quote/checkout limits, clear original-versus-concept labeling, support and privacy links, Client login, and links/embeds pointing to the production tour domain. Approve all three tier prices, first-year annual incentive, renewal amount, term and cancellation policy before publishing. Existing customer contracts remain unchanged. Client separation, backups, restored images, mobile delivery and Stripe lifecycle tests are hard launch gates, not optional enhancements.

Use the revised $100–150 platform allowance in new forecasts. At ten clients, replacing the earlier $10/month allocation with $15/month lowers the earlier Room first-year contribution example by $60, before any extra correction time. At only two clients the fixed-cost allocation is substantially higher; the example margin is not representative. Model three scenarios before launch: expected, double correction labor, and higher traffic. Include engineering setup separately from monthly hosting.

The standard US payment anchors were rechecked October 18: domestic-card processing 2.9% + $0.30 and pay-as-you-go Billing 0.7% of Billing volume, with other fees depending on method and product. [Payments](https://stripe.com/pricing), [Billing](https://stripe.com/billing/pricing). Legal/entity paragraphs above are planning context, not new jurisdiction-specific advice; owner confirms the legal/business setup privately before live billing.

## October 18 commercial research addendum

Read [the quick commercial summary](COMMERCIAL_LAUNCH_SUMMARY.md), [authentication and billing decision](AUTH_BILLING_SECURITY_RESEARCH.md), [sharing/embed/QR specification](SHARING_EMBEDS_QR_PLAN.md) and [competitor/site review](COMPETITOR_PRICING_AND_WEBSITE_REVIEW.md). These add current pricing evidence and proposed implementation details. Supabase Auth remains the recommended baseline; Clerk is an evaluated alternative, not an applied contract change. Existing managed tiers remain proposals, and an additional original-tour option is proposed for approval. No live price, DNS, payment or account changes were made.

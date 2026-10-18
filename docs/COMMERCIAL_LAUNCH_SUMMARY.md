# OpenView commercial launch — quick review

October 18, 2026. Research and proposals only. Nothing has been purchased, deployed or changed on the live website. Claude continues the P1 database foundation; Codex will review and finalize integration.

## My recommendations

**Login: keep Supabase Auth for launch.** It fits the database work already underway and supports MFA. Clerk is a credible option for prebuilt login/account screens, but it would change identity/session integration and add cost: Pro is $25/month, with MFA on the paid plan. A login vendor cannot guarantee no security issues. We still need tested client separation, protected photographs, secure sessions, backups and monitoring. [Clerk pricing](https://clerk.com/pricing), [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa).

**Payments: use Stripe.** Customers accept recurring terms, enter payment details on Stripe and authorize future monthly or annual charges. We then connect payment status to their hosting entitlement. Stripe supplies a portal for payment-method changes and invoices. Failed payments need reminders/recovery, not instant image deletion. At standard US rates, estimate about **$3.14 in combined processing/Billing fees on a $79 subscription payment**; other charges can apply. Square is also viable, especially if you already use its tools. [Payments](https://stripe.com/pricing), [Billing](https://stripe.com/billing/pricing), [Square subscriptions](https://squareup.com/us/en/subscriptions).

**Links, embeds and QR: keep them under your domain.** Proposed visitor address: tours.openviewhomes.com/t/EXAMPLE_ID. A permanent link points to the latest approved tour, so the same website embed and printed QR can survive future edits. No new domain or paid QR provider is needed. Add Copy link / Copy embed / Download QR in the client's Share panel. Unlisted means anyone with the link can view; private access needs a separate protected mode. These endpoints are planned, not live.

## What competitors already do

Monthly hosting subscriptions and AI features already exist. Kuula's live page shows Pro at $24/month and Business at $48/month (annual equivalents $20/$36). Matterport's current live Professional plan starts at $108/month for ten active spaces, or $1,080 annually, and includes AI defurnishing. These software fees exclude an OpenView-style photography visit. [Kuula](https://kuula.co/page/pricing), [Matterport](https://matterport.com/plans).

The detailed comparison also covers CloudPano, 3DVista and three Minnesota studios. Local capture is commonly priced by square-footage bands, with media bundles and limited hosting. Two comparable advertised rates for 2,501–3,000 sq ft are $210 and $300: their $255 mean is only a two-provider illustration, not a market average. Hosting terms differ. [Virtual Tour MN](https://virtualtourmn.com/service-pricing/), [HomeCraft](https://www.homecraftmedia.com/pricing).

Our differentiation to prove: one managed service that captures the space and creates reviewed design alternatives you can explore from multiple positions. Do not claim to be the first AI tour company or promise perfect geometry.

## Your website and prices

The live site says **from $125 per property**, up to ten panoramas, with hosting and 24-hour delivery; it does not define hosting duration in the pricing card. Keep its deep-green/lime design, Bricolage Grotesque headings and Instrument Sans styling. [OpenView](https://www.openviewhomes.com/).

Proposed two-offer structure:

- **Original tour from $249 once:** up to 2,000 sq ft and ten viewpoints, one visit, original connected tour and three months hosting. Proposed ongoing hosting: $99/year or $15/month. No AI designs. Validate labor/margin before approving this new price; honor existing customer agreements.
- **Managed spaces from $79/month:** retain the proposed Room $79 / Suite $149 / Venue $299 tiers, with a disclosed 12-month agreement and scope limits. Includes initial photography and three design variations at signup for one designated space, hosted while subscribed. More shoots/designs cost extra. Not three new designs every month.

The first-year Room promotion remains $711 prepaid for twelve months, then $948 annual renewal. It is a limited pilot proposal, not a free trial. Design revision/support limits and cancellation terms need review. The detailed economics show why correction time matters: four unexpected labor hours can consume almost all of a discounted Room plan's illustrative margin.

Add an approved Original / AI concept demo, a Client login link when ready, the new pricing choices, a clear design-review workflow and FAQs covering hosting/cancellation/AI limits. Keep original-tour delivery and AI-design delivery promises separate. During development use “Request a quote” or “Join the pilot”; do not sell unfinished features as live.

## What happens next

1. Claude finishes its isolated P1 slice; Codex reviews the actual migrations and authorization tests.
2. Implement publication links, mobile viewer, embeds and QR against the reviewed contracts.
3. Integrate Stripe in test mode and verify renewals, failures, cancellation and cross-client permissions.
4. Preview website changes, finalize scope/prices/terms and test on real phones before launch.

No Clerk migration was started alongside Claude. No live payments, domain settings or website edits were made. Research is saved in the repository on codex/commercial-launch-research.

Detailed reading: [Login, security and billing](AUTH_BILLING_SECURITY_RESEARCH.md) · [Links, embeds and QR](SHARING_EMBEDS_QR_PLAN.md) · [Competitors, economics and website](COMPETITOR_PRICING_AND_WEBSITE_REVIEW.md).

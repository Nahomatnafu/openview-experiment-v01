# OpenView commercial launch — quick review

> Owner decision, October 18, 2026: the hosted application is **OpenView the Platform**, under openviewhomes.com. **Supabase Auth** and **Stripe** are selected. The owner agreed to the remaining business direction; see [the decision record](OWNER_DECISIONS_PENDING.md) and [current business summary](BUSINESS_PRICING_AND_UPDATES_SUMMARY.md) for the revised Apartment offer. Approved direction does not mean a feature is deployed or a security/quality test has passed.

October 18, 2026. Research and proposals only. Nothing has been purchased, deployed or changed on the live website. Claude continues the P1 database foundation; Codex will review and finalize integration.

## My recommendations

**Login: keep Supabase Auth for launch.** It fits the database work already underway and supports MFA. Clerk is a credible option for prebuilt login/account screens, but it would change identity/session integration and add cost: Pro is $25/month, with MFA on the paid plan. A login vendor cannot guarantee no security issues. We still need tested client separation, protected photographs, secure sessions, backups and monitoring. [Clerk pricing](https://clerk.com/pricing), [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa).

**Payments: use Stripe.** Customers accept recurring terms, enter payment details on Stripe and authorize future monthly or annual charges. We then connect payment status to their hosting entitlement. Stripe supplies a portal for payment-method changes and invoices. Failed payments need reminders/recovery, not instant image deletion. At standard US rates, estimate about **$2.78 in combined processing/Billing fees on a $69 subscription payment**; other charges can apply. Square is also viable, especially if you already use its tools. [Payments](https://stripe.com/pricing), [Billing](https://stripe.com/billing/pricing), [Square subscriptions](https://squareup.com/us/en/subscriptions).

**Links, embeds and QR: keep them under your domain.** Proposed visitor address: tours.openviewhomes.com/t/EXAMPLE_ID. A permanent link points to the latest approved tour, so the same website embed and printed QR can survive future edits. No new domain or paid QR provider is needed. Add Copy link / Copy embed / Download QR in the client's Share panel. Unlisted means anyone with the link can view; private access needs a separate protected mode. These endpoints are planned, not live.

## What competitors already do

Monthly hosting subscriptions and AI features already exist. Kuula's live page shows Pro at $24/month and Business at $48/month (annual equivalents $20/$36). Matterport's current live Professional plan starts at $108/month for ten active spaces, or $1,080 annually, and includes AI defurnishing. These software fees exclude an OpenView-style photography visit. [Kuula](https://kuula.co/page/pricing), [Matterport](https://matterport.com/plans).

The detailed comparison also covers CloudPano, 3DVista and three Minnesota studios. Local capture is commonly priced by square-footage bands, with media bundles and limited hosting. Two comparable advertised rates for 2,501–3,000 sq ft are $210 and $300: their $255 mean is only a two-provider illustration, not a market average. Hosting terms differ. [Virtual Tour MN](https://virtualtourmn.com/service-pricing/), [HomeCraft](https://www.homecraftmedia.com/pricing).

Our differentiation to prove: one managed service that captures the space and creates reviewed design alternatives you can explore from multiple positions. Do not claim to be the first AI tour company or promise perfect geometry.

## Your website and prices

The live site says **from $125 per property**, up to ten panoramas, with hosting and 24-hour delivery; it does not define hosting duration in the pricing card. Keep its deep-green/lime design, Bricolage Grotesque headings and Instrument Sans styling. [OpenView](https://www.openviewhomes.com/).

The updated managed offer is **Apartment from $69/month**: one full two-bedroom/two-bathroom apartment, up to 18 panoramas and three apartment-wide designs at signup. The earlier $79/one-room/six-view limit is superseded. Standard annual total is $828; proposed fixed-$200-off pilot is $628 prepaid, then $828 annual renewal. Exact offer/commitment terms remain pending. See [the current business summary](BUSINESS_PRICING_AND_UPDATES_SUMMARY.md).

Suite remains a $149 hypothesis for up to three apartments/54 positions or a 3,000 sq ft office suite; $199 is recommended for testing full three-apartment design coverage. Venue remains a $299 hypothesis for 7,500 interior sq ft/30 positions, with agreed exterior views included in that count. These prices need actual labor validation. A separately quoted original-only option remains useful for short-lived listings.

At full scope, Apartment can require 54 accepted edited panoramas, and three full apartments 162, before retries. The latest field-cost model uses the owner's 22-minute capture example, $25–50/client for all initial editor work including AI, and 20% subscription-only sales commission on every future renewal. Photography stays included; travel outside Mankato is $100 per booked capture visit/site. Cash remaining must cover capture pay and the prepaid year. Large 20+ apartment accounts require portfolio quotes and separate workload planning. Scope, quality, willingness to pay and renewal value must be measured. [Detailed business strategy](BUSINESS_PRICING_AND_UPDATES.md), [LLC/payment setup](LLC_AND_PAYMENT_SETUP.md).

Add an approved Original / AI concept demo, a Client login link when ready, the revised pricing choices and FAQs. Keep original-tour delivery and AI-design delivery promises separate. No live copy or prices were changed.

See [actual field costs, sales and scaling](FIELD_COSTS_SALES_AND_SCALING.md) for confirmed editor/commission/travel policies, ten-single-apartment cash scenarios and 20+ apartment portfolio capacity.

## What happens next

1. Claude finishes its isolated P1 slice; Codex reviews the actual migrations and authorization tests.
2. Implement publication links, mobile viewer, embeds and QR against the reviewed contracts.
3. Integrate Stripe in test mode and verify renewals, failures, cancellation and cross-client permissions.
4. Preview website changes, finalize scope/prices/terms and test on real phones before launch.

No Clerk migration was started alongside Claude. No live payments, domain settings or website edits were made. Research is saved in the repository on codex/commercial-launch-research.

Detailed reading: [Login, security and billing](AUTH_BILLING_SECURITY_RESEARCH.md) · [Links, embeds and QR](SHARING_EMBEDS_QR_PLAN.md) · [Competitors, economics and website](COMPETITOR_PRICING_AND_WEBSITE_REVIEW.md).

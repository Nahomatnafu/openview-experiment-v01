# Login, recurring payments and production security

> Owner decision, October 18, 2026: the hosted application is **OpenView the Platform**, under openviewhomes.com. **Supabase Auth** and **Stripe** are selected. The owner agreed to the remaining business direction; see [the decision record](OWNER_DECISIONS_PENDING.md) and [current business summary](BUSINESS_PRICING_AND_UPDATES_SUMMARY.md) for the revised Apartment offer. Approved direction does not mean a feature is deployed or a security/quality test has passed.

Research checked October 18, 2026. Proposed implementation decisions, not deployed behavior. Codex owns this research; Claude owns the isolated P1 database foundation. No credentials, account purchases, migrations, dependencies or live billing were changed.

## Recommended decision

Keep Supabase Auth for the first release, alongside Supabase Postgres and private Storage. Use Stripe Checkout, Billing and its customer portal for subscriptions. Keep authentication, tenant membership and billing entitlements separate. Clerk remains a viable alternative if its prebuilt account experience is worth another integration and recurring cost. Do not run two competing login systems or switch Claude's schema assumptions silently.

Authentication proves identity; authorization decides which client and actions that identity may access. Neither Clerk nor Supabase can promise an application with no security issues. Security depends on implementation, tests, monitoring, recovery and continued maintenance.

## Clerk versus Supabase Auth

| Choice | Verified pricing and capabilities | OpenView implication |
| --- | --- | --- |
| Supabase Auth | Pro starts at $25/month, 100,000 MAU; basic MFA is included even on Free. Additional compute/projects/usage can add cost. | Fits the existing architecture and Claude's assigned work. We must build the branded account UI and enforce MFA where required. |
| Clerk | Hobby includes 50,000 monthly retained users; Pro is $25 monthly or $20/month annually. MFA is a Pro feature. | Polished prebuilt account UI; separate vendor, identifiers and session integration. Budget Pro if operator MFA relies on Clerk. |
| Clerk organizations | Basic includes 100 monthly retained organizations and up to 20 members each; advanced B2B is $100/month or $85/month annually. | Do not buy advanced organizations merely to model client accounts; our own database still needs tenant isolation. |

Sources: [Supabase pricing](https://supabase.com/pricing), [Clerk pricing](https://clerk.com/pricing). MRU and MAU are different metrics; these are not unlimited free production promises. Public visitors should not need accounts merely to open a public tour.

If Clerk is selected, use the supported Supabase Third-Party Auth integration. The older shared-JWT-secret/template integration is deprecated. RLS can read verified Clerk claims. [Official integration](https://supabase.com/docs/guides/auth/third-party/clerk).

Proposed Clerk migration checklist: inspect whether Claude uses UUID auth.users foreign keys and auth.uid(); Clerk subjects are external strings, so don't cast them into UUIDs. Decide on internal user UUID plus unique provider/issuer/subject mapping, or reviewed external subject columns; use one consistent identity resolver. Verify issuer, audience as applicable, signature, expiry and allowed authorized parties in the deployed runtime. Database membership remains authoritative for OpenView access. Never identify a user by an unverified email or request-supplied user ID. Apply tenant membership changes and deactivations promptly rather than relying indefinitely on stale token claims. Test real Clerk-to-Supabase tokens, storage permissions, expired sessions and revoked members before calling it integrated. This is a proposed contract requiring Codex review, not a migration applied here.

## Secure account workflow and acceptance

1. Pilot onboarding is invite-only. The operator creates the client organization and invites a verified email. Invitations expire, are single-use and are bound to the intended organization and permitted role. The invitee cannot choose an operator role. The eventual public signup path creates an isolated pending organization; it cannot join an existing client by guessing a name or ID.
2. Supabase's verified identity feeds server authorization and RLS. Require MFA for operators and sensitive administrative actions; test the assurance level, not just whether the UI says MFA is enabled. Include recovery and session revocation. [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa).
3. Every room, asset, hotspot graph, draft, AI job, approval and subscription belongs to a tenant. Enforce membership on reads and writes, including background workers, exports, signed downloads and billing portal creation. Prefer user-scoped database access; privileged worker access needs explicit tenant checks and audit records.
4. Use private media buckets. Authorize the exact file before issuing a short-lived URL. Check file bytes, MIME type, dimensions and quotas; reject HTML/SVG uploads, sanitize filenames and process derivatives in isolated jobs. Remove location metadata from publicly served derivatives. Supabase Storage uses RLS, and service keys bypass those policies: never expose them in browser bundles. [Storage access control](https://supabase.com/docs/guides/storage/security/access-control).
5. Replace static export for the authenticated server application when implementing its server-session boundary. Alternatively, a separately deployed trusted backend must own that boundary. Keep the public tour viewer separately optimized. A framework-independent helper and PGlite tests are useful foundations, not a deployed session system.
6. Protect account, publish and payment mutations against CSRF where cookie authentication is used; restrict redirects; apply rate limits to sign-in, invitations, uploads, AI, share/password endpoints and checkout creation. Render descriptions/prompts as text. Protect secrets, audit privileged changes and redact tokens, prompts and property data from unnecessary logs.
7. Separate test and production projects/keys. Scan dependencies and secrets in CI. Maintain tested backups for database AND image objects, access revocation procedures, incident response and restore exercises. Database backups alone are not an image backup strategy.

Required evidence before pilot: two real test tenants cannot read/write each other's tables or files; restricted-role policy tests; an invited member cannot become operator, run AI or publish; removed members lose access; malformed/expired tokens fail; unauthorized signed URLs cannot be minted; no keys appear in client output; operator MFA actually gates sensitive actions. Also test real auth sessions, API requests and Storage against disposable Supabase, not only PGlite. Record failures and remaining limitations honestly.

## Recurring payments comparison (US standard assumptions)

| Route | Published fee basis | Fit |
| --- | --- | --- |
| Stripe Payments + pay-as-you-go Billing | Domestic cards 2.9% + $0.30, plus Billing 0.7% of billing volume | Recommended for application subscriptions and automated entitlements. Approx. 3.6% + $0.30 for the simple card examples below. |
| Square Subscriptions | Subscription management has no monthly software charge. Square lists subscription payments at 3.3% + $0.30 in its fee table; actual rate depends on account/plan/payment route. | Good if the business already uses Square or needs simpler recurring checkout links and in-person payments. Verify the account's actual route before comparing cents. |
| Clerk Billing | Clerk lists 0.7% billing volume plus Stripe processing | Optional if Clerk is chosen; don't accidentally budget both Clerk Billing and a second Stripe Billing orchestration layer for the same subscription. Not selected. |

Sources: [Stripe Payments](https://stripe.com/pricing), [Stripe Billing](https://stripe.com/billing/pricing), [Square Subscriptions](https://squareup.com/us/en/subscriptions), [Square fee table](https://api.squareup.com/help/us/en/article/5068-what-are-square-s-fees), [Clerk pricing](https://clerk.com/pricing). Excludes tax services, international cards, currency conversion, disputes and other add-ons. This is a fee estimate, not a merchant quote.

| Charge | Estimated Stripe combined fee | Estimated Square fee at 3.3% + $0.30 |
| --- | ---: | ---: |
| $69 monthly | $2.78 | $2.58 |
| $149 monthly | $5.66 | $5.22 |
| $299 monthly | $11.06 | $10.17 |
| $628 proposed first-year prepayment | $22.91 | $21.02 |

The differences at this scale are smaller than manual support cost. Prefer the billing system that correctly keeps account entitlements, renewals and cancellations synchronized. Use one provider for the pilot.

## Proposed Stripe flow

The customer accepts a clearly priced monthly or annual offer and recurring-payment terms, then enters card details directly on Stripe-hosted Checkout. The server creates Checkout using allowlisted Stripe Price IDs and its own verified tenant/customer mapping; never accept an arbitrary price or tenant ID from the browser. Checkout supports subscription purchases. [Checkout subscriptions](https://docs.stripe.com/payments/checkout/build-subscriptions).

After successful payment, Stripe can collect future invoices automatically against the authorized payment method. Extra authentication, failed payments and expired cards still occur. The app must handle them. Subscription activation is driven by verified webhook events/current provider state, not the browser success redirect. Store subscription/customer/price IDs, period and status under the tenant, and keep an event inbox with unique provider event IDs. Verify webhook signatures against the raw body, process idempotently, and handle retries and out-of-order delivery. Reconcile uncertain state against Stripe and run a periodic reconciliation job. [Webhook guidance](https://docs.stripe.com/webhooks).

Proposed entitlement lifecycle: pending checkout → paid/active → past-due grace → suspended if unresolved → reactivated after recovery, or cancelled at period end. Starting grace proposal: seven days, with operator visibility and customer notices; confirm before publishing terms. A failed charge must not instantly delete photos. At expiry, stop public delivery according to agreed terms, retain data for a stated period, and allow the agreed export path. Cancellation policy, minimum commitment and auto-renewal disclosure need review before sale; an app status is not itself a legal contract. Invoice, subscription changes and payment failures are separate events that need testing. [Subscription events](https://docs.stripe.com/billing/subscriptions/webhooks).

Use Stripe's customer portal for authorized billing contacts to update payment methods, obtain invoices and manage the permitted subscription actions. Generate its session server-side after checking tenant billing permission. The exact customer must come from our mapping, not a browser-provided Stripe ID. [Customer portal](https://docs.stripe.com/customer-management).

The revised Apartment promotion is proposed as $628 paid upfront for twelve months, exactly $200 off $828; it is not exactly three free months or a free unlimited-AI trial. Create a reviewed first-year-only promotion with the full renewal price shown, and confirm the second-year amount in tests. Three signup variations are a separate one-time entitlement ledger, not reset on renewal or by duplicate webhooks. Photography scheduling and publication approval remain distinct from successful payment.

## Setup, tests and side-work ownership

Owner supplies business and bank information directly to the payment provider and completes verification. Do not share SSNs, EINs, passwords or secret keys in chat or Git. Start in test mode with environment-specific secrets and public HTTPS webhook endpoints. No account creation or provider configuration was performed in this research task.

Payment acceptance: checkout success and cancellation; card failure and additional authentication; renewal; annual promotion expiring; duplicate/reordered webhook; portal access from another tenant; upgrade/downgrade proration; cancellation at period end; refund/dispute review; failed-payment recovery; subscription suspended while private originals remain intact. Use test clocks where available and a disposable test tenant.

Codex can implement billing/share contracts after reviewing Claude's P1 contracts. Claude should continue its existing assignment; these notes do not instruct it to install Clerk or replace its identity model. Research branch: codex/commercial-launch-research. Estimated production allowance remains $100–150/month before variable charges and labor; choosing Clerk Pro would add approximately $25/month if not already included in the allowance. Supabase remains necessary for database/storage even if Clerk supplies login.

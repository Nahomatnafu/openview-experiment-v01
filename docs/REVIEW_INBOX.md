# OpenView the Platform review inbox

Saved October 18, 2026. This is the starting page for later review. All documents below are saved in this private repository. The owner has now approved the business direction, chosen Supabase/Stripe and named the product OpenView the Platform; the decision record distinguishes this from purchased services and deployed/verified features. You do not need to answer everything now.

## Read these first

| Document | What you can review |
| --- | --- |
| [Production summary](PRODUCTION_ARCHITECTURE_SUMMARY.md) | How the finished service works, quality expectations and platform budget |
| [Commercial summary](COMMERCIAL_LAUNCH_SUMMARY.md) | Login, subscriptions, competitors, permanent links/QR and website/pricing proposals |
| [Business summary](BUSINESS_PRICING_AND_UPDATES_SUMMARY.md) | Proposed packages, included work, annual offer and basic business setup |
| [Decisions and remaining setup](OWNER_DECISIONS_PENDING.md) | Your choices recorded, with missing account/client details and verification steps identified |
| [Milestones and launch checklist](PRODUCTION_LAUNCH_PLAN.md) | Build order and the evidence needed before clients use it |

## Detailed documents, when you want them

- [Production architecture](PRODUCTION_ARCHITECTURE.md): accounts/permissions, storage, quality, revisions, jobs, approvals, mobile delivery and operations.
- [Business pricing and updates](BUSINESS_PRICING_AND_UPDATES.md): revised full-apartment scope, costs, demand validation and venue research.
- [Field costs, sales and regional scaling](FIELD_COSTS_SALES_AND_SCALING.md): your actual job information, confirmed editor scope, recurring 20% sales share, $100 outside-Mankato travel, cash versus recurring income, portfolio capacity and delegation.
- [LLC and payment setup](LLC_AND_PAYMENT_SETUP.md): Minnesota entity, EIN, banking, tax and payment-account steps.
- [Login, recurring payments and security research](AUTH_BILLING_SECURITY_RESEARCH.md): Supabase versus Clerk, Stripe versus Square, account setup and security/payment tests.
- [Share links, embeds and QR plan](SHARING_EMBEDS_QR_PLAN.md): owned-domain URLs, visibility/revocation, client sharing panel and mobile/embed checks.
- [Competitor and website review](COMPETITOR_PRICING_AND_WEBSITE_REVIEW.md): actual advertised prices, hosting, AI competitors, observed OpenView branding and proposed website changes.
- [Bed/floor repair verification](USQUARE_NADIR_REPAIR_VERIFICATION.md): saved localized correction, exact tests, cost and remaining quality limits. Older notes about the defective no-rug variation are historical; the new repaired version still needs your visual acceptance.
- [Claude implementation handoff](CLAUDE_CODE_HANDOFF.md): the first assigned development slice and review responsibilities.
- [Task status](TASKS.md): technical ownership and completion records.

## Claude's first delivery

Draft [PR #1](https://github.com/Nahomatnafu/openview-experiment-v01/pull/1), branch codex/claude-tenant-foundation, implementation commit 8a2c8c077d93575cba9f9e9be4437725736c3bb8. It targets codex/usquare-nadir-repair. The separate commercial research branch is codex/commercial-launch-research; it is not automatically part of that PR.

Claude reports schema/RLS, invitation and operator-grant functions, private storage policies and permission helpers. It explicitly leaves sign-in/session UI and real Supabase verification incomplete. Codex independently reviewed the implementation; see [findings and exact check results](CLAUDE_TENANT_FOUNDATION_REVIEW.md). Neither the user-provided report nor development-only database tests authorize production launch or prove end-to-end tenant security.

The PR's [foundation/setup document](https://github.com/Nahomatnafu/openview-experiment-v01/blob/8a2c8c077d93575cba9f9e9be4437725736c3bb8/docs/TENANT_FOUNDATION.md) is pinned to the reviewed commit so later changes do not alter the evidence. Codex retains integration/release review. No message has been sent to Claude by this documentation task.

## How to record decisions later

Reply using the decision IDs in OWNER_DECISIONS_PENDING.md, or describe the change naturally. We will update the decision record with your actual answer and date; silence does not count as approval. Existing prices and customer agreements stay governed by what was actually promised until changes are approved and implemented.

## First-year sales and owner income

- [Outreach, hosted spaces and owner contribution](YEAR_ONE_SALES_AND_OWNER_EARNINGS.md): benchmark-informed 10/30/60-client scenarios, package mix, fees/reserves, annual versus monthly cash, and storage/traffic sizing. The 20–40-account planning target is judgment, not a forecast or guaranteed demand.

## Current build and deployment

- [Vercel preview and next integration steps](VERCEL_STAGING_STATUS.md): what runs today, hosted test link, Supabase staging and the remaining end-to-end path.
- [Claude revision 2 review](CLAUDE_TENANT_FOUNDATION_REVIEW_R2.md): current 00c893a head; original findings fixed, independent checks and real-platform verification status.

- [Claude follow-up prompt for real Supabase fixes](CLAUDE_REAL_SUPABASE_FOLLOWUP.md): R4/R5, exact 39/43 real-platform result and the next server-session slice.

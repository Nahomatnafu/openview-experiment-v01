# OpenView production plan — plain-English review

> Current progress, October 19: reviewed login and private cloud tour saving are connected on the protected Vercel preview. Resend delivered the owner's invitation and recovery emails, and both flows completed with matching database checks. Your owner account can access the two-image USquare demo. Physical-phone acceptance and broader launch gates remain; see [current progress and next steps](PROJECT_STATUS_SUMMARY.md). The roadmap below describes the broader planned product.

> Owner decision, October 18, 2026: the hosted application is **OpenView the Platform**, under openviewhomes.com. **Supabase Auth** and **Stripe** are selected. The owner agreed to the remaining business direction; see [the decision record](OWNER_DECISIONS_PENDING.md) and [current business summary](BUSINESS_PRICING_AND_UPDATES_SUMMARY.md) for the revised Apartment offer. Approved direction does not mean a feature is deployed or a security/quality test has passed.

> October 18 follow-up: the reported first-view bed/floor pinch has been locally repaired in **Modern bedroom · repaired bed and floor** and checked in the 360 viewer. See [repair verification](USQUARE_NADIR_REPAIR_VERIFICATION.md). References below to the defective no-rug image describe the earlier variant; the broader P0 quality gate and photographer approval remain open. Claude’s first implementation assignment is the separate P1 foundation described in [the handoff](CLAUDE_CODE_HANDOFF.md).

October 18, 2026. This is the proposed path to a client-ready service, not a claim that the demo is ready. [Detailed architecture](PRODUCTION_ARCHITECTURE.md) · [Build milestones and launch checklist](PRODUCTION_LAUNCH_PLAN.md) · [Pricing summary](BUSINESS_PRICING_AND_UPDATES_SUMMARY.md).

## What we are building

A client signs in, sees only their properties, uploads photographs and edits the circles connecting rooms. You create AI designs using a prompt and red selection brush. You and the client review them before you publish. Visitors receive a permanent link that works on a phone or computer without your PC running.

Keep openviewhomes.com as the public website. Add app.openviewhomes.com for the editor/accounts and tours.openviewhomes.com for shared tours. Add Client login, approved examples and a quote/signup path to the existing site. No new domain is needed; hosting, HTTPS and DNS still need setup.

## First, fix the bed distortion properly

Your screenshot shows a real defect at the floor directly below the camera. Our previous review missed it. It appears generated bed content reaches the panorama's bottom point, where the image wraps into one viewing direction. We must compare the originals and intermediate edits before assigning the cause; your Photoshop work is not automatically to blame.

The plan is to inspect the floor through a downward-facing view, protect valid original areas, and prevent virtual furniture from occupying a camera location. If the proposed bed conflicts with the camera, change the layout or capture another position. A different model alone may not solve that. Every design must pass a full 360 review—including floor, ceiling, seams and all angles—before a client sees it as approved. The affected USquare view is not launch-ready yet.

## The workflow we should finish

1. **Upload and connect:** keep your full-quality originals, upload with progress/retry, name positions, add/move/delete hotspots and choose where visitors face after moving.
2. **Save safely:** cloud saves survive closing the browser or changing devices. Failed saves show a clear error. Replacing a photo creates a new version and flags connections or AI designs needing review.
3. **Create a design:** you select/brush the object in each view, type the change, choose a model and see the spending limit. Generation runs in the background; you can leave and return.
4. **Compare and review:** view original versus generated results at the same angle. Compare multiple models and inspect the entire tour, not just an attractive preview.
5. **Approve, then publish:** the client approves the exact design. You publish it. Drafts never silently change the live tour; one action can restore the previous release.
6. **Share and maintain:** clients get branded links/embeds, subscriptions, invoices and support. Public, unlisted and private tours have clearly different access rules.

Clients can still manage images and hotspots. AI remains under your control. Three designs are included once at signup and stay hosted while subscribed; extra designs are paid work.

## What protects quality and client information

Supabase is the recommended starting point for sign-in, client records and private photo storage. Vercel hosts the application; a background worker handles image processing and AI. Cloudinary is optional later. Clients cannot access one another's images, jobs or tours. Operator accounts require extra sign-in protection, and API keys stay off the browser.

Keep original 25 MB-class photos; send smaller previews and zoomable image tiles to phones. Small file size is not the only goal: we compare sharpness, colors and geometry. Generated 4800 x 2400 results are not equivalent to the 11904 x 5952 originals. Back up both the database and the actual picture files, and prove a restore works.

## Phone experience

A responsive website comes first, so there is no app installation requirement. Portrait and landscape should use the full available screen, with easy exit, pinch/drag, readable controls and original/design switching. Some phones require manual rotation; we will not promise forced landscape everywhere. Test real iPhones and Android phones on cellular, including fullscreen, slow connections and repeated room changes. Private offline photo caching stays out of the first release.

## AI choices and spending

Keep the working Gemini route as a baseline and compare a newer Google model and an OpenAI editing model through available approved endpoints. Each comparison shows real cost and results. Model availability and limits must be checked before use; no hidden paid retries or silent model changes.

Track estimates, reserved money, actual charges, failed attempts, operator time and cost per accepted tour. Set limits per job, client and month. A failed image is still a possible provider charge. The current approximately $0.49 two-view experiments do not represent the full cost of a usable client design. No paid generation was performed while drafting this plan.

## Build order and budget

| Step | Result |
| --- | --- |
| 1 | Diagnose and correct/reject the panorama geometry defect |
| 2 | Set up accounts, client separation, private storage and staging |
| 3 | Complete uploads, hotspots, cloud saving and published original tours |
| 4 | Add reliable multi-model AI jobs, review and approval |
| 5 | Connect the website, mobile delivery and Stripe |
| 6 | Test security/backups/billing, then onboard 3–5 invited clients |

Allow roughly **8–12 working weeks** for a controlled pilot with one focused engineer and your reviews, subject to account access and the AI quality problem. Re-estimate after the first two steps; this is not a fixed delivery promise.

Budget **about $100–150/month** for the early production platform and a small test environment, plus AI, usage overages, payment fees, existing website/domain costs and labor. Development effort is separate. The existing $69/$149/$299 service tiers remain proposals, not approved live prices. We should measure real correction time before finalizing margins or advertising three designs.

## What you will need to approve or provide

- Access invitations for the domain/site, hosting, Supabase, email sender and Stripe; keep passwords and financial IDs private.
- Final price tiers, included scope, annual offer, cancellation/retention terms and AI spending limits.
- A named client approver and permission to process/publish each property's images.
- Test phones and a small pilot group once the demo passes the release checklist.

My recommendation is to start with the geometry investigation and secure cloud foundation. Broad whole-room transformations stay experimental until they pass the same quality checks as smaller edits. Floor plans and actual 3D animation come after a dependable tour service.

## Apartment business scope revision — October 18

The [current business strategy](BUSINESS_PRICING_AND_UPDATES.md) replaces the old one-room/six-view limit with a full two-bedroom/two-bathroom apartment at $69/month, up to 18 original positions and three apartment-wide signup concepts (up to 54 changed-view outputs before retries). Larger Suite/venue limits, exact annual promotion and commitment terms remain subject to scope/cost validation. Runtime/security/quality gates remain unchanged. Store entitlement coverage from the accepted quote; never hard-code the superseded six-view designated-room rule.

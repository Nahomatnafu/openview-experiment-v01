# Claude Code implementation handoff

October 18, 2026. Codex is the integration, review and release owner. The user has authorized Claude Code to contribute on a separate branch. This handoff assigns the first production foundation slice; it does not authorize live deployment or paid services.

## Starting point

Repository: https://github.com/Nahomatnafu/openview-experiment-v01 (private).
Integration baseline: **codex/usquare-nadir-repair**. This contains the production planning commit c97ebd02546a56a1787e008b7c3b64b43d8d481c and the targeted USquare repair record. The remote default branch codex/openview-v01 is older. Do not simply pull the default branch and assume it contains these plans.

Use the clone currently open in Claude Code; the owner's new Documents/GitHub clone is separate from Codex's existing workspace. Inspect status and remote before changing anything. Preserve existing local work; never reset, clean, force-push or silently stash it.

For a clean clone with the expected origin:

```powershell
git status --short
git remote -v
git fetch origin --prune
git switch -c codex/claude-tenant-foundation origin/codex/usquare-nadir-repair
```

Fetch plus creating the branch from the explicit remote ref brings in the latest baseline without merging the older default branch. If the new branch already exists, inspect its ancestry/status and continue safely; do not overwrite it.

## Read before implementing

1. AGENTS.md, README.md and docs/TASKS.md.
2. docs/PRODUCTION_ARCHITECTURE_SUMMARY.md.
3. docs/PRODUCTION_LAUNCH_PLAN.md.
4. docs/PRODUCTION_ARCHITECTURE.md.
5. docs/BUSINESS_PRICING_AND_UPDATES_SUMMARY.md and docs/BUSINESS_PRICING_AND_UPDATES.md.
6. docs/USQUARE_NADIR_REPAIR_VERIFICATION.md and the existing Studio/phone implementation under scripts/room101-ai.

Inspect the actual code and package scripts. Distinguish implemented prototype behavior from proposed architecture. Install the locked dependencies with npm ci using Node 22, then read the relevant installed Next.js guides in node_modules/next/dist/docs before framework changes. This version has breaking differences. Establish the baseline checks before changing code.

## Your first assignment: P1 account and tenant foundation

Start with a short implementation map, then deliver one reviewable foundation slice: Supabase schema/migrations for client organizations and memberships, roles and RLS; authenticated session boundaries; and authorization helpers with meaningful isolation tests. Align names and contracts with the canonical architecture before inventing a second model. Trace the current static-export setup and document any required server-runtime migration. Do not bolt server secrets into browser code.

Use the smallest coherent scope that can actually be tested locally. Document proposed schema, persistence and dependency changes in docs/TASKS.md before implementing; mark them provisional for Codex integration review. Keep any necessary lockfile changes confined to this branch. Codex must review shared contracts before other branches depend on them. Record remaining P1 work explicitly instead of calling the whole milestone complete.

The paying client is the tenant. Clients see only their own spaces and can manage images/hotspots; AI generation and publication remain operator-only. Operators' cross-client access needs explicit authorization and auditability. Do not trust a client-supplied tenant ID or rely on hidden UI buttons for security. Storage must be private with authorized access. Never expose service-role or OpenRouter credentials. Plan invitation-only onboarding and MFA in accordance with the architecture; avoid an unsecured public signup shortcut.

Test at least two synthetic tenants, member/nonmember access, unauthenticated access and operator boundaries against the actual local database when available. Missing Docker, Supabase access or credentials must be reported as blockers for those checks; mocks do not prove RLS. Continue work that does not need those resources. Commit placeholder environment examples and setup instructions, never real secrets.

## Preserve the existing product

- Keep the viewer adapter, ring hotspots, local Studio and phone demo working. Do not rewrite the panorama engine or generation pipeline as part of this slice.
- Preserve original photos and all local variations. Private fixtures are intentionally absent from Git; use synthetic nonprivate test images. Never commit property photos, AI outputs, pairing codes, private manifests or credentials.
- Keep real captures and AI variations separate. AI drafts require review/approval before publication; do not auto-publish.
- The business rule is three variations at signup, hosted while subscribed, not three new variations each month. Pricing is still a proposal.
- Do not run paid AI generations, provision paid resources, change DNS, activate Stripe, charge clients, deploy publicly or merge branches.
- P0 panorama research and the localized bed correction are separate from this P1 assignment. The repair is not proof that arbitrary AI panoramas are production-ready.

## Verification and delivery

Run npm run typecheck, npm run lint, npm test, npm run test:studio and npm run build, plus new database/auth tests appropriate to the changes. Report exact results and anything untested. Keep persistence errors visible and render user text safely. Update docs/TASKS.md and setup documentation with implemented behavior, migration/rollback instructions, remaining work and risks.

Commit and push only codex/claude-tenant-foundation. Open a draft PR with base codex/usquare-nadir-repair if GitHub access is available; otherwise provide the branch and commit SHA. Do not merge or release. Finish with a concise handoff: behavior changed, files/contracts/dependencies changed, setup/migration steps, exact checks, limitations, commit SHA and PR URL. Codex will review and finalize.

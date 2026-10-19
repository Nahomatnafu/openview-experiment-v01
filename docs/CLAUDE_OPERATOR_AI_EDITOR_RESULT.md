# Claude operator AI editor — plan and result

October 19, 2026. Branch `codex/claude-operator-ai-editor` from `origin/codex/operator-ai-parallel-base` (56b4075). Reviewer and integrator: Codex. [Contract](AI_EDITOR_PARALLEL_CONTRACT.md) · [Handoff](CLAUDE_OPERATOR_AI_EDITOR_HANDOFF.md).

> **Status: PLAN, committed before coding.** The result sections are filled in at the end of the slice.

## Scope (contract-exclusive paths only)

- `src/app/operator/spaces/[spaceId]/edit/**`: isolated operator route, optional `?sceneId=`.
- `src/app/api/operator/ai/**`: thin Next route handlers.
- `src/components/operator-ai/**`: editor UI and its own CSS module.
- `src/lib/operator-ai/**`: projection, mask, compositing, validation, cost, providers, executor, repository, HTTP handler and tests.
- `supabase/migrations/20261020000000_operator_ai.sql`, the matching rollback and `supabase/tests/operator-ai*.test.ts`.
- This document.

Not touched: the shared Viewer and CloudWorkspace, `/spaces/**`, global/brand/auth CSS, `src/lib/model.ts`, the auth/session/cloud contracts and SQL, existing migrations, the local Studio, package.json and the lockfile, and Next/Vercel/env configuration. I reuse existing auth helpers (`requireIdentity`, `getVerifiedRequestSession`, `getStaffRole`, `operatorGate`, `isSameOriginMutation`, the caller-JWT client) unchanged. No new dependencies: Sharp, supabase-js and Next are already installed.

## Design

### Authorization (every sensitive route)

1. A strict verified session (the existing bridge is strict after integration).
2. Application pre-checks: aal2, staff row, then the authoritative database checks as the caller's JWT: `has_tenant_permission(tenant,'ai.generate')` (operator role only; requires staff, aal2 and an active unexpired, unrevoked operator assignment) **and** `has_space_permission(space,'space.read')`. Client owner/editor/reviewer never hold `ai.generate`.
3. The new SQL RPCs repeat those checks inside the transaction (defense in depth; never trust the app layer alone).
4. Re-checks happen at dispatch (executor claim), at finalize, at apply, at approval (`review.approve`, existing owner/reviewer grant) and at publication (`release.publish`, operator only). The executor rechecks the **recorded requesting operator** through the same pattern as `complete_space_asset`: the service role sets that actor's claims (sub, aal2) and calls the permission function. Revoking the grant during a job therefore fails it at the next checkpoint.
5. Mutations: an Origin/CSRF check (`isSameOriginMutation`), JSON only, bounded bodies, and `private, no-store` responses.

### Data model (additive migration `20261020000000_operator_ai.sql`)

| Table | Purpose |
| --- | --- |
| `ai_budgets` | Per tenant: monthly USD cap, max concurrent jobs, per-job cap. Admin-set (RPC requires a platform admin); no budget row means generation is refused. |
| `ai_variations` | A draft design derived from an exact `space_tours` revision. Snapshot of scene IDs/names/exact original filenames/assetIds plus connections (hotspots) copied verbatim. `revision` drives optimistic concurrency. Status draft → approved(revision) → published. Never writes `space_tours`. |
| `ai_variation_scenes` | The current applied version per scene of a variation (pointer). |
| `ai_outputs` | Immutable generated results: raw provider master path + sha256 + native dimensions/encoding, a lossless patch tile and a viewer derivative, the base (original asset or previous output), quality report, `is_mock`. |
| `ai_jobs` | A durable job: inputs (scene, camera yaw/pitch/FOV, mask spec, prompt, references, model, resolution), stage, attempts, lease, cancellation, idempotency key, and cost columns `estimated_usd`, `reserved_usd`, `actual_usd`, `cost_status` (reserved/actual/unknown/released), currency, provider request ID. |
| `ai_quality_acceptances`, `ai_releases` | Explicit audited quality acceptance per below-target output, and publication records. |

RLS: select only with `ai.generate` on the tenant (operators) or `review.approve` (client approvers see variations/outputs for review). No direct client writes; all writes go through SECURITY DEFINER RPCs that check permissions and write `record_audit`. Service-role-only RPCs `ai_claim_job`, `ai_mark_dispatched`, `ai_complete_job`, `ai_fail_job` and `ai_reconcile_cost` each recheck the requesting actor. Rollback refuses while any AI row exists. It never deletes Storage objects.

### Budget, idempotency, concurrency, cancellation

- `ai_create_job` locks the tenant budget row (`FOR UPDATE`), then refuses if (a) the same `(tenant, actor, idempotency_key)` exists (it returns that job instead: idempotent), (b) active jobs ≥ the concurrency cap, or (c) month-to-date reserved + actual + unknown + this reservation > cap. The reservation is the documented **upper bound** price for the selected model and resolution.
- Unknown costs (failure after dispatch, a lease expiring mid-dispatch, a missing usage field) **stay reserved** until `ai_reconcile_cost` records an actual figure.
- Cancel while queued: cancelled, reservation released. Cancel after dispatch: `cancel_requested` is set and the charge stays reserved as possibly billable. The output is discarded (not applied) when it arrives; the actual cost is still recorded.
- Retries: only before dispatch (claim attempts ≤ 3). A job whose lease expired after dispatch is **never auto-redispatched** (OpenRouter has no idempotency key); it becomes failed with an unknown cost.

### Durable execution (no work after a Vercel request ends)

`POST /api/operator/ai/executor` is authenticated by `OPENVIEW_AI_EXECUTOR_SECRET` (constant-time bearer compare). It claims at most one job under a lease and processes it within the function's `maxDuration`; the state lives in the database. The secret only allows claiming/processing **already-authorized queued jobs**; it can't create jobs, choose inputs or bypass the actor recheck. A scheduler must call this endpoint (Vercel Cron on a paid plan, Supabase pg_cron + pg_net, or QStash). That's an integration decision, so no new service is added. If `OPENVIEW_AI_EXECUTOR_SECRET` or `OPENVIEW_AI_SCHEDULER` is missing, the UI and API report generation unavailable and refuse to create jobs. `manual` is allowed for local mock testing and is labeled as such.

### Providers and models

- `mock` (default, clearly labeled; output is a deterministic tinted copy of the crop, **never publishable**), `disabled`, and a server-only `openrouter` adapter (`OPENROUTER_API_KEY`, `POST https://openrouter.ai/api/v1/images`, `input_references` as data URLs, `resolution`, `aspect_ratio: 1:1`). Model configuration is a typed catalog.
- Catalog facts were verified today from primary sources (see Model verification below). I don't guess names; a model without a documented per-image token count can't be reserved, so it is listed as unavailable.
- Paired comparison: the same job inputs (crop, mask, references, prompt) can be queued for several models; the UI shows model, native output pixels and estimated/reserved cost before dispatch.

### Geometry, mask and compositing (server, from the Studio concepts)

- An engine-independent perspective crop (yaw/pitch/FOV) is extracted from the **native original** (or the previous output's composite) at the model's output size. The camera is frozen while a selection exists; changing view requires Deselect. The mask is stored in crop-normalized coordinates (brush strokes with add/subtract, radius, feather), never screen pixels.
- Composite back: inverse projection for each equirect pixel inside the crop footprint, with a feathered inward mask (the Studio's distance feather) and wrap-around sampling across the 0/360° seam. Footprint bounds handle seam crossing and poles (full-width rows when the crop contains a pole). Pixels outside the mask are copied unchanged. The patch is stored as a **lossless PNG tile** so original bytes are never re-encoded. The viewing derivative follows the existing rule (≤ 4096 wide, JPEG q92 4:4:4, no enlargement).
- The guide image sent to the model is a red-overlay crop, as in the Studio. The model's changes outside the mask are discarded by compositing, not trusted.

### Quality and publication

- Record native master dimensions/encoding. Flag if the source is below 4096×2048 and if the generated patch's angular density (px/degree) is below the source's. Upscaling is never used to hide that.
- Apply (operator, optimistic `expectedRevision`) → approve (client `review.approve`, exact variation revision) → accept quality (operator, required for flagged outputs) → publish (operator `release.publish`; refuses mock outputs, stale approvals or missing acceptances). Publication only records a release; the live tour stays unchanged until Codex integrates a reviewed release viewer. Cross-view consistency needs paired reference instructions and human review; I won't claim it's automatic.

## Proposed shared-contract changes (for Codex; not implemented here)

1. Operator home: add a link to `/operator/spaces/<id>/edit` from the active-assignment list (Codex owns discovery).
2. A client review surface in `/spaces/**` to view drafts, then call `POST /api/operator/ai/variations/:id/approve`.
3. Published-variation viewing in the shared Viewer/tour loader (after review of `ai_releases`).
4. Scheduler choice and env: `OPENVIEW_AI_EXECUTOR_SECRET`, `OPENVIEW_AI_SCHEDULER`, `OPENVIEW_AI_PROVIDER`, `OPENROUTER_API_KEY` (all server-only).
5. A `vercel.json` cron entry, if Vercel Cron is chosen.

## Result

*(Filled in on completion.)*

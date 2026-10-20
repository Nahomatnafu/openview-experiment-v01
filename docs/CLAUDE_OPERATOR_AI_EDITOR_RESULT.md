# Claude operator AI editor — result

October 19, 2026. Branch `codex/claude-operator-ai-editor` from `origin/codex/operator-ai-parallel-base` (56b4075). Reviewer and integrator: Codex. [Contract](AI_EDITOR_PARALLEL_CONTRACT.md) · [Handoff](CLAUDE_OPERATOR_AI_EDITOR_HANDOFF.md).

The plan was committed before any code (386b942). Original implementation head: `cee5fd25c2ee514a2986c156dad94058cb1ebd5b`; R1–R3 implementation head: `d501b07722180870f62f032162f0bbddf3328a1a`. **R4 and Seedream implementation head: `1f668e4475da0e4dbbbce5d927edd951b0ec2cfc`**. This result document is committed on top; the exact pushed branch head is reported on draft PR #8. Not merged, not deployed, no staging migration applied.

## Review R4 and Seedream testing October 19 2026

Continued from reviewed head `c016f92b9a1c5d45d0655ac1521d8c9ba4593461` on `codex/claude-operator-ai-editor`. Fetched origin and read `origin/codex/operator-ai-review-r2:docs/CLAUDE_OPERATOR_AI_EDITOR_REVIEW_R2.md` with `git show`; the review branch was not merged. R1, R2 and R3 remain intact. The only additional feature is the owner's explicit request to add Seedream Flash for editor testing.

### R4 accounting rule and evidence

- Reproduced the exact failure before the fix: real-provider job reserves $0.27, claims and dispatches, lease expires, claim sweep records failed/unknown, reconciliation records $0.77, original claimant completes with synthetic stored output and null cost. The regression failed because the returned cost status was unknown instead of actual.
- Completion now uses the existing actual charge first under the row lock already taken by `ai_lock_claimed_job`. **An actual already stored on the row wins over every late worker report, including conflicting non-null reports in either direction. Zero is a known actual.** If no actual is stored, the worker's non-null value wins; if neither knows, actual stays null and the reservation remains committed. Explicit service reconciliation remains the separate correction mechanism; its function was not changed.
- The late `ai_fail_job` branch uses the same precedence and retains its failed/lease-expired state. No claim-token, lease ownership, complete-ancestry, publication or authorization checks were relaxed.
- New `service.ai.cost.reported` audit records contain source, incoming reported amount, effective actual amount and status, precedence and a conflict flag. Success audit records use the effective amount rather than the late report. This preserves conflicting evidence without silently replacing settled accounting.
- Added 18 R4 interleaving regressions: completion and late failure, reconciled $0.77 and zero, reports null/zero/$0.25/$1.10, and both-sources-unknown cases. They assert returned and persisted job values, stored output behavior, committed budget and reconciliation/report/success audit evidence. With neither source known, the budget still holds $0.27. Focused R4 run: 18 passed. These are deterministic serialized interleavings in PGlite, not real parallel Postgres load.

### Seedream Flash test catalog

- Added `bytedance-seed/seedream-5-0-flash` at 1K and 2K only, square native edges 1024/2048, to the existing TypeScript catalog and authoritative SQL seed. The existing model selector reads that catalog; no UI or shared viewer changes were needed.
- Verified capability record: [OpenRouter Seed endpoint](https://openrouter.ai/api/v1/images/models/bytedance-seed/seedream-5-0-flash/endpoints) lists 1K/2K, 1:1, up to 14 references, one output, $0.018/output image and free input images. Estimate is $0.018; reserve is $0.048 including conservative $0.03 headroom. 4K is rejected by both app and database.
- Added two app tests for API tier validation/configuration gating and the no-network provider request contract (ordered target/guide/reference data URLs, square 2K, JPEG result, reported charge). Added one database scenario for both tier reservations, $0.096 combined commitment, and unsupported 4K rejection. The catalog mirror and migration rollback/reapply checks include all 12 rows.
- Browser smoke at [local UI fixture](http://localhost:3027/): rendered the actual `OperatorAiEditor`, `CropCanvas` and `SelectionBar` using a local simulated API. Painted a selection, confirmed the camera freezes, selected Flash 2K, entered a prompt, observed estimate $0.018/reserve $0.048, submitted a simulated queued job, and cancelled it; displayed commitment returned to zero. This checks the browser flow, not live auth, Storage or generation. The ignored fixture does not alter application routes or bypass production authorization.
- The separate [USquare panorama preview](http://localhost:3026/) contains two already requested Flash generations ($0.036 reported total). It is distinct from the editor's square masked workflow. [Video notes and primary-source research](https://chatgpt.com/space/page_08c8e1d268f48191a8993f7640330115) document findings and limits. No paid requests were made for the PR fix or editor integration checks.

### Latest checks at the R4 and Seedream implementation head

Run sequentially in the requested order, with one Vitest worker, Node heap capped at 1536 MB (DB 3072 MB), and build `CIRCLE_NODE_TOTAL=2`. Commands below name the normal package scripts; equivalent direct Node entrypoints supplied the memory caps.

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass, zero problems |
| `npm test -- --maxWorkers=1` | 111 passed, 14 files |
| `npm run test:studio` | 19 passed, zero failed or skipped |
| `npm run test:db -- --maxWorkers=1` | 116 passed, 2 existing optional real Storage API tests skipped; PGlite simulator |
| `npm run build` | Pass, webpack; static generation used one worker |
| `git diff --check` | Pass |

Changed in this follow-up: the operator migration, SQL test, operator catalog, operator HTTP/provider test, and this result document only. No dependency/lockfile, shared viewer, cloud workspace, auth or external settings changes. No credential searches, staging migrations, deployment or merge. Browser fixture is local ignored test material. Real Supabase concurrency, real Storage and paid editor inference remain untested.

## Review R1–R3 fixes (October 19, 2026)

These respond to Codex's review of head `06413dc` ([CLAUDE_OPERATOR_AI_EDITOR_REVIEW.md](https://github.com/Nahomatnafu/openview-experiment-v01/blob/codex/operator-ai-review/docs/CLAUDE_OPERATOR_AI_EDITOR_REVIEW.md), read with `git show`; the review branch was not merged). All changes are in my scoped files: the migration and rollback, `executor.server.ts`, and the two operator-AI DB test files. The migration file was edited in place because it has never been applied anywhere; there is no staging history for it.

### R1 — claim fencing

- **Claim token.** `ai_claim_job` now issues a fresh random `claim_token` and returns it as `claimToken`.
  - Every worker transition takes it and checks it under the row lock (`app_private.ai_lock_claimed_job`, `FOR UPDATE`): `ai_job_progress`, `ai_mark_dispatched`, `ai_job_status`, `ai_fail_job` and `ai_complete_job`.
  - Progress and dispatch also require an unexpired lease and a legal state.
  - Loss of ownership raises SQLSTATE `PT410` (HTTP 410 through PostgREST).
  - Re-queuing an expired pre-dispatch claim clears the token.
  - The token is stripped from every browser-facing job object (tested).
- **Ambiguous dispatch** (lease lapsed after sending): the job becomes `failed / unknown` and stays reserved, and is never re-claimed or re-sent.
  - Only the worker holding that dispatch's token can still report. Its late paid result is stored and the exact charge replaces the unknown, or `ai_fail_job` records a known charge.
  - Any other token gets PT410.
- **Executor.** It passes `p_claim` on every call. On PT410 it stops and returns `{status:"lost"}` without any further change, so a stale worker never reaches the provider.
  - After dispatch the token cannot move to another worker, so a lapsed lease only makes stage updates best-effort; `ai_complete_job` stays the authoritative fenced check.

### R2 — no silent ancestry truncation

- **Stored depth.** `ai_outputs.chain_depth` (= base depth + 1; immutable; 1–100) records how many edits an output contains.
- **Ancestry walk.** `app_private.ai_output_chain` walks the **entire** ancestry, oldest first. It fails closed (`55000`) on a missing link, a cycle, a depth that disagrees with `chain_depth`, mixed scenes or source assets, or more than 100 edits. It never returns a partial list.
- **Refuse before accepting.** `ai_create_job` validates the ancestry up front and refuses a 101st stacked edit (`54000`).
- **Claim time.** `ai_claim_job` fails a job closed with `base_unreconstructable` (released, nothing charged) if the history is damaged, and returns `baseDepth`. The executor additionally refuses unless it received exactly `baseDepth` patches.

### R3 — publication checks the whole contributing ancestry

- **Publication.** `ai_publish_variation` walks every applied scene's full ancestry. It refuses if **any** contributing output is mock, or if any quality-flagged contributor (below 4096×2048, or below the source's px/°) lacks an explicit acceptance. That includes an ancestor under a better child.
- **Creation.** `ai_create_job` refuses a real (paid) job whose base ancestry contains a mock result, so no money is spent on unpublishable work.
- **Unchanged rules.** Approval still binds the exact revision (an older revision is refused; tested). Applying anything resets approval. Publication still records a release only; originals and `space_tours` are verified unchanged.

### Signature changes (all inside this PR's own unapplied migration)

Only the service-role executor functions changed: `ai_job_progress(job, claim, stage, lease)`, `ai_mark_dispatched(job, claim, lease)`, `ai_job_status(job, claim)`, `ai_complete_job(job, claim, output, actual_usd, request_id)` and `ai_fail_job(job, claim, code, message, actual_usd)`. `ai_claim_job`'s result adds `claimToken` and `baseDepth`; outputs add `chain_depth`. There are no browser-API, shared-contract, auth, cloud, viewer, CSS, dependency or lockfile changes. The rollback was updated for the new signatures and helpers.

### Regression tests added (13)

| Test | Proves |
| --- | --- |
| SQL: stale claimant vs replacement | With A's old token: status, progress, dispatch, fail, complete and token-less calls all return PT410, both before and after B dispatches. The job stays B's. B's paid result is stored with its exact $0.1344. No job JSON shown to operators contains the token. |
| SQL: ambiguous dispatch | Expired dispatched jobs are never re-claimed and stay unknown/reserved. A random token gets PT410. The original claimant's late result is stored (actual cost), and another's late known charge is recorded. The budget reflects both. |
| SQL: 27 applied edits | The 28th claim returns all 27 patches in order (`baseDepth` 27). |
| SQL: damaged history | A depth mismatch and an injected cycle are refused at creation (`55000`); a job queued before the damage fails closed at claim (`base_unreconstructable`, released). |
| SQL: 100-edit cap | The 101st stacked edit is refused before acceptance; nothing is queued. |
| SQL: mock base | A real job on a mock head is refused. |
| SQL: mock ancestry at publish | A non-mock, high-quality, approved child over a mock ancestor is refused at publication; no release is recorded. |
| SQL: low-quality ancestor | A high-quality child doesn't certify a flagged ancestor. Publication succeeds only after the ancestor's explicit acceptance; the exact approved revision is published; originals and live tour are unchanged. |
| Executor: Codex's repro | Worker A stalls in preparation; B claims, dispatches and starts a paid generation; A resumes with a preparation failure → `lost`, job still `dispatched`, A never calls the provider; B stores its paid result ($0.1344 actual). |
| Executor: stale resume after success | A resumes after B's paid result is stored → `lost`, no provider call, no new objects, B's result and cost intact. |
| Executor: lease lapse mid-generation | A concurrent scheduled run finds nothing to re-send (job failed/unknown). A's late paid result is then stored as succeeded with its exact $0.131. |
| Executor: 27 disjoint pixel edits | The 28th edit downloads all 27 patches in order, and **all 28 edited regions are visible** in the final panorama (marker colour, mean diff > 60) while an untouched direction still matches the original. |
| Executor: mock base | Queuing a paid job on a mock head is refused. |

**Mutation checks** (temporary, reverted), 6 tried, 5 caught:
- caught: token check removed (3 tests fail); SQL ancestry truncated at 25 (3 fail); executor applies only the newest 25 patches (1 fail); publication checks the head only (2 fail); mock-base creation guard removed (2 fail).
- survived: keeping the old token on re-queue. It's defense-in-depth: a queued job allows no worker transition, so every stale call still fails with PT410.

### Results at the review-fix head (sequential, `--maxWorkers=1`)

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass, 0 problems |
| `npm test -- --maxWorkers=1` | 109 passed (unchanged) |
| `npm run test:studio` | 19 passed, 0 failed, 0 skipped |
| `npm run test:db -- --maxWorkers=1` (PGlite simulator, Node heap 3 GB) | **97 passed / 2 skipped** (was 84 / 2; +13 regressions). The skips are the existing optional real Storage API tests. |
| `npm run build` (Node heap 1 GB, `CIRCLE_NODE_TOTAL=2`) | Pass |
| `npm audit --omit=dev` | 0 vulnerabilities |

### Remaining limitations of these fixes

- **No real concurrency was run.** The interleavings are deterministic on one PGlite connection with requests serialized to mimic per-request transactions. No real two-connection Postgres/PostgREST run, real Supabase migration or real provider call. The row lock, the token check under that lock and `FOR UPDATE SKIP LOCKED` claiming are the mechanisms, but they aren't proven under real parallel load.
- **Storage objects.** A stale worker never uploads (it loses ownership before dispatch). An orphan is only possible for the current owner if access is revoked between its pre-store check and completion (unchanged from before).
- **Edit depth.** Edits are capped at 100 per scene per design, and the executor still rebuilds every patch on each job. Time and memory for long chains on 11904×5952 originals are unmeasured.
- **Ancestor quality acceptance.** A flagged ancestor needs acceptance even if a later edit fully covers it. That is deliberately conservative; the system doesn't infer coverage.

## Plain-English result

An operator-only AI editor now exists at `/operator/spaces/<spaceId>/edit?sceneId=<optional>`.

**Selecting and prompting.** The operator picks a draft design and a scene, aims an isolated perspective view (yaw, pitch and field of view), and paints a red selection. Brush tools are add and subtract, with size, undo and clear. After painting, a small floating bar appears next to the selection with a prompt, model choices showing native output size and estimated/reserved cost, and Generate, Remove, Cancel and Deselect. On phones the bar becomes a bottom panel that respects the safe area. The prompt and selection are kept when anything fails.

**Generation.** Each request becomes a durable private job in the database. A separately authenticated executor endpoint processes one job per call, and a scheduler must call it. Each job:
- Cuts the view from the **native original** and sends the model the view plus a red guide (and optional views of the same room).
- Validates the returned image's bytes, then blends it back through a feathered mask, wrapping across the 0/360° seam and handling poles.
- Stores the raw generated master, a **lossless patch** and a viewing copy privately. Original bytes are never re-encoded, and every pixel outside the selection is byte-identical (tested).

**Review and release.** Results are drafts. Applying a result to a design, client approval of that exact revision, operator quality acceptance and publication are four separate, audited steps. Publication only records a release; the live tour is never changed by this slice.

**Default and real generation.** The default provider is a clearly labeled **mock** (a tinted copy). The database refuses to publish or quality-accept mock results. A server-only OpenRouter adapter exists, but **no paid call was made**. If no executor or scheduler is configured, the UI and API say generation is unavailable and nothing is queued.

**Not proven.**
- Nothing here ran against real Supabase, real Storage, real OpenRouter or a real browser session with data.
- The original implementation had no browser test. The R4 follow-up adds the limited local component fixture smoke described above; no authenticated live backend session was tested.
- The database and executor tests use the existing PGlite simulator.

## Changed paths (all within the contract's Claude scope)

```
docs/CLAUDE_OPERATOR_AI_EDITOR_RESULT.md
src/app/api/operator/ai/[[...path]]/route.ts
src/app/operator/spaces/[spaceId]/edit/page.tsx
src/components/operator-ai/{OperatorAiEditor,CropCanvas,SelectionBar}.tsx, api.ts, layout.ts, layout.test.ts, operator-ai.module.css
src/lib/operator-ai/{geometry,mask,composite,catalog}.ts, {config,providers,output,executor,service,repository,http}.server.ts, geometry.test.ts, http.test.ts
supabase/migrations/20261020000000_operator_ai.sql
supabase/rollback/20261020000000_operator_ai.down.sql
supabase/tests/operator-ai.test.ts, operator-ai-executor.test.ts
```

Unchanged (verified with `git diff` against the base): package.json and the lockfile, next.config.ts, env config, `src/lib/model.ts`, Viewer, CloudWorkspace, `/spaces/**`, global/brand CSS, all existing migrations and tests, auth/session/cloud code and the local Studio. No dependency was added.

## Authorization (every sensitive route)

| Layer | Check |
| --- | --- |
| Session | `getVerifiedRequestSession` (strict after integration). Anonymous gets JSON 401, never a login page. |
| App | Mutations need a same-origin Origin (`isSameOriginMutation`, scheme-aware). Operator routes require aal2. Bodies are JSON only, ≤ 300 KB. Camera, mask, prompt (≤ 2000 characters), request key, reference scenes (≤ 4, UUIDs only) and model (catalog only) are validated before any database call. |
| Database | Every function checks as the caller: `ai_can_generate` = aal2 **and** `has_tenant_permission(tenant,'ai.generate')` (staff + active, unexpired, unrevoked tenant assignment) **and** `has_space_permission(space,'space.read')` **and** the space belongs to the tenant. Client owner/editor/reviewer never hold `ai.generate` (tested). |
| Re-checks | At claim, at `ai_mark_dispatched` (the last checkpoint before a billable call), before storing (`ai_job_status.authorized`) and at `ai_complete_job`. The executor re-checks the **recorded requesting operator** by setting that actor's claims, the same pattern as `complete_space_asset`. Approval checks `review.approve` (existing owner/reviewer grant); publication checks `release.publish` + aal2 (operator only). |
| Executor credential | `OPENVIEW_AI_EXECUTOR_SECRET` (≥ 32 characters, constant-time compare) only lets the endpoint claim jobs an authorized operator already queued. It cannot create jobs, choose inputs or skip the actor re-check. The service key is used only by the executor, for the `ai_*` executor RPCs and private object read/write. |
| Responses | `private, no-store`. Storage keys and tokens are never returned; images go out as 5-minute signed links created with the caller's JWT (Storage RLS: `media.read`). |

Every page check is mirrored in the API and the database, so a missing UI path is not the authorization.

## Data model (`20261020000000_operator_ai.sql`, additive)

**A deliberate change from the plan:** tables live in `app_private` (never exposed by PostgREST, **no table grants to any client or service role**). Everything goes through SECURITY DEFINER `public.ai_*` functions that return `jsonb`, and there are no FKs to foundation tables; tenant and space are derived from `public.spaces` inside each function. The reasons:
1. There's no RLS policy surface to misconfigure.
2. The frozen simulator test that rolls back the foundation and re-applies every migration keeps passing without edits. Policies or FKs on `spaces`/`tenants` would have broken it.
3. Job and cost records survive space deletion for reconciliation, like `audit_events`.

| Table | Contents |
| --- | --- |
| `ai_models` | Seeded price list (authoritative for reservations; the caller never supplies prices). |
| `ai_budgets` | Per tenant: monthly cap, per-job cap, max concurrent jobs. Set only by an MFA platform admin (`ai_set_budget`). No row means generation is refused. |
| `ai_variations` | Draft design: a verbatim snapshot of an exact `space_tours` revision (scene IDs, names, exact original filenames, asset IDs, every hotspot), plus `revision` and approval status. |
| `ai_variation_scenes` | The currently applied output per scene. |
| `ai_jobs` | Durable job: inputs, real `stage`, attempts, lease, `cancel_requested`, idempotency key, and the separate `estimated_usd` / `reserved_usd` / `actual_usd` and `cost_status` (reserved/actual/unknown/released), currency, provider request ID. |
| `ai_outputs` | Immutable: master path, sha256, native dimensions and encoding; patch tile path and offset; viewer path; source vs patch px/°; quality flags; `is_mock`. |
| `ai_quality_acceptances`, `ai_releases` | Explicit acceptance notes and release records. |

**Budgets and concurrency.** `ai_create_job` locks the tenant budget row (`FOR UPDATE`) before the idempotency lookup. A repeated key returns the same job with no extra reservation; a key reused with different inputs is refused. It then enforces the concurrency cap, the per-job cap and month-to-date reserved + unknown + actual ≤ the monthly cap. Unknown charges stay reserved until `ai_reconcile_cost`.

**Cancellation.** Queued or claimed work is cancelled and released. Dispatched work gets `cancel_requested`; the charge stays reserved, the result is discarded and the actual cost is still recorded.

**Leases and retries.** An expired lease before dispatch is retried, up to 3 attempts. An expired lease **after** dispatch becomes failed with an unknown cost and is never auto-redispatched, because the provider has no idempotency key.

**Optimistic concurrency.**
- New jobs must start from the scene's current applied output (`expectedBaseOutputId`).
- Applying a result needs `expectedRevision` and refuses results made from an older base, so one edit can't silently discard another.
- Applying anything resets approval.
- Approval and publication bind to an exact revision (PT409 on conflict).

**Rollback.** It refuses while any AI job, design, output, release or budget exists, never touches Storage, and must run **before** the cloud tour rollback.

## Geometry, compositing and quality

- **Projection.** Ported from the Studio (`scripts/room101-ai/geometry.mjs`, `mask.mjs`) into isomorphic TypeScript: perspective crop with yaw/pitch/FOV, bilinear sampling with seam wrap and clamped poles. The mask is stored in crop-normalized coordinates with feathering and subtract-in-paint-order.
- **Footprint.** Seam-wrapping or full-width when the view contains a pole. Tests sweep every pixel to show the footprint contains the whole crop.
- **Composite.** The generated crop is projected back only where the feathered mask weight > 0. The result is an RGBA patch tile whose alpha is the weight; untouched pixels keep alpha 0. The executor rebuilds iterative edits as original + earlier patches (tested by mutation).
- **Viewer derivative.** Uses the existing rule: ≤ 4096 wide, JPEG q92 4:4:4, never enlarged.
- **Output validation.** The real bytes must be PNG/JPEG/WebP (an SVG/HTML payload is rejected); also single frame, no EXIF rotation, square within 1% (cropped, not stretched), 512–8192 px, ≤ 40 MB and not blank. Output that fails validation is never stored.
- **Quality flags.** Panorama below 4096×2048, and **patch angular density below the source's** (for example, a 2K crop at 90° has ~17.9 px/° versus ~33 px/° in an 11904-wide original). Publication requires an operator acceptance note for every flagged output. Nothing is upscaled to hide missing detail.
- **Cross-view consistency.** Up to four other scenes are sent as reference images with explicit "same room, don't copy the camera" instructions. **This is not automatic consistency.** Identity, geometry and seams need human review in every view.

## Models (verified October 19, 2026 from primary sources)

Sources: OpenRouter `GET /api/v1/models` and `GET /api/v1/images/models/<id>/endpoints`, and OpenRouter's image-generation docs (`POST /api/v1/images`, `input_references`, `resolution`, `usage.cost`). Tokens and pixels per image come from Google's Gemini pricing page.

| Model ID | Tiers | Native 1:1 output | Output price used | Estimate (1K / 2K / 4K) |
| --- | --- | --- | --- | --- |
| `google/gemini-3-pro-image` | 1K/2K/4K | 1024 / 2048 / 4096 px | $0.00012/token; 1120 / 1120 / 2000 tokens | $0.1344 / $0.1344 / $0.24 |
| `google/gemini-3.1-flash-image` | 1K/2K/4K (+512 unused) | same | max endpoint $0.000066/token; 1120 / 1680 / 2520 tokens | $0.0739 / $0.1109 / $0.1663 |
| `google/gemini-nano-banana-2.1` | 1K/2K/4K | same | $0.00003/token; 1120 / 1680 / 3780 tokens | $0.0336 / $0.0504 / $0.1134 |
| `bytedance-seed/seedream-5-0-flash` | 1K/2K only | 1024 / 2048 px | $0.018/output image, free image inputs | $0.018 / $0.018 / unsupported |
| `openai/gpt-image-2` | — | — | per-token pricing, but no documented tokens per image | **listed as unavailable**: cannot reserve a hard budget |

- **Reservations.** Each reservation is the estimate plus a $0.03 allowance for input images and prompt. Large reference sets could exceed this; the excess is recorded as actual and can overshoot the cap by at most the in-flight overage.
- **Watermarks.** Google outputs carry SynthID watermarks.
- **Re-verification.** Prices and endpoints change; check them again before enabling. A test enforces that the TypeScript catalog exactly mirrors the SQL seed.

## Environment and migrations

| Name | Where | Default / meaning |
| --- | --- | --- |
| `OPENVIEW_AI_PROVIDER` | server | `mock` (default) · `openrouter` · `disabled` |
| `OPENROUTER_API_KEY` | server only | Needed only for `openrouter` |
| `OPENVIEW_AI_EXECUTOR_SECRET` | server only | ≥ 32 random characters; the scheduler sends `Authorization: Bearer …` |
| `OPENVIEW_AI_SCHEDULER` | server | `vercel-cron` · `supabase-cron` · `qstash` · `manual` (development only; labeled in the UI) |
| `SUPABASE_SECRET_KEY` | server only | Existing variable; used by the executor only |

Without the secret, the scheduler and the service key, generation is unavailable (HTTP 503 with an explanation).

Migration: `supabase/migrations/20261020000000_operator_ai.sql`; rollback `supabase/rollback/20261020000000_operator_ai.down.sql`.

**Scheduler requirement:** something durable must `POST /api/operator/ai/executor` repeatedly (e.g. every minute). Each call processes at most one job within `maxDuration = 300` s; the provider call aborts at 200 s. Options: Vercel Cron (per-minute needs a paid plan), Supabase `pg_cron` + `pg_net`, or Upstash QStash. Nothing is configured. Note that `after()` in Next does not survive the function and is not used.

## Exercising the mock UI (local, synthetic data only)

1. Use a disposable local Supabase (`supabase start`) and apply all five migrations in order. Do not use shared staging until Codex reviews.
2. Seed synthetic data: a tenant, a space with a saved tour of ready assets, a `platform_staff` operator enrolled in TOTP, an unexpired `operator_assignments` row, and a budget (as an MFA admin, `select public.ai_set_budget('<tenant>', 5, 1, 2)`).
3. `.env.local`: the two `NEXT_PUBLIC_SUPABASE_*` values, a local `SUPABASE_SECRET_KEY`, `OPENVIEW_AI_PROVIDER=mock`, `OPENVIEW_AI_SCHEDULER=manual` and a random `OPENVIEW_AI_EXECUTOR_SECRET`.
4. `npm run build && npm start`. Sign in as the operator, complete MFA, then open `/operator/spaces/<spaceId>/edit`.
5. Create a design, pick a scene, choose **Brush +**, paint, type a prompt, keep the mock model and press **Generate**. The job shows **Queued**.
6. Run the executor once per job:
   `curl -X POST -H "Authorization: Bearer $OPENVIEW_AI_EXECUTOR_SECRET" http://localhost:3011/api/operator/ai/executor`.
   The panel shows each real stage, then the MOCK result with its quality flags.
7. **Apply to draft** works. Publishing a mock result is refused by the database, as intended.

## Original implementation checks historical

| Check | Result |
| --- | --- |
| `npm run typecheck` | Pass |
| `npm run lint` | Pass, 0 problems |
| `npm test` | **109 passed** (76 existing + 33 new: geometry/compositing 11, API/config/provider/catalog 15, UI layout 7) |
| `npm run test:studio` | 19 passed, 0 failed, 0 skipped |
| `npm run test:db` (PGlite simulator) | **84 passed / 2 skipped** (60 existing + 24 new: 17 SQL authorization/budget/lifecycle, 7 executor-against-real-SQL). The 2 skips are the existing optional real Storage API tests (unconfigured). |
| `npm run build` | Pass. `/api/operator/ai/[[...path]]` and `/operator/spaces/[spaceId]/edit` are dynamic; `/` stays static |
| `npm audit --omit=dev` | 0 vulnerabilities |
| Runtime smoke (`next start`, no Supabase config) | Anonymous editor page → login redirect preserving `sceneId`; bad space ID → 404; API → JSON 401 `no-store`; wrong executor secret → 401; correct secret without a service key → 503 with the "no durable executor" explanation; editor page sends `no-referrer`, `DENY` and `no-store` |
| Mutation checks (temporary, reverted) | 10 SQL/executor/API/compositing guards weakened, **9 caught**. The survivor (`weight <= 0` → `< 0`) is equivalent, because alpha 0 is skipped on the next line. Separately, skipping the patch-chain rebuild was caught by the strengthened executor test. |

**What the tests cover:**
- **Access denial:** anonymous callers; owner, editor and reviewer roles; staff without MFA, without a grant or with an expired grant; another client's operator; foreign spaces.
- **Exposure:** AI tables are unreachable directly, even for the service role.
- **Designs:** a design copies the tour verbatim and never changes `space_tours`.
- **Budgets:** idempotency and key reuse; database-only prices; unknown and gpt-image-2 models refused; monthly, per-job and concurrency caps; missing budgets; admin-only budgets.
- **Input bounds:** camera, mask size, prompt and references.
- **Executor:** service-only executor functions; revocation before dispatch, at dispatch and during generation (nothing stored, charge recorded).
- **Cancellation and charges:** queued vs dispatched cancellation; expired leases never re-dispatched; bounded retries; unknown cost reserved until reconciled; output paths limited to the job's own exact names; missing objects.
- **Release steps:** apply/approve/accept/publish separation with exact revisions; stale-base refusal; mock never publishable; audit trail; rollback refusal and clean re-apply.
- **Executor end-to-end:** real stage order; originals byte-identical; untouched pixels byte-identical after rebuild; viewer never enlarged; iterative edits; provider rejected (not billed) vs unreachable (unknown); invalid outputs (SVG, blank, non-square) never stored; tampered original refused before any provider call.
- **API:** CSRF/Origin, MFA, JSON-only and size limits, error mapping, no paths or tokens in responses, executor secret.
- **OpenRouter adapter:** fixed endpoint, request shape, failure classification and no key in messages.

## Limitations and gaps (honest)

1. **No real-provider editor evidence:** no real Supabase, Auth/MFA tokens, Storage, signed URLs or OpenRouter call through this editor. Separate USquare full-panorama Flash calls returned `usage.cost`; that is not a live editor integration test. Missing reported costs remain unknown until reconciled.
2. **Limited browser evidence:** the R4 local component fixture covers brush selection, Flash selection, prompt, simulated queue and cancellation. Authenticated backend integration, phone bottom panel, touch behavior and broader focus handling still need testing.
3. **Budget race:** protected by a row lock, but the single-connection simulator cannot prove concurrent behavior. A two-connection real-Postgres test is needed.
4. **Performance and memory are unmeasured** on real 11904×5952 originals (~212 MB RGB decode, plus patches, plus CPU perspective/compositing at 4K). Give the AI function ≥ 2–3 GB and measure against `maxDuration`.
5. **Editing is one square perspective view per job:** large or wrap-around edits need several jobs, and there's no cube-face whole-room pass. Pole footprints are handled, but nadir/tripod geometry is not repaired automatically.
6. **Preview vs final:** the preview is rendered from the 4096 viewer copy, while generation uses the native original. The preview overlay and the server mask raster (1024²) can differ by about a pixel at edges.
7. **Orphaned objects:** if access is revoked in the instant between the pre-store check and `ai_complete_job`, uploaded objects under `ai/<job>/` are left unreferenced. Large patches over 50 MB fail honestly.
8. **Not built:** client review UI, release viewer, reconciliation tooling and budget admin UI (see the proposals below).
9. **Mock output** is a tint, not an image edit. Google outputs are SynthID-watermarked.

## Proposed shared-contract changes (not implemented; for Codex)

1. **Discovery:** link each active assignment on `/operator` to `/operator/spaces/<spaceId>/edit` for that tenant's spaces.
2. **Client review** in `/spaces/**`: show drafts via `GET /api/operator/ai/spaces/:id` (review state; signed links) and approve with `POST /api/operator/ai/variations/:id/approve {expectedRevision}`.
3. **Release viewing:** load `ai_releases` (original + patch chain, or the stored viewer copies) in the shared tour viewer with an "AI design" label and rollback.
4. **Deployment config:** add a scheduler plus `vercel.json` cron (if Vercel) and function memory/duration for `/api/operator/ai/[[...path]]`, using the environment variables above.
5. **Operations:** reviewed Storage cleanup for `ai/` paths (orphans, rejected drafts), an OpenRouter generation-cost reconciliation job calling `ai_reconcile_cost`, and an admin budget screen calling `ai_set_budget`.

## Codex review handoff

- **Start with** the migration. It's additive and fully RPC-mediated; tables live in `app_private`, so focus on the `ai_can_generate` and `ai_actor_can_generate` checks and the budget lock in `ai_create_job`.
- **Then** `executor.server.ts` (checkpoint order: claim → mark_dispatched → provider → job_status → upload → complete) and `http.server.ts`.
- **On staging**, after review only: apply the migration, then run synthetic operator / client / revoked-grant tests with real JWTs, a real Storage round trip, a two-connection budget race, and one approved, capped real OpenRouter comparison.
- **Before any client publication:** a human image-quality and seam review.

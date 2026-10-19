# PR 8: operator AI editor review

Reviewed October 19, 2026 by Codex. PR: https://github.com/Nahomatnafu/openview-experiment-v01/pull/8. Exact reviewed head: `06413dcb441aeafe7d2866573baf565a9bec4df7`.

## Plain-English result

Keep the PR draft and unmerged. The operator editor now has a red selection brush, a floating prompt, model choices, durable jobs, a cost ledger and saved draft variations. Originals remain separate. The existing local checks pass, but three extra synthetic tests reproduce defects the current suite misses:

1. A stalled background worker can invalidate the result of the worker that replaced it. A paid image can be lost and its exact cost left unknown.
2. After 26 applied edits to one scene, the next generation silently drops the oldest edit from its starting image.
3. Applying a real generation over a mock result allows the mock content to pass the publication check.

These are implementation findings, rather than the already documented unfinished integration work. The deployed phone viewer is unchanged. No new paid generation, real migration, deployment or merge was performed for this review.

## Actionable findings

### R1 — P1: fence every worker mutation to the current claim

Location: `supabase/migrations/20261020000000_operator_ai.sql:732–747`, also `555–658` and `674–680`; executor callers in `src/lib/operator-ai/executor.server.ts`.

Claims have a lease expiry and an attempt count, but every subsequent worker RPC takes only the job ID. When worker A's preparation lease expires and worker B claims the job, A can still report a failure, extend B's lease, or dispatch using B's current claim. In the reproduced sequence, B reaches `dispatched`, then A calls `ai_fail_job` for its own preparation failure. The RPC changes B's job to `failed/unknown`; B's eventual successful completion is refused with "Job is not awaiting a result". A paid result is discarded.

Return an unguessable claim token (or an equivalent fenced attempt identifier) from claim and require it on progress, dispatch, failure and completion. Check it under the row lock, including expiry and legal transition checks. An old worker must have no effect on a replacement claim, and must never make a billable call after losing ownership. Propagate ownership through the executor and cover the stale failure/dispatch/completion interleavings. The local reproduction is a deterministic interleaving, not evidence of a real two-connection Postgres concurrency run.

### R2 — P2: never silently truncate the patch ancestry

Location: `supabase/migrations/20261020000000_operator_ai.sql:594–607`.

The recursive query stops at depth 25 but only rejects a chain of length zero. Jobs may be applied indefinitely. After 26 successful, applied outputs, the 27th job receives only the newest 25 patches. The executor reconstructs from the original plus this incomplete list, so the oldest retained edit disappears—even outside the new selection. The source hash still passes because the immutable original is correct.

Traverse the full valid ancestry with cycle protection, compact it into a verified lossless base, or refuse further edits explicitly before accepting a job that cannot preserve its base. A safety depth limit must fail closed; it must not yield an incomplete image. Test more than 25 disjoint edits and reconstruction of all previously changed regions.

### R3 — P2: validate the entire applied ancestry before publication

Location: `supabase/migrations/20261020000000_operator_ai.sql:534–540`.

Publication checks only the current scene output's `is_mock` and quality flags. A real child result incorporates its base patches, including a previously applied mock tint, but the child is marked non-mock because its own provider is real. The reproduced sequence (mock → apply → real child → apply → quality acceptance → client approval → publish) succeeds while a mock output remains in the rendered chain.

Check every contributing ancestor for mock provenance and required quality acceptance, or prevent a real job from using a mock base. Current-result quality acceptance alone cannot certify a separate contributing ancestor. Add mixed mock/real ancestry tests; also cover a low-density ancestor followed by a higher-density child.

## Independent verification at the exact head

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed |
| `npm run lint` | Passed |
| `npm test -- --maxWorkers=1` | 109 passed |
| `npm run test:db -- --maxWorkers=1` | 84 passed, 2 skipped |
| `npm run test:studio` | 19 passed |
| `npm run build` | Passed; one page-data worker |
| Additional isolated SQL reproductions | 3 passed by asserting the faulty behaviors described above |

Dependencies were reused from the existing checkout only after verifying identical package-lock SHA-256 values; no dependency or lockfile change. Checks were sequential and the build used `CIRCLE_NODE_TOTAL=2` and a 1 GB JS heap limit to reduce memory pressure.

The database checks used local PGlite with simulated Supabase Auth/Storage. The two optional real Storage API tests were skipped. Additional reproduction fixtures are ignored local review files in `private-fixtures/review/`, not shared property data. Passing these probes demonstrates the bugs; it does not certify the behavior as correct.

Not verified in this review: real Supabase/PostgREST and Storage for the new migration, real two-worker concurrency, browser brush/mobile interaction, actual provider calls from the hosted executor, 11904×5952 server memory/duration, scheduler invocation and timeout behavior. No claim of production readiness or comprehensive security certification.

## What still needs integration after these fixes

- Provision a durable scheduler with the right HTTP method/authentication and measured function resources. An environment setting by itself does not create a scheduler.
- Give the intended operator MFA and a reviewed, expiring access grant; the owner's existing tenant-owner account has no AI operator powers automatically.
- Add a client review screen and a release viewer. The PR records publication but intentionally does not update the live tour. A client cannot complete the whole approval/viewing flow through this PR alone.
- Connect room groups, matched viewpoints and the comparison pipeline. This PR edits one viewpoint per job; references provide context but do not automatically edit both photos or guarantee consistent furniture or geometry.
- Reconcile the current catalog with the separately tested models and routes, including OpenAI `gpt-image-2.5-sunburst` and Gemini 3.1 Flash Image. The existing local comparison evidence is separate from testing the new hosted executor.
- Preserve the reviewed viewer proportions, phone motion, original filenames, hotspot controls and protected private downloads during integration. Keep originals and generated files out of Git.
- Add actionable expired-link handling and verify image switching/failed loads before enabling paid editing; the canvas currently retains its previous source while a new image loads.

## Prompt to paste into Claude Code

```text
Continue on codex/claude-operator-ai-editor and update existing draft PR #8. Do not merge or deploy it. Fetch origin first; confirm origin is Nahomatnafu/openview-experiment-v01 and show the current branch/head. Read AGENTS.md, the existing operator AI handoff/parallel contract, your result document, and docs/CLAUDE_OPERATOR_AI_EDITOR_REVIEW.md from origin/codex/operator-ai-review. Read that review document using git show or copy just the document; do not merge the review branch into your implementation branch.

Fix R1, R2 and R3 from Codex's review:

R1: Fence each executor claim. Return a claim identity and require the current identity on every worker transition. A stale claimant must be unable to fail, dispatch, extend or finalize its replacement's job. Verify expiry, owner and legal state under lock, propagate the claim through executor calls, and preserve conservative unknown-cost accounting after ambiguous dispatch. Add deterministic stale-worker interleavings, including a successful paid replacement result arriving after the original worker resumes. Do not claim real multi-connection behavior unless actually run.

R2: Remove silent truncation at 25 base patches. Preserve all contributing edits or explicitly refuse before accepting work that cannot reconstruct its exact base. Use cycle/limit checks that fail closed. Test at least 26 previously applied disjoint patches and ensure none disappears in the next edit.

R3: Enforce publication restrictions across the complete contributing ancestry, or disallow mixing real work with mock bases. Test mock->real publication refusal and a low-quality ancestor followed by a high-quality child. Existing approval must still apply to the exact revision, and originals/live tours must stay unchanged until the separately reviewed release path.

Stay inside your existing operator AI files, migration, tests and result doc. Coordinate any shared-contract signature changes in the result doc. Do not change the shared viewer, cloud workspace, auth, global styles, dependencies or lockfile. No credential searching, external account changes, emails, paid API calls, staging migrations or deployments.

Run typecheck, lint, app tests, Studio tests, database simulator tests and production build sequentially with bounded workers/memory. Update CLAUDE_OPERATOR_AI_EDITOR_RESULT.md with the exact fixes, regression results, remaining limitations and head SHA. Keep PR #8 draft and report it back to me for Codex to review again.
```

# PR 8: second operator AI review

October 19, 2026. Reviewed exact head `c016f92b9a1c5d45d0655ac1521d8c9ba4593461` (implementation `d501b07722180870f62f032162f0bbddf3328a1a`). [PR 8](https://github.com/Nahomatnafu/openview-experiment-v01/pull/8) remains draft and unmerged. [First review](https://github.com/Nahomatnafu/openview-experiment-v01/blob/codex/operator-ai-review/docs/CLAUDE_OPERATOR_AI_EDITOR_REVIEW.md).

## Plain-English result

Claude fixed all three original defects. Independent local tests confirm an old worker cannot invalidate its replacement's paid result, the next edit receives all 26 previous patches, and paid generation cannot build on mock pixels. The full suite also covers ancestor publication/quality checks, 27 disjoint pixel edits, the 100-edit limit and late paid-result storage.

One additional accounting edge case remains: if an expired job's charge has already been reconciled, a late result that carries no cost replaces that known amount with unknown. Fix this before enabling paid hosted generation. This is not an authentication bypass or a regression in the three original scenarios. Unaffected mock/UI integration can proceed separately.

## R4 — P2: keep reconciled charges when late results lack a cost

Location: `supabase/migrations/20261020000000_operator_ai.sql:772–774`, in `public.ai_complete_job`. The new late-result acceptance at lines 768–769 makes this interleaving possible. Review `ai_fail_job:840–845` as well for an explicit policy on conflicting late versus reconciled known costs.

`ai_complete_job` unconditionally derives `cost_status` and `actual_usd` from the worker's incoming `p_actual_usd`. A legitimate late worker can omit that amount: the provider adapter explicitly permits a missing `usage.cost`, and post-dispatch timeout recovery now allows that worker to finalize after `ai_reconcile_cost` has already recorded an actual charge.

Reproduced locally using the actual revised migration and restricted service role:

1. Create a real-provider 4K job with a database reservation of $0.27; claim and dispatch with its valid token.
2. Expire its lease, then invoke the scheduler's claim function. The job becomes `failed / unknown` and retains its claim token.
3. Reconcile the charge through `ai_reconcile_cost(job, 0.77)`. The job now has `cost_status = actual`, `actual_usd = 0.77`.
4. Upload synthetic output records, then complete the original claim with a valid output and **null** cost.
5. The output is successfully stored, but the returned job has `cost_status = unknown`, `actual_usd = null`. The monthly commitment calculation then uses the $0.27 reservation instead of the known $0.77 charge, understating spend by $0.50.

The independent regression expecting the cost to stay actual fails: **expected `actual`, received `unknown`**. All three independent original-defect regressions pass in the same run. Synthetic images/rows only; no provider call or shared database used.

Fix under the existing row lock: a missing late cost must not erase an already reconciled actual amount, including zero. Define precedence for a conflicting non-null late amount rather than silently replacing reconciled accounting. Keep conservative holds when neither source knows the charge. Verify returned job values, budget commitment and relevant audit evidence. A provider result and a reconciled charge should not have to arrive in one particular order to keep correct accounting.

## Independent checks

| Check | Result at c016f92 |
| --- | --- |
| Typecheck | Pass |
| Lint | Pass |
| App tests, one worker | 109 passed |
| Database simulator tests, one worker | 97 passed, 2 skipped |
| Studio tests | 19 passed |
| Production build | Pass; one page-data worker |
| Additional independent R1/R2/R3 probes | 3 passed |
| Additional late-cost preservation regression | **1 failed**, R4 above |

Dependencies/lockfile unchanged. Verification used the existing identical-lockfile dependency junction and bounded worker/heap settings. No changes to Claude's implementation, user images, hosted tours, credentials, cloud settings or staging migrations. No paid calls, deployment or merge.

Remaining integration evidence still required: real Supabase/PostgREST/Storage, real multi-connection worker/budget races, native-size memory/duration, scheduler configuration, brush/mobile browser checks and the client approval/release viewing flow. Local simulator success does not establish those behaviors.

## Prompt to paste into Claude Code

```text
Codex reviewed PR #8 at c016f92b9a1c5d45d0655ac1521d8c9ba4593461. R1, R2 and R3 now pass its independent regressions. Continue on codex/claude-operator-ai-editor and keep the existing PR draft and unmerged.

Fetch origin. Read docs/CLAUDE_OPERATOR_AI_EDITOR_REVIEW_R2.md from origin/codex/operator-ai-review-r2 using git show; do not merge the review branch. Fix only R4: ai_complete_job currently overwrites an already reconciled actual charge with unknown when the original worker returns late with p_actual_usd=null.

Reproduce: real-provider job -> claim/dispatch -> expire lease -> claim sweep marks failed/unknown -> ai_reconcile_cost(job,0.77) -> original claimant completes with valid synthetic output and null cost. The image is stored, but cost_status becomes unknown and actual_usd null; its $0.27 reservation replaces the known $0.77 in the budget. Preserve reconciled actual accounting under the row lock. Include actual cost zero and an explicit, documented precedence rule for conflicting non-null late values; review late ai_fail_job too. Test budget commitment and audit evidence as well as returned job values. Unknown charges must remain conservatively reserved when neither source knows the cost.

Keep all existing claim fencing, complete ancestry, publication and authorization checks. Stay within your operator AI migration/tests/result document; no shared viewer, cloud workspace, auth, dependency or lockfile changes. No credential searching, external settings, emails, paid requests, staging migrations or deployment.

Run checks sequentially with bounded memory: typecheck, lint, app, Studio, DB simulator and production build. Update the result document, push the fix to the same PR, and report the exact head and results for Codex review.
```

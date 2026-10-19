# AI editor / viewer parallel contract

October 19, 2026. Integration owner Codex. Shared starting branch `codex/operator-ai-parallel-base` includes c40330b (working hosted auth/private tours) and this handoff. The previous parallel auth contract is historical.

| Owner | Branch | Exclusive scope |
| --- | --- | --- |
| Codex | `codex/tour-editor-redesign` | Viewer/CloudWorkspace, shared panorama/global/brand/auth-shell styles, `/spaces/**`, image management, filmstrip, hotspot controls, phone motion/fullscreen, shared task/status docs and deployment |
| Claude | `codex/claude-operator-ai-editor` | NEW `src/app/operator/spaces/[spaceId]/edit/**`, `src/app/api/operator/ai/**`, `src/components/operator-ai/**`, `src/lib/operator-ai/**`; additive `supabase/migrations/20261020000000_operator_ai.sql` plus matching rollback and `supabase/tests/operator-ai*.test.ts`; `docs/CLAUDE_OPERATOR_AI_EDITOR_RESULT.md` |
| Frozen; coordinate first | Codex | existing auth/session/permission/cloud contracts and SQL, `src/lib/model.ts`, shared Viewer props, local Studio, package/lockfile and Next/Vercel/env configuration |

Claude may add scoped tests in its directories. Route spaceId and optional sceneId are untrusted; validate access/ownership. No shared viewer or operator-home edit is necessary. Codex adds discovery after review. Missing UI is not authorization.

Existing grants stay unchanged: `ai.generate` and `release.publish` require operator authorization, MFA and an expiring tenant grant. Staff alone is insufficient. `review.approve` follows its existing owner/reviewer policy. No client AI permission. New schema must be tenant/space-scoped, RLS-protected and additive; rollback must refuse destruction of existing media.

Variations preserve engine-independent scene IDs/connections and exact source names. Private immutable asset/finalizer/optimistic revision contracts are frozen. Generated draft media stays separate from the original graph until a reviewed publication path is integrated. Propose necessary RPC/pipeline changes rather than weakening immutability.

Provider code is server-only; default mock/disabled. Real generation requires durable execution, atomic cost reservation/reconciliation, reviewed staging migrations and quality acceptance. Codex alone configures secrets, applies migrations, checks the real provider and deploys. No PR merges or marketing-domain changes in this slice.

Owner clarified phone preference: moving the phone itself to look around by default, subject to browser permission. Codex owns this. Claude's brush editor must not move the camera under a selection.

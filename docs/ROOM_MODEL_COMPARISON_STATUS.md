# Room comparison checkpoint

**Update: the local comparison is now complete. Read [the results and integration notes](ROOM_MODEL_COMPARISON_RESULTS.md).** Both viewpoints exist for OpenAI and the explicitly labeled Gemini Nano Banana 2 alternative. Confirmed cost $0.408936; retained unknown holds $3, combined below the $5 cap. All required checks passed after continuation. Hosted room editing remains separate and unimplemented on this branch. The following records the earlier interruption for audit history, not the current completion status.

October 19, 2026. Work in progress on `codex/room-model-comparison`, separate from Claude's operator editor and deployed viewer correction (draft PR #7). No shared cloud/auth/schema/dependency/lockfile changes.

Additive room planning snapshots only a room's viewpoints and rejects ambiguous assignments, stale revisions/hashes, incomplete candidates, cross-room outputs and incompatible master dimensions. It does not authorize, persist or publish anything and is not connected to hosted UI.

Projection now includes explicit yaw/pitch/roll, rectangular crops, seam/pole handling and conservative spherical bounds. Seven deterministic projection/budget tests pass, with independently specified rays, protected pixels, planar reference fitting and unknown-cost/retry guards. Same-art deterministic proof inspected in both Room 101 original-size panoramas; source photos/private outputs remain ignored. The same physical frame above the coffee cabinet was manually matched; glass reflections differ by viewpoint.

## Interrupted paid test

Owner allowance: **$5 TOTAL**. Four named requests reserved at $1.25 each, exclusive local lock, one image per call, no automatic retry. Application reservations are conservative accounting, not a provider-enforced dollar cap.

Exact discovered models: `openai/gpt-image-2.5-sunburst` (quality high) and `google/gemini-nano-banana-2.1` (2K). Same source crops, art reference, masks and prompt structure; each model's second view uses its own first output. Different provider quality controls mean native output sizes must be reported explicitly.

OpenAI Right completed for **$0.09689**: native patch **1024 × 1024**, preserved master **11904 × 5952**, 162,017 changed pixels inside the approved selection. Original-size master does not imply native generated detail at that resolution. Its visual quality review remains pending.

Desktop app exit/restart interrupted the next request. OpenAI Left was dispatched but no response/cost saved. **Keep its $1.25 held as unknown; do not retry automatically.** Gemini requests were not submitted. No completed comparison, model winner, approved variation or production-quality consistency claim.

Typecheck and lint passed before restart. The subsequent combined app-test/build command lost its completion result, so full checks and new room-planning tests remain unverified. No deployment of this branch or PR merge.

## App reliability context and safe resume

Windows: 15.7 GB usable RAM, about 0.5 GB available, about 2 GB free virtual memory. ChatGPT working set approximately 4.85 GB across 33 processes; Chrome 3.86 GB across 38. No matching Application Error/Hang/Windows Error Reporting or System resource-exhaustion event found that day. Installed app reports up to date. Memory pressure is plausible, not a confirmed crash cause; avoid overlapping builds and full-resolution image work.

Preserve the ledger/stale lock; verify no old benchmark process remains. Reconcile the dispatched request through provider activity before any retry. Missing response does not mean a free call. Resume only unsubmitted jobs through a deliberate recovery path retaining the unknown hold and $5 cap. Do not delete/recreate the ledger. Complete visual/geometry/cost review and required code checks before integration. Coordinate room persistence and adapter handoff after reviewing Claude's editor; originals, other rooms and hotspot graph remain untouched.

Sources: [OpenAI image guide](https://developers.openai.com/api/docs/guides/image-generation), [OpenRouter Image API](https://openrouter.ai/docs/guides/overview/multimodal/image-generation), [Sunburst](https://openrouter.ai/openai/gpt-image-2.5-sunburst), [Nano Banana 2.1](https://openrouter.ai/google/gemini-nano-banana-2.1).

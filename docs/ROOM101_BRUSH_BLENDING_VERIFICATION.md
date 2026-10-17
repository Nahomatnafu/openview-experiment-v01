# Room 101 brush and blending verification

October 17, 2026. Branch: codex/studio-brush-blending. Integration owner: Codex.

## Changes

- Painted masks with Brush, Erase, size, Undo, Clear; optional polygon tools. Per-view red preview includes inward edge softness. Pointer events support mouse/touch/stylus input; real-device verification remains outstanding.
- Server validates both masks before generation; visual red guide identifies the allowed region. First finished image guides the second view. OpenAI image model remains openai/gpt-image-2.5-sunburst via OpenRouter; no model switch or new account needed.
- Inward distance feather replaces the hard composite boundary. Protected pixels, including erased foreground holes, remain original. Non-square provider results are rejected instead of distorted.
- Taller viewport (740px at 1365×1000 in this browser), narrower default field of view, portrait-aware initial field of view, stacked phone controls. White ring and solid center match the provided hotspot reference; classic settings migrate in memory without changing positions.
- Cumulative pilot total, last-image cost and new two-view job cost have separate labels. Generation progress is repeated beside the action; editing controls lock during a job.

## Live image test

Saved variation: **Plant · soft-edge comparison**.
Job: be2ef4b8-74c0-4d59-bf18-833b203eee07.

Painted extra space around the detected trash can in both images, then requested a compact green plant in a warm-white tapered ceramic pot with natural floor contact. Reviewed both actual reprojected output crops and the Left panorama. The observed result has intact foliage and no obvious hard polygon cut across the object. Pot and foliage design are visually similar across the views. This is a qualitative review, not proof of physically identical 3D geometry.

| View | Provider cost | Dimensions | Changed inside mask | Changed outside mask |
|---|---:|---|---:|---:|
| Right | $0.039416 | 11904×5952 | 742,670 | 0 |
| Left | $0.047818 | 11904×5952 | 98,389 | 0 |

Total for the pair: **$0.087234**. Cumulative pilot spent: **$0.673331**, with the existing $1 unresolved reservation retained against the $10 cap. Source SHA-256 hashes match their pre-generation values. All private images and manifests remain ignored in private-fixtures.

## Exact checks

- npm run typecheck — passed.
- npm run lint — passed.
- npm test — 7 tests passed, exit 0.
- npm run build — passed, static output generated.
- npm run test:studio — 13 tests passed: existing geometry/adapter/persistence plus mask feather, protected holes, continuous brush strokes, ordered erase, malformed/oversized/crop-edge rejection and zero-feather behavior.
- node --check on app.mjs, mask-editor.mjs and server.mjs — passed.
- node scripts/room101-ai/verify-composite.mjs be2ef4b8-74c0-4d59-bf18-833b203eee07 — passed full-resolution outside-mask equality and source hashes for both views.
- Browser: paint increases selected coverage, erase decreases it, undo restores it; both-view generation; saved variation appears after reload; both panorama positions load; clicking the white-ring hotspot navigates from Left to Right.
- Browser responsive checks at 390×844 and 320×568: no horizontal page overflow; stacked mask canvases; viewer heights approximately 549px and 420px respectively. These are viewport checks, not physical-phone or real touch checks.

## Remaining limits

Earlier drafts, including the user's blue-table example, keep their old masks and composites. New behavior applies to new generations; old files were not rewritten. A tight selection can still clip a replacement. Visual reference prompting is not a native provider mask constraint. Soft blending cannot guarantee correct camera registration, reflections, perspective, foreground occlusion or cross-view geometry. Results still need review before client use.

The editor remains local and loopback-only. Secure phone access and real-device brush/rotation/performance checks are a later step. No cloud deployment or paid subscription configuration changed.

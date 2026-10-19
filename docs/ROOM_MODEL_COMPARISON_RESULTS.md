# Room 101 model comparison

The later [table-and-chairs comparison](FURNITURE_MODEL_COMPARISON_RESULTS.md) tests a larger change across both viewpoints and retains failed Gemini attempts. Its charges are added to the same aggregate $5 ledger; the artwork figures below describe the earlier experiment.

October 19, 2026. Local owner experiment complete; neither candidate is published to the cloud tour. Browser preview: **http://localhost:3021** while `node scripts/room-comparison/preview-server.mjs` is running on this computer. Private prepared images are required and remain Git-ignored.

## Quick review

**OpenAI was more consistent in this specific artwork test.** It kept the sun inside the frame and similar artwork placement in both viewpoints. Both candidates preserved convincing parts of the original glass reflection. Gemini's first view looks plausible, but its second view copied a substantially different artwork scale/placement and clipped the sun at the top. Keep that candidate unapproved. One artwork and two views cannot establish a general winner for furniture, whole-room staging or every image model.

The preview switches Original/OpenAI/Gemini/Geometry proof, preserves camera heading/tilt/zoom when changing models, shows three final perspective crops side by side, and downloads 2:1 viewing JPEGs. Right and Left are the original Room 101 positions. The captured originals and full-size output masters remain separate.

| Candidate | Exact successful model and route | Setting | Native generated patch | Both views' confirmed cost |
| --- | --- | --- | --- | --- |
| OpenAI | `openai/gpt-image-2.5-sunburst` | high | 1024 × 1024 each | $0.202122 |
| Gemini | `google/gemini-3.1-flash-image`, Google Vertex global | 2K | 2048 × 2048 each | $0.206814 |
| Geometry proof | Authored shared reference, planar projection | deterministic | shared reference texture | $0 |

**Confirmed total: $0.408936.** The exact initially requested Nano Banana 2.1 (`google/gemini-nano-banana-2.1`) could not complete through Google AI Studio; a captured response was HTTP 429 quota exceeded. The successful Gemini alternative is **Nano Banana 2**, not 2.1 or Pro. That substitution is explicitly labeled in the preview and results.

The original interrupted OpenAI Left and two unsuccessful Gemini AI Studio attempts retain conservative unknown-cost holds totaling **$3**. Confirmed spend plus those holds is **$3.408936**, within the owner's original **$5 total cap**. The final read-only key-usage snapshot reports today's usage as exactly $0.408936, matching the four successful images; no additional failure charge was posted at that check. Holds are not claims of actual charges. No automatic retry occurred: continuation plans separately budgeted the replacement and alternative endpoint while retaining old holds. Do not discard the ledger or silently reuse attempted request IDs.

## Controlled method and preservation

Both models received the same 1536 × 1536 perspective source crops from immutable 11904 × 5952 originals, the other viewpoint, one authored art reference and identical frame-interior selection guides. The second view additionally used that model's own completed first view. Settings differ because the endpoints expose different controls; this is not a native-resolution-matched benchmark.

The selected physical object is the frame above the coffee cabinet, manually matched using its room location. Glass reflections differ greatly between positions, so matching only the artwork pixels would be unreliable. No paid object detection was run for this test.

Generated patches are projected into the original panorama only inside the approved mask. Four AI masters and two deterministic masters retain **11904 × 5952** dimensions. An independent full-image scan compared every decoded RGB pixel with its source and found **zero changed pixels outside the approved selection in all six masters**. Original file SHA-256 checks still match. This preservation claim applies to lossless PNG masters, not byte identity of JPEG delivery images.

Original and edited viewing JPEGs all use **4096 × 2048, quality 95, sRGB, 4:4:4**. The generated region still has its actual model-native detail; a full-size master or a 1536px review crop does not turn OpenAI's 1024px patch into native 12K AI output. No whole panorama regeneration or source overwrite.

## Your repeated 4:1 proposal

Repeating a W × H panorama horizontally creates 2W × H, so a 2:1 panorama becomes 4:1. The original cut appears inside the editing canvas, giving an edge-crossing object surrounding context. It represents two copies of the same 360° scene, or 720° of repeated content; it must not be treated as a normal 360° panorama by the viewer.

Risks: the model can change the two copies differently, the same maximum image dimension can leave fewer effective pixels per 360° copy, and duplication does not correct an existing stitch defect, polar projection or cross-camera geometry. Exact repeated-copy comparison detects inconsistent edits in the deterministic test. A generated result would still need review and a seamless single 2:1 extraction.

Added a cheaper deterministic alternative: **integer horizontal longitude shift**, then inverse shift after editing. It moves a selected region away from the boundary while preserving every source pixel and retaining 2:1 dimensions. The preview includes downscaled demonstrations of both techniques. Tests prove shift/inverse identity and detect a one-pixel disagreement between repeated copies. **No paid 4:1 AI test was run**; the model comparison kept perspective inputs fixed.

For planar artwork, the geometry proof keeps the exact same reference design across views without paying to regenerate the design twice. It lacks a fully modeled glass/reflection/light layer. A useful next experiment is canonical generated texture → approved planar placement in each view → separately controlled photographic integration. Tables/chairs require stronger geometry or per-view review; these 2D techniques do not establish a shared 3D room model.

## Code and checks

- `scripts/room-comparison`: explicit projection camera (yaw/pitch/roll/aspect), seam/pole bounds, planar-reference fitting, inward mask compositing, guarded budget/recovery, periodic-image helpers, and private read-only preview.
- `src/lib/room-editing/plan.ts`: engine-independent room/source snapshots and complete-candidate validation. Rejects ambiguous assignments, missing views, cross-room output, stale revision/source hashes, reused source assets and incorrect master dimensions. Not connected to hosted persistence or authorization.
- Typecheck and lint pass. Application **87 passed**, existing Studio **19 passed**, comparison **12 passed**. Production build passes using the installed Next CPU override `CIRCLE_NODE_TOTAL=2`, yielding one page-data worker; checks ran sequentially to reduce memory pressure. No Next configuration/dependency/lockfile change.
- Actual browser: all six Original/OpenAI/Gemini review images load; both viewpoints and three model states render; same-view model toggles retain identical heading/tilt/HFOV; fullscreen has an explicit exit; 390px layout has no horizontal document overflow. No physical phone sensor claim. Read-only preview rejects cross-site/invalid Host requests, mutations, traversal and non-allowlisted private files.

Private evidence: manifests, original hashes, native provider responses where captured, request/reference/mask hashes, lossless masters, source/review crops, ledger, full-image preservation scan, test results and browser screenshot are under ignored `private-fixtures/room-model-comparison/`. No property photos, API keys, raw provider responses or paid ledger committed.

## Integration after Claude's editor review

Room grouping remains an additive overlay on stable scene IDs, not a change to the current cloud schema. Reviewed server code must verify staff/MFA/tenant grant, derive sources from authorized storage, reserve cost before dispatch and bind every job to the room, scene IDs, source hashes and base tour revision. Room/source planning is not a security boundary by itself.

A comparison candidate is a complete set of that room's views for one model. Missing views or clipped/misaligned content stay draft/failed; never publish a partial room. Approval creates a new immutable variation, retaining original assets, unchanged rooms and existing hotspot graph. Native patch quality, edge alignment, lighting/reflections and design consistency require explicit review. No hosted room grouping/editor wiring, public sharing, live cloud data change, Vercel promotion or PR merge was performed on this branch.

Primary references: [OpenAI image guide](https://developers.openai.com/api/docs/guides/image-generation), [OpenRouter Image API and routing](https://openrouter.ai/docs/guides/overview/multimodal/image-generation), [Gemini Nano Banana 2](https://openrouter.ai/google/gemini-3.1-flash-image), [OpenRouter generation accounting](https://openrouter.ai/docs/api/api-reference/generations/get-generation).

# Room 101: table and chairs comparison

October 19, 2026. Private preview: http://localhost:3021/furniture/ . Both-view grid: http://localhost:3021/furniture/#paired . Artwork comparison remains at http://localhost:3021/ . Photos, responses, manifests and credentials remain ignored local files.

## Plain-English result

OpenAI followed this furniture brief more reliably on its first attempt: pale oak conference table and ivory chairs, viewed from both original camera positions. Gemini produces more native detail in this configuration, but its first pair selected/repeated the wrong camera view. A separately budgeted correction fixed the background framing while leaving missed black chairs and inconsistent furniture placement.

The corrected Gemini Left result is particularly revealing: it keeps the Left background but carries the table/chair arrangement from the Right reference into that background. A plausible image is not evidence that furniture occupies the same physical positions. Neither pair is an approved client release. This experiment supports choosing OpenAI first for this particular edit, not a universal model ranking.

## Method and reproducibility

- Immutable originals: Room101_Right.jpg and Room101_Left.jpg, each 11904 × 5952. Source SHA-256 checked before extraction/compositing.
- Native-source perspective targets are 1536 × 1536. Right: yaw −58°, pitch −20°, horizontal FOV 110°. Left: yaw −32°, pitch −25°, FOV 120°, widened to include chair bases. No equirectangular stretching is sent to either model.
- Reviewed red furniture-region guides cover about 28.1% / 33.2% of those crops. These broad regions include gaps/contact shadows; they are not perfect object segmentation. Blending feathers inward by 12 pixels at a 1024 mask raster.
- Same initial brief and source/guide inputs for both models. Each model's first result becomes its design reference for its second view. Exact prompts/reference hashes are saved privately; the base brief is reproducible in `scripts/room-comparison/furniture.mjs`.
- [OpenAI GPT Image 2.5 Sunburst](https://openrouter.ai/openai/gpt-image-2.5-sunburst): quality high, native output 1024 × 1024.
- [Nano Banana 2 / Gemini 3.1 Flash Image](https://openrouter.ai/google/gemini-3.1-flash-image): 2K, explicit google-vertex/global, no fallback, native output 2048 × 2048.

Brief: replace the central mahogany table with pale oak, retaining footprint/location/orientation, rounded top and two oak pedestal supports. Replace surrounding chairs with warm ivory upholstery, horizontal stitching, metal arms and five-spoke rolling bases at their original positions/count. Remove the draped jacket; retain the table plant, separate window chair, room architecture, carpet, art, whiteboards, cabinets and exact camera. Both models may design different furniture, but each should preserve its own design across viewpoints.

## Retained failures and bounded correction

The initial Gemini Right request returned the Left composition; the second repeated that composition. Both failures are visible under "See the first Gemini attempts" and are not inserted into the panoramas.

One correction per Gemini viewpoint used distinct request IDs and reservations. Right received its guide followed by the sole target original. Left received the corrected Right design reference, its guide, then its target original, naming the last image as the photograph to edit. Failed responses were retained and not overwritten. No automated retries or additional candidates were generated. Final outputs are therefore not an equal-attempt or equal-resolution benchmark; the UI explains the difference.

Before insertion, compare protected-background RGB values at 256 × 256 outside the selection. Mean absolute errors: OpenAI Right 6.888 / Left 3.512; initial Gemini Right 45.240 (rejected); corrected Gemini Right 3.390 / Left 4.682. Local insertion threshold: 18. This screens gross reframing, not object positions or semantic correctness. The incorrect Left furniture arrangement passes it, illustrating the limitation.

## What to inspect

| Aspect | OpenAI | Corrected Gemini |
| --- | --- | --- |
| Camera | Both requested backgrounds retained first try | Needed clearer target ordering |
| Table | Oak finish and rounded footprint broadly retained | Left arrangement/orientation drifts toward Right reference |
| Chairs | More requested black chairs replaced; plausible metal arms/bases | Conspicuous missed black chairs and unreliable placement |
| Detail | Softer 1024-pixel generated region | More 2048-pixel detail, without reliable spatial consistency |
| Remaining review | Chair count/identity, legs, plant, carpet blend/shadows | Same checks, plus missed replacements and arrangement |

Broad masks can permit carpet/background changes between furniture. Outside-mask preservation cannot prevent those inside-mask errors. Tighter object masks, stable identities and room/3D anchors are necessary before automatic room-wide publication. No Claude-owned hosted AI implementation is changed by this experiment.

## Exact charges and original aggregate cap

| Request | USD |
| --- | ---: |
| OpenAI Right | 0.090914 |
| OpenAI Left | 0.099346 |
| Gemini initial Right, rejected camera | 0.102635 |
| Gemini initial Left, retained failure | 0.103214 |
| Gemini corrected Right | 0.102068 |
| Gemini corrected Left | 0.102645 |
| New furniture total | **0.600822** |

Including prior artwork requests, confirmed spend is **$1.009758**. Earlier unknown holds remain **$3.00**: committed total **$4.009758**, below the original **$5 total allowance**. No new cap assumed. Local reservations are not provider-enforced price limits; ambiguous outcomes stop further calls. Responses are saved before cost interpretation or image processing.

## Exports and verification

- Four 11904 × 5952 lossless panorama PNG masters, plus four 4096 × 2048 viewing JPEGs, quality 95 / 4:4:4 / sRGB. Panorama dimensions do not imply that generated regions retain native camera detail.
- Complete composite RGB scans: zero changed pixels outside the feathered selections; original file hashes match. PNGs are lossless composites; JPEGs are re-encoded viewing derivatives.
- Changed pixels: OpenAI Right 5,808,143; Gemini Right 5,789,790; OpenAI Left 8,830,234; Gemini Left 8,868,089. These measure preservation, not realism.
- Typecheck, lint and production build pass. App tests 87/87, Studio 19/19, comparison 13/13. Checks are sequential with bounded memory and one build page-data worker.
- Browser: all seven review images loaded, all four model/viewpoint panoramas loaded, model switching preserved camera, fullscreen entered/exited. Desktop/mobile layout and screenshot evidence are saved locally with the experiment.
- Loopback/read-only allowlist stays in place; no source path, credential, response JSON or manifest is served. No cloud migration, deployment, hotspot change, client publication or PR merge.

Next integration should treat object identity, furniture position and unchanged-region checks as separate gates. Multi-view references and text instructions alone are insufficient.

# Room 101 object matching pilot

Date: October 16, 2026. Two original 2560 × 1280 equirectangular photographs. This test evaluates object identification and cross-view matching, not image generation.

Authorized cap: $10. Six completed OpenRouter calls reported a combined $0.267657 usage cost, leaving $9.732343 of the cap unused. No image-generation API calls were made in this pilot. Prices below are reported request costs, not fixed model prices or a billing invoice.

## Procedure

First pass: identical detailed prompt, both photographs, maximum 4500 output tokens, JSON-object response requested. GPT-5.4 returned parseable JSON. Gemini and Claude reached the output-token limit and their JSON was truncated; Claude also wrapped its reply in a Markdown fence. These are failed structured-output results, not accepted object maps.

Second pass: identical compact prompt for all models, exactly nine objects and short evidence statements, same image inputs and output cap. All three returned parseable JSON and nine objects. No model-specific correction prompt was used. A leading JSON code fence is stripped when present; shape validation and object correctness still require review.

| Model | First pass cost | First pass time | Compact cost | Compact time | Compact objects |
| --- | --- | --- | --- | --- | --- |
| openai/gpt-5.4 | $0.065705 | 38.440 s | $0.026070 | 16.094 s | 9 |
| google/gemini-4-argon | $0.050170 | 56.004 s | $0.015696 | 16.610 s | 9 |
| anthropic/claude-sonnet-4.6 | $0.078012 | 73.140 s | $0.032004 | 23.570 s | 9 |

The small sample and one compact response per model do not support general accuracy or latency rankings. The first pass used more verbose instructions; do not interpret its latency difference as an improvement in model speed.

## Visual findings

Gemini's compact result places separate boxes on the black bag in both camera positions. Its whiteboard and single-artwork coordinates also broadly follow their actual locations. It reports six decorative pictures per view, consistent with five on the gallery wall plus one over the cabinet.

GPT's compact result proposes oversized or displaced boxes for several objects and reports five decorative pictures per view, versus six in its own first reply. Its uncertainty statements acknowledge repeated chairs, but those statements do not make the predicted chair identities reliable.

Claude's compact right-view bag box falls over the window/cabinet area rather than the bag. Its reported match confidence for that object is 0.90. Several whiteboard/artwork coordinates are substantially displaced. It reports five decorative pictures in each view.

All three describe uncertain chair matches. Similar furniture can be paired incorrectly across camera positions even when the selected regions contain chairs. Neither a confidence field nor a semantic label is sufficient to establish a stable physical object ID.

Working decision: prioritize Gemini for object-location proposals in the next segmentation experiment; retain manual correction and reject uncertain identity links. This is a Room 101 pilot finding, not a claim that Gemini is best for image editing or every venue.

## Review artifacts

Open http://localhost:3012/object-benchmark.html. Select a model and object to compare red bounding boxes on both original panoramas. These are boxes, not object silhouettes or Photoshop-style segmentation.

Private raw responses, prompts, costs and compact results remain in:
private-fixtures/room101-white-chairs-v01/benchmark-2026-10-16/

Raw files and photos are excluded from Git. The browser review is local-only.

## Next experiment

Label physical object identities and masks manually for a small ground-truth set; include the bag, both whiteboards, every artwork and repeated chairs. Extract perspective crops and compare segmentation quality against full-panorama proposals. Score object localization, identity correctness, mask boundaries and protected-object changes separately.

Then compare three image editors on a shared edit specification and approved masks. The architecture plan shortlists Sunburst, Nano Banana 2.1 and FLUX.2 Pro. None has been benchmarked for editing through OpenRouter in this run. The previous successful edits were generated using the built-in image editor, not this API benchmark.

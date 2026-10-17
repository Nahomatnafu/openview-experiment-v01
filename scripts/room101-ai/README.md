# Room 101 operator AI studio

Run from the OpenView repository with Node 22+: npm run studio:ai. Open http://localhost:3013. This is a loopback-only experiment, not a public production service.

Requires the ignored Room 101 fixtures from prior experiments, both original JPEGs in the photographer's Raw folder, and OPENROUTER_API_KEY. Set OPENVIEW_RAW_DIR and OPENVIEW_ENV_FILE to override the local paths. The existing Mind Palace .env.local is read server-side by default; never copy keys into the browser or commit them.

Workflow: Detect with Gemini (paid), choose an object, Select object, refine each red polygon, confirm the match, enter name/prompt, Generate both views, review the draft from both positions, Save as new variation. Saved Gemini proposals are labeled when reused. The model may confidently match the wrong objects. Red polygons are human-correctable edit regions, not automatic segmentation masks. Draw outline supports up to 80 points; arrows adjust the active point.

The default detector is google/gemini-4-argon. Image editing uses openai/gpt-image-2.5-sunburst after the Gemini image endpoint returned HTTP 429 in testing. The two image calls are sequential; the second sees the first edited crop as a design reference. This improves conditioning but cannot guarantee identical physical detail.

Every paid call reserves budget on disk before sending. The $10 pilot includes $0.267657 of prior model-comparison usage. Unknown costs remain reserved and count against the remaining allowance; manual subsequent attempts can use only the unreserved remainder. There are no automatic paid retries. Reconcile held charges in provider activity before releasing them. Production additionally requires a restricted provider key with a spending cap.

The source JPEGs are never changed. Perspective crops come from full-resolution masters. Generated pixels are inverse-projected only inside the approved polygon; lossless full-resolution PNG composites and 4096-pixel viewer JPEGs are stored under private-fixtures/room101-white-chairs-v01/ai-editor. JSON manifests hold model, prompt, source hashes, crop camera and mask provenance. Saved catalog updates occur only after both images exist. Drafts survive reload; interrupted jobs fail visibly on restart. Selection state itself is temporary.

Original/white/art examples and saved variations share the same navigation links in browser localStorage on port 3013. Those settings are separate from the old port 3012 studio. Place both links before a client demo. Export/import of graph settings between prototypes is not yet implemented.

Limitations: no production auth, no cloud upload or billing, no automatic semantic segmentation, no geometric reconstruction, no automatic consistency score, no published release workflow. Generated boundaries need close review. Local master storage can be large. Keep the paid editing process on loopback; the separate pairing-protected phone server below is read-only. Use the architecture and business documents as the production migration plan.

Checks: npm run test:studio, npm run typecheck, npm run lint, npm test, npm run build. See docs/ROOM101_AI_VERIFICATION.md for actual results and outstanding issues.

## Brush and blending update (October 17)

The Studio now uses a painted edit region: Brush adds area, Erase protects foreground details, Undo restores the previous stroke, and Clear starts from scratch. Polygon tools remain under Outline tools. Paint space for the replacement shape and its contact shadow; do not trace only the old object silhouette. The red preview shows the inward feather. Edge softness is measured at a 1024-pixel crop; the mask is rasterized at 512 pixels and reprojected into the source panorama.

The server validates both masks before any paid call, sends a red visual guide as the final reference image, and applies a smooth inward distance blend. This reference is prompting guidance, not a provider-enforced inpainting mask. Unpainted pixels and erased holes stay unchanged in the lossless master. Mismatched generated aspect ratios are rejected rather than stretched. A changed camera or altered foreground can still require rejecting and regenerating the edit.

Costs shown in the footer are cumulative pilot spending and last-image cost. New draft reviews also show the combined cost for both image calls. The existing $10 cap and unresolved reservations remain enforced. Earlier saved edits retain their original compositing; improvements apply to new generations.

The Kuula-style marker follows the supplied white ring / solid center reference. Legacy classic settings render with this style; hotspot coordinates are preserved. The viewer is taller, defaults to a narrower field of view, and phone layouts stack editing views. Phone-width browser verification does not validate real touch hardware. The server remains loopback-only; a secure phone preview with access control is a separate step. Do not expose the paid editing server directly to the internet.

## Phone preview (October 17)

Run `npm run studio:phone` in a second terminal. It starts a separate read-only server on port 3014, reachable on the same Wi-Fi. In AI Studio, choose **Phone preview** to copy the current hotspot graph and display the Wi-Fi address and eight-digit pairing code. Enter the code on the phone. Keep the computer awake and the preview process running. Existing Windows rules already allow this Node executable; no firewall rules were modified during implementation. Local guest-network/client-isolation rules can still prevent another device connecting.

The preview lists original captures and saved variations only, supports original/variation comparison and both viewpoints, and uses the same Kuula-style connections. Updated hotspot positions are copied when Phone preview is clicked again. New saved variations appear after reloading the phone page. No editing, provider credentials, raw originals, full-resolution masters, prompts, job records, cost ledger or editor APIs are served by port 3014.

Pairing and sessions expire eight hours after starting the server. Restart the preview process to get a fresh code. Incorrect-code attempts are limited to eight per network address per 15 minutes; sessions are capped at twenty. Pairing uses an HttpOnly SameSite=Strict cookie. It is a temporary HTTP preview for your own trusted Wi-Fi, not an HTTPS production deployment or a link usable from cellular/other networks. Leave port 3013 loopback-only.

## Spaces and fullscreen

The paired phone viewer includes a Space selector when the ignored private-fixtures/spaces.json catalog is present. The USquare pilot includes both original captures and a modern-bedroom variation. Its connections are deliberately unset pending photographer review; use Position or Next position. The operator AI editor remains Room 101-specific.

Tap Full screen for an immersive portrait view; turn the phone or tap Landscape for a horizontal view. Orientation locking depends on the device and browser. If it is unsupported, disable the phone rotation lock and turn it manually. Exit full screen restores the controls. Some browsers retain browser chrome when native fullscreen is unavailable. Physical-device fullscreen validation is pending; see docs/USQUARE_MOBILE_FULLSCREEN_VERIFICATION.md.

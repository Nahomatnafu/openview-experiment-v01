# Tour/editor redesign — review evidence

October 19, 2026. Codex branch `codex/tour-editor-redesign`, based on shared handoff 56b4075. Claude's operator AI work starts independently from `codex/operator-ai-parallel-base`; see [handoff](CLAUDE_OPERATOR_AI_EDITOR_HANDOFF.md) and [ownership boundaries](AI_EDITOR_PARALLEL_CONTRACT.md).

## What changed

- Reused the authored square/star OpenView SVG mark and Bricolage Grotesque / Instrument Sans typography from the existing `openview-virtualtours` website repository. Fonts are self-hosted with their OFL licenses. Shared navy/gold styling, stronger headings, obvious navigation buttons; no new runtime dependencies or external font requests.
- Tour opens with a large panorama, bottom horizontally scrollable image strip and an explicit Edit hotspots button. Edit opens a right drawer; the phone drawer collapses for placement and returns afterward. Existing white Kuula ring/center, 24–96 px size, placement, nudge, save/delete and optimistic revision checks remain.
- `/spaces/[spaceId]/images` is a separate authenticated image library: multi-upload, exact original filenames, editable display names, reorder, remove from graph while retaining stored originals, and recovered verified uploads. Scene links reopen the selected viewpoint. Ordinary server permissions still govern reads/writes.
- Centered authored SVG zoom/fullscreen icons replace font glyphs. Fullscreen wraps the viewer and its controls, supports a fixed viewport fallback, Escape/exit and focus/scroll restoration. It follows portrait/landscape sizing; it does not promise an OS orientation lock.
- Phone motion starts by default where the engine/browser permits. Permission-requiring devices get an explicit Enable phone motion action. Active status requires actual finite sensor readings, with timeout/denial fallback; reduced-motion preference suppresses automatic activation. Editing/placement pauses sensors, manual drag switches to manual look-around, and listener cleanup prevents late callbacks after disposal. No slow autorotation was added: owner selected phone movement only.
- Unsaved edits guard scene/page navigation. Background/focus renewal refreshes expiring private view URLs; retry also requests fresh URLs. Generic viewer errors hide the engine's raw signed-link error text.

## Browser-found upload bug

The previous upload loop published the saved scene graph to React before loading its new asset URLs. `cloudViewScenes` correctly rejected the incomplete asset map, causing a page error despite successful storage. The loop now advances its private revision reference but only publishes a renderable snapshot after loading the signed assets. A fresh two-file browser batch on the corrected production build completed with four visible scenes and a confirmed save. This was an observed failure and retest, not a mock-only assertion.

## Checks

| Check | Result |
| --- | --- |
| Typecheck / lint | Pass, zero warnings on final check |
| App tests | 83 passed, including seven new sensor permission/lifecycle checks |
| Studio tests | 19 passed |
| Production build | Pass; authenticated images route remains dynamically rendered. Vercel rebuild also required before promotion |
| Real Supabase via local production browser | Two-image upload, exact names, saved display name, image order, existing hotspot creation/60 px resize/nudge/save, expanded view exit and navigation exercised with isolated synthetic client |
| SQL confirmation | Four ready synthetic assets / twelve objects, revision 7, four scenes, saved 60 px hotspot at yaw 0 / pitch -1; owner's two original assets unchanged |
| Actual responsive viewport | DOM-confirmed 390 × 844 and 844 × 390, no page overflow; portrait drawer/center placement/cancel and landscape viewer inspected |

The first long upload test interrupted the browser after the pre-existing render error; both files were present after recovery. Later testing also exposed an expired private image URL. The fixes above address both observed paths. Do not describe the initial run as a clean pass.

## Remaining limits and release gates

Physical iOS/Android sensor motion, permission denial/re-enable, native browser fullscreen and rotation still require owner-device acceptance. Desktop viewport resizing is not hardware emulation. Sources were not regenerated or recompressed by this UI change. No paid generation, new AI UI, auth grants, migrations, billing, public-domain routing or PR merges occurred. Operator AI remains Claude's separate work and requires security/provider/quality review before enabling.

Deployment and fixture cleanup results are recorded below after verification. Private screenshots/fixtures are Git-ignored; property images and secrets must not enter this PR.

## Protected deployment and cleanup completed

Application **cbdbaeb** was built remotely on Linux and promoted as **dpl_Ay62cRoosQcDNc3A3HMddtrWKtWe** to [the same protected preview](https://openview-platform-preview.vercel.app/spaces). Draft [PR #6](https://github.com/Nahomatnafu/openview-experiment-v01/pull/6) remains unmerged. Later documentation/license-whitespace edits do not change application behavior.

Hosted browser sign-in and the rendered tour passed. An authenticated HTTP check using a separate real synthetic Supabase session verified the API graph, exact names, saved 60 px circle, private JPEG, and HTTP 200 for both tour/library pages. The preserved downloads/layout pages returned HTTP 200 through the authenticated deployment check. Anonymous candidate/canonical checks still redirect to Vercel Authentication, including direct preview photo/font requests. No protection setting was disabled.

An optional test of the existing removal confirmation stalled browser automation; it was not recorded as a passing removal interaction. The owner was asked to cancel the test-only popup if visible. Direct navigation and separate HTTP checks completed the hosted verification. Physical sensor/native-phone tests remain open.

Cleanup removed all **12** objects in the isolated UI fixture via the Storage API, then its tenant/space/asset graph and Auth identity through supported administrative paths. Plaintext fixture/header files were removed. Source JPEG hashes matched stored original hashes before cleanup; audit history remains. The owner's actual demo still has **two ready assets, two scenes and two connections**: its audit shows the owner added the second connection at 20:11 UTC, before this UI test. An initial cleanup assertion assumed the older one-connection summary and refused to proceed; read-only audit inspection corrected that stale assumption. No owner edit was rolled back or overwritten.

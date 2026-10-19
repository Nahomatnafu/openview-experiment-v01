# USquare single-image layout and hotspot authoring

October 18, 2026. Codex, branch codex/usquare-layout-hotspot-controls.

## Owner review links

- 360 layout preview: https://openview-platform-preview.vercel.app/usquare-layout/
- Download new JPEG: https://openview-platform-preview.vercel.app/downloads/USquare_08_Study_Bed_Plant_v01.jpg
- Updated authoring app: https://openview-platform-preview.vercel.app/
- Earlier originals and edits remain at /downloads/. Vercel sign-in remains required; no marketing website, DNS or Supabase changes.

## One image, following the owner's guide

Used the clean USquare image 08 as the edit target and the owner's B/O/T/P downward-view screenshot as a layout reference. B: bed against the blank wall between closet and window; O: one nightstand; T: desk with chair on the opposite wall near entrance; P: floor plant beside the desk. No rug. Only one viewpoint was generated, as requested; no second-angle consistency claim.

Generated with the built-in image_gen tool, not Gemini/OpenRouter. No OpenRouter API call or credit charge was initiated. Native output is **1774 × 887**, exported to a high-quality JPEG without upscaling (586,327 bytes). This is a concept to review placement, not an 11,904-pixel camera-quality replacement. Whole-image AI does not guarantee unchanged architecture/background pixels or mathematically correct reconstructed furniture geometry. Viewed bed, desk/plant and downward floor in Pannellum: bed remains away from the camera-floor center, rather than converging to its point. Carpet/pole texture and furniture geometry still require photographer review at other headings; no universal distortion-free guarantee.

Local files, all Git-ignored:

- private-fixtures/usquare-layout-v01/USquare_08_Study_Bed_Plant_v01_master.png
- private-fixtures/usquare-layout-v01/USquare_08_Study_Bed_Plant_v01.jpg
- private-fixtures/usquare-layout-v01/PROMPT.txt and generation.json (prompt/inputs/provider/native dimensions)

Raw captures and previous variations were preserved. The protected preview /usquare-layout/ uses a separate static comparison fixture; no automatic writes to a client's tour. Download and explicitly import the new image to use it in the authoring app.

## Authoring changes

- New imports keep the exact browser-provided filename, including underscores/hyphens/extension, as the initial scene name. A separate optional originalFilename survives scene renaming and is displayed in the sidebar. Existing scenes/names remain intact; previously lost filenames cannot be reconstructed. Android photo pickers may themselves rename files; select downloaded JPEGs through Files/Browse to retain the download name.
- Restored the supplied Kuula CSS marker to the hosted React viewer: white 44px outer ring, transparent gap and 22px white center. Both floor and wall placements use this circle; the old stretched ellipse/halo are overridden. Minimum hit area remains 48px.
- Circle-size slider 24–96px, live preview, persisted on Save connection. Optional connection.size defaults to 44 for existing tours; validation rejects nonfinite/out-of-range values.
- Edit hotspots toggles tap-to-select without navigation. Sidebar offers Reposition hotspot → tap panorama/Place at center, plus four 1-degree nudge buttons. On narrow screens placement closes the sidebar and opens it again to save. No direct-drag or pinch-to-resize claim. Done editing restores normal walkthrough navigation.
- Model fields remain engine-independent. IndexedDB keys/version unchanged because additions are optional values, not indexed schema changes. No package or lockfile changes. Codex owns this integration; Claude account/authorization branch remains untouched and unmerged.

## Verification

- npm run typecheck: pass after fixing the helper's weak optional-only parameter type.
- npm run lint: pass.
- npm test: **9/9 pass** (baseline 7 plus exact-filename/rename/size persistence and legacy/default/invalid-size checks).
- npm run test:studio: **19/19 pass**.
- npm run build: pass, static export.
- Hosted authenticated browser: imported new panorama with exact filename, renamed it temporarily and retained original filename, restored name, reloaded and retained new scene. Existing two-scene tour remained readable.
- Hosted hotspot: directly selected existing circle in edit mode; 44px visual ring/22px center and no transform measured from computed CSS; resized to 96px, nudged right, saved, reloaded and verified 96px/48px center and slider value. Restored 44px, used mobile reposition/Place at center/Save, tapped circle to reopen edit UI, cancelled, exited editing and navigated to the destination through the circle.
- Browser at 390 × 844: placement collapses sidebar, controls remain usable, no horizontal overflow (clientWidth and scrollWidth both 390). Physical-device touch/OS download flow remains for owner testing.
- New comparison fixture: original/new switching, bed/desk/down presets, panorama load and JPEG download verified. Download SHA-256 matches local export: 5720DAD3F825DD8023CC9080EF986716B32AD532BD8B6FF271860EAD3B6C6D99.
- Preview deployment dpl_A5Dsow8Cx6Zq2JjkKXASpbs45WhF, Vercel Ready, stable alias unchanged. Protection re-read as all deployments. Anonymous requests to preview page and JPEG redirect to Vercel auth (302); property photos remain out of Git.

## Next scope

Owner reviews this one-image placement before high-quality/multi-angle iteration. AI red highlighter, prompt input, jobs/cost ledger and approval/version integration into the hosted editor remain next-phase work. Existing browser-local storage has not become cross-device cloud storage. Generated comparison pages/downloads live in ignored staging output and must be preserved deliberately when replacing preview artifacts.

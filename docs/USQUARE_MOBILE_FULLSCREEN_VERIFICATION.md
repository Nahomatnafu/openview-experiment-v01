# USquare staging, Room 101 exports and phone fullscreen

October 17, 2026. Branch: codex/usquare-mobile-fullscreen. Integration owner: Codex.

## Delivered assets

Private Room 101 exports live in private-fixtures/exports/OpenView_Room101_BlueWalls, with a sibling OpenView_Room101_BlueWalls_and_Originals.zip. Two edited JPEGs are native 4800 x 2400, quality 100, 4:4:4, sRGB, with full equirectangular GPano metadata. They are exported from the saved blue-wall/no-cabinet masters, without enlargement. Both original JPEG copies retain the source bytes, verified by SHA-256, at 11904 x 5952. ZIP entries were inspected. No property photographs are tracked in Git.

USquare input originals 08 and 09 were copied without modification. Separate 4096 x 2048 viewer derivatives and 2560 x 1280 editing derivatives were prepared. Original source hashes were checked again after generation.

## Modern bedroom experiment

Saved variation: 2e466839-1f95-4a6b-94a4-1daf8ff641ee, Modern bedroom · Nano Banana Pro. Right means 08 bedroom; Left means 09 closet side. Model google/gemini-3-pro-image through the existing OpenRouter account. Two sequential paid calls, no retries, with a $2 round ceiling. Actual costs $0.245836 and $0.245288, total $0.491124. Confirmed pilot spending is now $2.862495; previous unresolved reservations of $2.50 remain held, not released. No API keys or private generation manifests are committed.

Each call used its own original panorama, a shared detailed design brief, and gray top/bottom padding to accommodate the provider output shape. Cropped generated results are 4800 x 2400. No second full panorama was supplied as a camera reference because previous experiments copied the wrong camera. The design includes an upholstered bed, oak nightstands, white bedding, blue accents, artwork and a plant.

Visual review of both generated panoramas confirmed distinct camera positions and retained open versus closed closet states. Furniture and artwork share a design, but artwork details, nightstands and rug geometry differ. This is a staged visual concept, not a geometrically verified reconstruction. Whole-image generation can modify architecture or textures; source-resolution detail and exact consistency are not guaranteed.

## Viewer changes

The pairing-protected read-only viewer now has a Space selector. The ignored private-fixtures/spaces.json adds USquare originals and the staged version, while preserving the existing Room 101 catalog. Only explicitly allowlisted viewer JPEGs are served. Raw sources, masters, prompts, cost data and paid editing endpoints remain inaccessible from the phone server. This is a local pilot catalog, not a production tenant schema; the paid operator editor remains Room 101-specific.

USquare has no guessed navigation hotspots. Switch using Position or Next position until the photographer reviews its connections. Full screen uses native fullscreen where available, with a CSS viewport fallback. Landscape requests orientation locking; unsupported devices receive manual-rotation guidance. Exit, Escape/native exit, original comparison and position switching remain available. Safe-area padding supports phone controls. No dependency or lockfile changes.

## Checks run

- npm run test:studio: 19 tests passed, including fullscreen fallback/exit/orientation and paired image access restrictions.
- npm test: seven tests passed.
- npm run typecheck: passed.
- npm run lint: passed without warnings after removing an unused-expression warning in a test helper.
- npm run build: passed (static Next build).
- Browser: paired LAN page, both spaces, USquare both positions, original/staged comparison, portrait 390 x 844 fullscreen, landscape 844 x 390 layout, fullscreen exit and unsupported-lock guidance exercised. No browser warnings or errors captured.
- Landscape fullscreen caveat: the in-app browser screenshot scaled the rendered content into a smaller region with black space, even though DOM measurements showed an 844 x 390 panorama/viewer/canvas. Reloading did not remove this simulation quirk. Normal landscape layout rendered correctly. A physical phone check is required before claiming landscape fullscreen works end to end. No CSS rotation workaround was introduced.
- Temporary viewport override reset; USquare preview left open. Screenshot saved outside the source repository.

## Remaining review

Physical iOS/Android orientation, browser chrome and touch behavior; photographer-approved USquare hotspot locations; consistent furniture identities and geometry across generated angles; production catalog/auth/storage migration. No live website, billing settings or cloud hosting changed.

## Subsequent geometry finding — October 18

User review exposed severe bed/nadir distortion in the first USquare viewpoint. Earlier visual staging review did not certify pole geometry. Do not use the affected concept as an approved production demo. The production plan now requires full spherical review, camera-placement checks and regression evidence.

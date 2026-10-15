# OpenView v01 verification

Verified October 15, 2026.

## Automated checks

- Production build: next build --webpack (the npm run build script), exit 0. Static / and /_not-found exported successfully.
- npm run typecheck: exit 0.
- npm run lint: exit 0, no warnings or errors.
- npm test: exit 0; 2 files, 7 tests passed.
- Tests cover panorama format/size/dimension validation, restoring saved photos/connections after reopening the database, transaction rollback after a write failure, deleting a scene with its incoming/outgoing links and photo, stale-tab conflicts, invalid destinations/coordinates, and missing photos.

## Production-browser checks

Served the static production output at http://127.0.0.1:3011 using the included preview server.

- Opening an empty browser origin displays Upload images immediately.
- Imported one supplied JPEG, refreshed, and reopened the saved panorama.
- Added the remaining eight supplied JPEGs with the multi-file picker; all nine scenes appeared.
- Opened all nine scenes individually: one canvas and no viewer error per scene.
- Dragged while placement was armed: camera panned and no hotspot was placed. A subsequent click placed the ring.
- Saved a floor-ring connection from scene 03 to 04 and followed it successfully.
- Created a wall-circle connection from scene 04 to 05 using Place at center, saved it, and followed it successfully.
- Refreshed, reopened the saved connection, repositioned and saved it; one marker and one canvas remained in the current scene.
- Tested a mixed batch containing a corrupt JPEG, SVG, and valid JPEG: invalid files showed individual errors and the valid photo still saved. Removed the extra test scene afterward, returning to nine scenes.
- Renamed a scene, then attempted a stale write in a second tab. The second tab showed Save failed and Not saved, retained the entered name, and did not overwrite saved data. Refresh restored the correct name. Restored the test rename afterward.
- At 390×844: created and followed a return connection; the editor closed for placement and reopened to save.
- At 320×568: viewer and controls remained usable; document width equaled viewport width (320), with no horizontal overflow.
- Browser error-log query returned no errors after these checks.

## Scope and limitations

- Physical iOS/Android hardware and touch gestures have not been tested; phone results use a resized desktop browser.
- The nine property photographs are local test inputs only. None are included in the repository or static output. No source photograph was edited.
- Image 01 includes incomplete lower coverage in the original source; OpenView does not reconstruct missing imagery.
- Test connections validate navigation mechanics, not a surveyed, physically accurate floor plan. Users place their own connections.
- No fixed photo-count ceiling is imposed; browser storage and memory remain practical limits. Inputs have per-image limits documented in README.md.
- Saves are browser-local. Cross-device sharing, cloud saving, backup export, and public hosting are outside this initial experiment.

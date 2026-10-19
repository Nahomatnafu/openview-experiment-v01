# Natural viewer proportions

October 19, 2026. Owner's same-laptop screenshots show a real layout difference: the cropped Kuula panorama is 2044 × 1106 (1.85:1); OpenView is 2560 × 821 (3.12:1). These are viewport dimensions, not panorama source dimensions. Comparing different rooms does not establish identical camera calibration.

## Change

- Compact desktop header; scene title and edit action overlay the panorama instead of consuming another full row.
- Persistent desktop tour-details column. The hotspot editor replaces that column at the same width, keeping the view stable.
- Slimmer bottom image strip; exact filenames, image library and existing permissions/persistence remain intact.
- Default camera uses a 60° short-axis field of view, capped at 105° horizontally. Aspect changes retain zoom relative to that default, without resetting heading or tilt. Portrait no longer inherits a 100° horizontal view.
- Phone details column stays hidden; hotspot drawer and portrait/landscape fullscreen remain available.

No source photo resampling, panorama stretching, database/schema/dependency change, AI call or Claude-owned editor change.

## Local evidence

Type check, lint, production build pass. Application tests: **86 passed**; Studio checks: **19 passed**. Three new camera tests cover independent field-of-view math, zoom preservation and bounds.

Production-server browser check uses an isolated synthetic staging account and two authorized USquare test copies, separate from the owner account/tour:

| Browser viewport | Actual panorama CSS size | Aspect |
| --- | --- | --- |
| 1536 × 864 laptop | 1228.80 × 668.08 | 1.84:1 |
| 1280 × 720 laptop | 1000.42 × 524.08 | 1.91:1 |
| 390 × 844 portrait | 390.23 × 582.93 | 0.67:1 |
| 390 × 844 fullscreen | 390.23 × 844.05 | 0.46:1 |
| 844 × 390 fullscreen | 844.05 × 390.23 | 2.16:1 |

Canvas backing dimensions match displayed dimensions within integer rounding (for example 1229 × 668 and 1000 × 524), ruling out nonuniform CSS canvas scaling in these checks. Opening/closing the desktop hotspot editor retains the exact 1228.80 × 668.08 panorama size. No horizontal document overflow at the tested portrait/laptop sizes. Panning toward the doors, fullscreen entry, rotation and exit visibly work in the desktop browser with viewport overrides.

Physical phone sensor permission, iOS native fullscreen and visual owner acceptance are separate checks; responsive browser checks do not prove those behaviors. Ordinary rectilinear perspective at wide angles remains expected. This does not repair AI-generated geometry or source stitching defects.

Deployment and disposable-fixture cleanup evidence will be recorded after candidate checks.

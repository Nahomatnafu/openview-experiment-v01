# Room 101 AI editor verification

October 16, 2026. Branch codex/room101-ai-editor. Local URL http://localhost:3013. This is a functioning operator experiment, not a production deployment.

## End-to-end evidence

- Live Gemini detection ran through the interface and returned twelve object proposals across the two original images. Cost: $0.018710. A wall-art match was visually wrong despite confident wording; chair-with-bag identity was verified in both perspective crops. Matching confidence is not a correctness guarantee.
- Red polygon drawing, finish/reset controls and the confirmation gate were exercised in the browser. Both chair outlines were manually refined. New edits always start from the original captures.
- The first Generate action used Gemini Nano Banana 2.1 and received HTTP 429. No variation was saved. A $1 reservation remains in the budget; it has not been represented as a confirmed charge or released.
- The deliberate retry used OpenAI GPT Image 2.5 Sunburst via the local application API, with the reviewed chair outlines. Right cost $0.032104; Left cost $0.040496. Left used the edited Right crop as an additional reference. The default editing model now uses this OpenAI endpoint; Gemini remains the detector.
- Completed variation: White leather · chair by whiteboard. Job ID 7caebe53-3a7a-4129-8ac5-85bb7978a2a9. Both chair views have warm-white upholstery with the bag/frame remaining black. This is a one-chair test; the earlier all-white-chair and wider-art experiments remain separate selectable versions.
- Browser saved the completed pair as a new variation, reloaded, selected it again and navigated both viewpoints. Server restart recovered the unsaved completed draft before saving. Saved metadata and assets persist on disk.
- Rapid scene switching exposed a Pannellum load callback race. The adapter now coalesces pending requests and defers transitions until the prior load callback returns. A targeted regression test and repeated browser rapid switching passed; no new console errors after the fix. Earlier error records remain in the browser log history.
- Classic CSS circle, floor ring and wall circle are available; classic/floor switching and save messages were exercised. Actual connection placement/arrival heading still needs photographer review. Existing port 3012 connection settings are not automatically imported into port 3013.

## Image integrity

Both lossless output masters are 11904 × 5952. An independent verification pass decoded each source and saved master, inspected every changed pixel against the approved spherical polygon, and checked source hashes.

| View | Changed pixels inside selection | Changed pixels outside selection | Master size |
| --- | ---: | ---: | ---: |
| Right | 487,411 | 0 | 84,766,255 bytes |
| Left | 1,069,389 | 0 | 70,147,129 bytes |

Original source SHA-256 values still match the selection's recorded values. Viewer JPEGs are lossy derivatives; exact outside-mask equality applies to the PNG composites. Review images shown in the interface are extracted from those actual composites, not the unconstrained generated crops. Visual inspection found remaining hard-mask/edge artifacts around the headrest and some material/shape differences. This is suitable for discussing the workflow and comparing concepts, not a claim of final photographic perfection.

Compression measurement: 4096 × 2048 JPEG quality 93, 4:4:4, yielded Right 1,829,816 bytes and Left 1,562,399 bytes. The AI studio uses these sharper originals. 7680 × 3840 quality 90 yielded 4,109,285 and 3,477,230 bytes. Production multiresolution tiles and physical-phone quality/performance tests remain planned.

## Budget

Earlier six-call model comparison: $0.267657. This turn: $0.018710 detection + $0.072600 successful edits. Confirmed cumulative model usage: $0.358967. Unknown failed-call allowance held: $1.00. Available unreserved pilot allowance: $8.641033. No automatic paid retries. Provider credit-purchase fees/taxes are not included in reported model usage. The disk ledger remains authoritative for future calls.

## Checks run

- npm run build: passed, static Next.js pages generated. This validates the original application build; the new local AI server is launched separately with npm run studio:ai.
- npm run typecheck: passed.
- npm run lint: passed, repeated after new code changes.
- npm test: seven application tests passed, exit 0. Existing Vitest teardown warning remains: two Vite servers did not exit within ten seconds.
- npm run test:studio: nine tests passed: four demo persistence/model tests, four image geometry/preservation tests, one viewer load-race regression test.
- Local API probes: missing action token, foreign Origin and cross-site state requests returned 403; server source, env file and budget-file URLs returned 404. Repeating the saved job ID returned its saved state without another charge or catalog entry.
- npm audit --omit=dev: zero reported runtime vulnerabilities. Full audit reports five high findings through braces → micromatch → fast-glob → Next ESLint tooling. The advisory lists no patched braces version; an automatic force-fix proposes a major Next lint downgrade and was not applied. Review/contain development-tool exposure before production CI rollout. [Advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm).
- git diff --check passed. No property photos or env files are tracked. All image outputs, prompts and ledger data remain in ignored private-fixtures.

## Remaining limits

No deployed Supabase tenancy/auth, cloud upload, Stripe integration, public publishing, client role enforcement, job-worker infrastructure or cross-device persistence yet. No automatic object contours, mask holes/brushes, geometric guarantee, edge feathering or complete-room staging guarantee. The local server does synchronous image processing and must not be exposed publicly. Disk-full/crash injection during file commit and multi-process budget locking have not been tested; production needs durable database transactions and workers. Source selectors and masks need invalidation/review after photo replacement. These items are explicit production gates in the architecture plan.

Restart: run npm run studio:ai in the OpenView repository. Keep original files in their current Raw folder, or set OPENVIEW_RAW_DIR. Set OPENVIEW_ENV_FILE if moving the repository. Never paste keys into the browser.

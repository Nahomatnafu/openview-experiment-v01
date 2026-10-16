# Room 101 Studio verification

October 16, 2026. Branch codex/openview-production-plan.

- Production build: npm run build passed. A sandboxed first attempt failed with EPERM during static page output; the approved unsandboxed rerun passed.
- Type check: node node_modules/typescript/bin/tsc --noEmit passed.
- Lint: full maintained-source ESLint passed after excluding ignored private-fixtures, which contain a copied minified third-party viewer. Targeted demo lint passed again after the ResizeObserver fix.
- Application tests: seven tests passed. Vitest returned exit code zero but printed a process-shutdown timeout warning for two Vite servers; this remains a test-runner cleanup issue to inspect before CI adoption.
- Demo tests: node --test scripts/room101-demo/demo-model.test.mjs passed four tests covering duplicate independence/shared graph, invalid references/coordinates, failed storage writes and stale concurrent revisions.
- Browser: selected the wider-art version, followed the floor hotspot from Right to Left, switched to original, navigated back to Right, and verified the latest design again. No browser console errors were observed. Responsive sizing was visually checked in the narrow desktop panel and corrected with ResizeObserver.
- Browser save/restore, duplication and export were not exercised end-to-end; the core save and duplicate functions were unit-tested. Physical-phone testing remains pending.
- Model review: browser rendered model-predicted red boxes on both original images. Gemini bag coordinates visually located the bag in both views; Claude's right-view bag box did not. No hand-labeled accuracy benchmark or segmentation evaluation is claimed.
- Private source photos and raw AI results are excluded by Git ignore rules. No private photos were placed in the public Next.js build.
- No cloud resources, production billing, public publication, client authentication or live image editing were configured. Starter hotspot coordinates require photographer review.

Local demo: http://localhost:3012/room101-studio.html
Object comparison: http://localhost:3012/object-benchmark.html

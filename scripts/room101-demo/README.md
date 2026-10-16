# Room 101 studio demo

Local prototype for the production architecture discussion. Reuses the existing Pannellum floor and wall hotspot CSS. Images stay in ignored private-fixtures and are not part of this source directory.

Copy room101-studio.html, room101-studio.js, demo-model.js and hotspots.css into the existing private Room 101 comparison directory and serve using its local server. Open http://localhost:3012/room101-studio.html.

Three saved image versions share two viewpoints and two adjustable links. Hotspot positions are provisional until the photographer places and saves both. The configuration is versioned and stored in localStorage, separately from the application IndexedDB. Saving failures remain visible. Export is metadata only. Duplication creates a named copy using existing image assets; it does not call AI. There are no client accounts, uploads, billing, publishing or live AI in this isolated demo.

Run model checks with node --test scripts/room101-demo/demo-model.test.mjs.

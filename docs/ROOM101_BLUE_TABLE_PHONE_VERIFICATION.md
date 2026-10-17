# Blue table and phone preview verification

October 17, 2026. Branch codex/blue-table-phone-preview. Integration owner: Codex.

## Table edit

Saved **Blue table · natural edges**, job efd5f752-864e-4108-bd56-f3905425c5a4. This test changes the original oval table finish to deep blue and preserves its existing geometry; it does not attempt the earlier round-table replacement. Masks trace the tabletop and pedestal while excluding surrounding chairs. Edge feather: 4px at the 1024px editing crop. OpenAI image editing receives the other original angle, the finished first view, and the permitted-area guide.

Both reprojected review crops were visually checked: the previous diagonal cutoff is gone; table curvature, furniture occlusion, window reflections and thin edge trim appear natural in this test. Foreground chairs and bag remain outside the table masks. This is visual acceptance of this example, not a guarantee of generalized room editing.

Independent full-resolution verification:

| View | Dimensions | Changed inside table region | Changed outside | Source hash |
|---|---|---:|---:|---|
| Right | 11904×5952 | 1,129,702 | 0 | Unchanged |
| Left | 11904×5952 | 1,754,011 | 0 | Unchanged |

Pair cost: $0.087454. Cumulative pilot spend: $0.760785. Existing $1 unresolved reservation remains held against the $10 cap. Private images, masks and job manifests remain ignored.

## Phone preview

Separate server on port 3014. Phone pairing accepts an eight-digit code, issues an HttpOnly SameSite=Strict cookie, limits failed pairing attempts, and expires after eight hours. Only original viewer JPEGs and saved-variation viewer JPEGs are allowed. No editing APIs, source masters, model prompts, cost ledger, jobs, or credentials are available. Host validation and cross-site rejection remain enabled. The operator process stays on 127.0.0.1:3013.

The Studio Phone preview button copies the current connection graph and shows the active local-network address and pairing instructions. No domain, external hosting, cloud upload, firewall rule, router setting or network profile was changed. This temporary preview uses HTTP on the user's own Wi-Fi; production sharing still requires HTTPS and real authentication. Guest Wi-Fi isolation or device-specific restrictions may block a physical phone even when the host can load its own address.

## Checks

- npm run test:studio: 15 tests passed, including pairing failure/success, cookie, tour manifest, saved JPEG allowlist, private-file rejection, editor mutation denial, cross-site rejection, expiry and graph validation.
- npm run typecheck, npm run lint, npm test (7 tests), npm run build: passed.
- node scripts/room101-ai/verify-composite.mjs efd5f752-864e-4108-bd56-f3905425c5a4: passed both full-resolution composites and source hashes.
- LAN address returned HTTP 200 from this computer; browser paired through that address, opened saved blue-table variation, compared original/variation, and switched Right/Left.
- 390×844 browser viewport: 390px page width, 844px page height, approximately 555px viewer; no page overflow. Landscape 844×390: full-height viewer, working overlaid controls, no page overflow.
- Physical phone connectivity and touch gestures: awaiting user test. Browser viewport emulation is not real-device verification.

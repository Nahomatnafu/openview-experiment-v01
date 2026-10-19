# Saved-tour directory clarity

October 19, 2026. Branch `codex/saved-space-directory`, based on integration `badf9a7`.

The owner could see the USquare name on the phone but did not recognize it as a link. The existing create form appeared even with a saved tour, making the wrong action look primary. The directory now shows saved tours as cards with an explicit **Open tour** action, including the client-account label when available. When tours exist, **Create another space** expands the creation form separately. For an empty account, first-space creation remains visible. Successful creation adds a saved card and closes the form; existing error handling remains.

No authorization, schema, shared data model, dependencies, lockfile, panorama code, hotspots or photographs changed. A read-only check under the actual owner's restricted authenticated role returned the existing USquare space and correct membership. This was a presentation issue, not missing ownership. A direct link to the saved tour was also provided while the UI change was prepared.

## Checks completed before deployment

- `npm run typecheck`, `npm run lint`, `npm test` (**76 passed**) and `npm run build`: passed.
- Actual local production server + real Supabase + separate synthetic client: saved-card visibility, collapsed optional form, Open tour navigation, expanded form/new-space save, empty-account first creation, and saved card restored after reload all passed.
- Synthetic checks contain empty spaces and no property photos; they do not grant another user access to the owner's tenant. Cleanup removes only that client/its empty spaces, preserving audit history.
- UI screenshot and fixture credentials stay in ignored local review artifacts. No new test dependency or implementation-mirroring unit test was added for this reversible UI change.

Hosted build, protection, preservation and cleanup results will be appended after the candidate passes. The owner clicked the original USquare link on the phone; both-image/hotspot/fullscreen/rotation acceptance remains a separate device check.

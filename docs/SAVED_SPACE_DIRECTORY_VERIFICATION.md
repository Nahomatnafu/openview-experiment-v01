# Saved-tour directory clarity

October 19, 2026. Branch `codex/saved-space-directory`, based on integration `badf9a7`.

The owner could see the USquare name on the phone but did not recognize it as a link. The existing create form appeared even with a saved tour, making the wrong action look primary. The directory now shows saved tours as cards with an explicit **Open tour** action, including the client-account label when available. When tours exist, **Create another space** expands the creation form separately. For an empty account, first-space creation remains visible. Successful creation adds a saved card and closes the form; existing error handling remains.

No authorization, schema, shared data model, dependencies, lockfile, panorama code, hotspots or photographs changed. A read-only check under the actual owner's restricted authenticated role returned the existing USquare space and correct membership. This was a presentation issue, not missing ownership. A direct link to the saved tour was also provided while the UI change was prepared.

## Checks completed before deployment

- `npm run typecheck`, `npm run lint`, `npm test` (**76 passed**) and `npm run build`: passed.
- Actual local production server + real Supabase + separate synthetic client: saved-card visibility, collapsed optional form, Open tour navigation, expanded form/new-space save, empty-account first creation, and saved card restored after reload all passed.
- Synthetic checks contain empty spaces and no property photos; they do not grant another user access to the owner's tenant. Cleanup removes only that client/its empty spaces, preserving audit history.
- UI screenshot and fixture credentials stay in ignored local review artifacts. No new test dependency or implementation-mirroring unit test was added for this reversible UI change.

## Hosted result

Application commit **25b59c0**, deployment **dpl_349UM5NdpwyfZ1fKEpYVmKhKArdh**, passed the remote Linux build and was promoted to `https://openview-platform-preview.vercel.app`. Hosted browser sign-in, saved-card visibility with the creation form collapsed, and Open tour navigation to the correct space all passed with the isolated synthetic client.

Anonymous candidate requests to login, spaces, downloads and the layout each redirected to Vercel Authentication. The download page still resolves original links under `/downloads/`, and the existing bedroom-layout page remains present. Source-upload deduplication uploaded 4.3 KB of changes; the staged private artifacts were retained and are not in Git.

The synthetic client and all its empty test spaces were removed through scoped database/Auth cleanup. It held no Storage objects or property photos; audit history was retained. A fresh owner check confirmed confirmed email, configured password, owner membership, accepted invitation, **two ready assets/two scenes/one connection** unchanged. This cleanup is separate from the older disabled image-uploader identity described in RESEND_STAGING_SETUP.md; that older identity remains blocked with no memberships while its Storage ownership is resolved.

Draft PR #5 targets the integration branch; no PR was merged. The owner clicked the original USquare link on the phone; both-image/hotspot/fullscreen/rotation acceptance remains a separate device check, not a pass implied by this UI fix.

Owner follow-up: **"Yup the space tour works fine"**, describing the viewer on the phone. Record basic hosted-phone tour viewing as owner-confirmed. This is not a separate confirmation of mobile upload/edit/save, fullscreen/rotation, specific device/browser coverage or cellular with the PC off. The hosted AI editor remains unimplemented; do not confuse the working viewer with the local AI Studio experiments.

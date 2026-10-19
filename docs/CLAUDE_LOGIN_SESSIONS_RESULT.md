# Claude login/session slice — result

October 19, 2026. Branch codex/claude-login-sessions from origin/codex/platform-integration-base at ef4fe56. Draft PR targets the integration base; not merged or deployed. [Contract](PARALLEL_BUILD_CONTRACT.md) · [Assignment](CLAUDE_LOGIN_SESSIONS_HANDOFF.md).

## Plain-English result

The app now runs as a Next.js server with invitation-only email/password sign-in, logout, email-link confirmation, invitation acceptance, an account home linking to /spaces, and required authenticator (TOTP) MFA for OpenView staff. getVerifiedRequestSession now returns verified sessions; the concrete AuthorizationBackend asks the database as the signed-in user. The root local viewer and phone/Kuula behavior are unchanged (/ is still prerendered static).

**Not yet proven:** nothing here has run against the real Supabase project. This checkout has no Supabase keys, and none were searched for. All provider behavior is tested against a local fake that issues genuinely ES256-signed tokens to the real Supabase SDK. That is development evidence, not real-provider evidence. The staging checks listed below are for Codex.

## How sessions are verified

| Step | Implementation |
| --- | --- |
| Cookie read | src/lib/supabase/session-cookie.ts reads the stored access token with the SDK's own chunk/base64 helpers. It **never refreshes**: a refresh in a context that cannot write cookies would burn the rotating refresh token. |
| Verification | src/lib/auth/verify.ts calls the official `auth.getClaims(token)`. With asymmetric keys this checks the signature against the project JWKS (cached 10 min); with symmetric/unknown keys it falls back to Supabase Auth `getUser`. It also rejects expired tokens. The app then also requires iss = `<url>/auth/v1`, aud contains `authenticated`, role `authenticated`, aal1/aal2, UUID sub and non-anonymous. Any provider/network error returns null (fail closed). getSession() is never used for authority, and a source-hygiene test enforces that. |
| Strict mode | Pages, /auth/session, invitation acceptance, password change and all operator/MFA steps also call `getUser(token)`, so a signed-out session is refused immediately. **The API bridge getVerifiedRequestSession is signature-only** (no extra round trip). After sign-out a stolen access token stays valid there until it expires, which is the same exposure PostgREST has. Cloud routes needing strictness can call `getVerifiedIdentity(request, { strict: true })`. Recommend shortening the Supabase JWT expiry (e.g. 15 minutes) at staging. |
| Refresh | src/proxy.ts → src/lib/supabase/proxy.ts calls `getClaims()` per Supabase SSR guidance, only when an auth cookie exists. It forwards refreshed cookies to the route and the browser, with the SDK's no-store headers. It never redirects, blocks or rewrites. API 401s stay JSON. |
| Bridge | `getVerifiedRequestSession(request?)` returns exactly `{ userId, aal, accessToken, expiresAt }` (test-enforced key set). With a Request it reads that request's Cookie header; without one it reads next/headers cookies() first. That keeps every caller per-request rendered, and the call is deliberately not wrapped in try/catch so Next's dynamic-rendering signal is never swallowed (regression test included). |
| Authorization | src/lib/auth/backend.ts: `createSupabaseAuthorizationBackend` / `requestAuthorizationBackend(request?)`. It calls `has_tenant_permission`/`has_space_permission` through a supabase-js client whose `accessToken` is the caller's JWT, with the publishable key as apikey. There is no service-role client anywhere in auth code. Only a literal `true` grants; RPC errors throw `PermissionCheckError`. |

## Routes

| Route | Behavior |
| --- | --- |
| /login | Email/password form (Server Action). Same message for an unknown email and a wrong password; separate truthful messages for rate limit, unconfirmed and outage. No sign-up link exists. Staff are always sent to /operator/mfa after a password. |
| /auth/confirm | Email-link landing page. **GET does not consume the token**; the person presses Continue (Server Action, Origin-checked). This stops mail link scanners burning one-time links and blocks login-CSRF through crafted links. Accepted types: invite, recovery, email, email_change. `signup` and `magiclink` are refused. invite/recovery continue to /account/password. |
| /auth/callback | PKCE `code` exchange (needs this browser's verifier cookie). |
| /auth/logout | POST only (GET returns 405). Requires a same-origin Origin, or Sec-Fetch-Site: same-origin when Origin is missing. Revokes the session (`scope: local`), expires every auth cookie chunk and 303-redirects with a relative Location. If the provider cannot confirm, it says "signed out on this device…". |
| /auth/session | Safe JSON for the browser: userId, email, aal, expiresAt. Never the token. Returns 401 JSON when signed out. no-store. |
| /accept-invite?token= | Validates the 64-hex format, requires a strict session, then calls `accept_tenant_invitation` as the user. Mismatch, reuse, expiry and revocation get one generic message (the database already reports them identically). Outages get a separate retry message. Signed-out visitors get a sign-in link that returns here. |
| /account | Server-checked. Shows memberships (RLS-filtered), MFA state, and links to **/spaces**, operator tools (staff only) and password; sign-out button. |
| /account/password | Set or change the password (12–72 characters), used after invite/recovery links. |
| /operator, /operator/mfa | Staff only (`platform_staff` row read as the user). aal1 staff are redirected to TOTP enroll or verify, and only aal2 is allowed. Factor IDs are taken from the provider's list for this user; a client-supplied factor ID is accepted only if it is that user's own pending factor. The QR is rendered via `<img>` only after checking it is a provider data:image/svg+xml URI. The database independently requires aal2 for operator permissions. |

Shared: helpers src/lib/auth/http.ts (`isSameOriginMutation`, `jsonNoStore`, `noStoreHeaders`), which Codex can reuse in /api/spaces. Also `safeNextPath` (same-origin paths only; also refuses //, backslashes, control characters, /login and /auth/*). The confirm and callback routes alone reduce an absolute URL to its path, and only on the exact request host, so Supabase `redirectTo` works.

## Security headers and caching

- next.config.ts: static export removed, `poweredByHeader: false`, `nosniff` everywhere. Auth paths get `Referrer-Policy: no-referrer` (invitation tokens and link hashes appear in URLs), `X-Frame-Options: DENY` and `frame-ancestors 'none'`. The root viewer is not frame-restricted (embeds are planned).
- Runtime-observed: protected pages return `Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate`. Auth route handlers set the same explicitly. The root viewer keeps its static cache header.
- Auth cookies: `HttpOnly; SameSite=Lax; Path=/`, and `Secure` except under `next dev`. No browser Supabase client exists, so page scripts cannot read tokens. Local caveat: `next start` over plain http works on localhost in Chrome/Firefox, but Safari may refuse Secure cookies on http.

## Environment

| Name | Where | Notes |
| --- | --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | build **and** runtime | Inlined at build. https, or http only for localhost/127.0.0.1. |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | build and runtime | Browser-safe key. |
| SUPABASE_SECRET_KEY | unused by this slice | Listed in .env.example as server-only. |

Unconfigured builds succeed. Pages then say "Sign-in is not configured" and every session check returns null.

**Supabase project settings Codex must confirm on staging** (not changed by me):
1. Auth: disable public sign-ups and anonymous sign-ins (the app has no sign-up path, but the provider must refuse too). Enable TOTP MFA.
2. URL configuration: Site URL plus redirect allow-list entries for the staging origin.
3. Email templates for invite/recovery:
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next={{ .RedirectTo }}` (type=recovery for recovery). Tenant invitation tokens stay separate: create the auth user with `redirectTo = https://<staging>/accept-invite?token=<tenant token>`. One email then goes confirm → password → accept.
4. Optionally shorten JWT expiry; see Strict mode above.

## Tests (actual, this checkout, no Supabase credentials)

| Check | Result |
| --- | --- |
| npm run typecheck | Pass |
| npm run lint | Pass, 0 problems |
| npm test | **57 passed** / 6 files (14 previous + 43 new) |
| npm run test:studio | 19 passed, 0 failed, 0 skipped |
| npm run test:db (PGlite simulator) | 49 passed / 2 skipped (the two real-Storage-API cases; unconfigured) |
| npm run build | Pass. / static; all 10 auth routes dynamic; Proxy present |
| npm audit --omit=dev | 0 vulnerabilities. Full `npm audit` reports the same pre-existing dev-only `braces` advisory as the base lockfile. |
| Mutation checks (temporary edits, reverted) | 11 weakened guards tried; 9 caught (2 of them only after tests were added for them). The 2 survivors each remove one of two mutually redundant redirect guards (the `//` prefix check and the URL-origin check); either alone still blocks the case. Caught: issuer, anonymity and strict checks; literal-true grants; the CSRF fallback; foreign factor IDs; the invitation token format; HttpOnly; JSON 401 versus redirect. |

New suites: src/lib/auth/session.test.ts, flows.test.ts, request-session.test.ts. Covered:
- **Sessions:** unauthenticated, malformed, expired and tampered sessions (payload swap claiming aal2, same-kid wrong key, unknown kid, alg none/HS256); wrong issuer, audience, role or aal, and anonymous; provider outage.
- **Users and cookies:** cross-user separation, another project's cookie, chunked cookies.
- **Strict mode and refresh:** strict versus signature-only after sign-out; no refresh inside the bridge; proxy refresh, revoked refresh token and anonymous passthrough.
- **Authorization and sign-in:** caller-JWT RPC headers, literal-true grants, 401 with no database call, fail-closed outage; sign-in messages and staff routing.
- **Logout and links:** cross-site, Origin-less, success and partial cases; session JSON never containing the token; PKCE without a verifier; one-time email links; password rules.
- **Invitations and MFA:** acceptance, reuse, mismatch, expiry, malformed token without a database call, outage; operator TOTP enrollment, wrong code, foreign factor, aal2 upgrade and forged-aal2 denial; redirect/CSRF helpers; source hygiene (no secret key, service role, getSession or dangerouslySetInnerHTML).

**Runtime smoke (manual, not committed):** I ran `next start` on a production build pointed at the same fake provider served over local HTTP and checked with curl:
- **Anonymous:** / static 200. /account and /operator 307 to /login with no-store and frame/referrer headers. /auth/session 401 JSON. GET logout 405; cross-site POST logout 403. `next=//evil.test` reduced to /account.
- **Signed in:** /account 200 showed the email, membership and /spaces link, and the access token did not appear in the HTML. Tampered and malformed cookies redirected to login with a session-expired notice. An expired access token was refreshed by the proxy (new HttpOnly cookie, no-store).
- **Operator:** a client user is refused operator tools. A staff aal1 session was redirected to /operator/mfa; a staff aal2 session got 200.
- **Logout and replay:** 303 with relative `/login?notice=signed-out` and the cookie expired. Replaying the old cookie afterwards was refused on /account, /operator and /auth/session; /login rendered without a loop.
- **Links:** /auth/confirm GET rendered Continue and made zero verify calls. `type=signup` was refused.

That smoke run found two defects, both fixed and re-verified: logout used the proxied absolute host, and pages accepted a signed-out cookie until expiry. The build itself had earlier exposed a third: protected pages were prerendered when built without env. Now fixed, with a regression test.

## Not run here (Codex, staging)

- Real GoTrue sign-in/sign-out/refresh, PostgREST permission RPCs under issued JWTs, real JWKS/asymmetric-key behavior, email templates, real TOTP enrollment, rate limits.
- Two synthetic clients across devices: each sees only its own space; revoked membership and foreign access fail.
- Browser checks (Safari/iOS cookies, back/forward cache, phone layout of the auth pages).
- No email or invitation was sent, no Supabase setting changed, nothing deployed.

## Integration notes and blockers

1. **Static hosting assumptions:** the `start` script is now `next start`. scripts/serve.mjs and the out/ directory are no longer used; I left serve.mjs untouched. README's "static in out/" instructions need Codex's update. The protected Vercel /downloads and /usquare-layout previews are not in this repo's public/. Preserve or relocate them before any server-runtime deployment replaces that project.
2. No shared contract file changed (session-contract.ts, model.ts, viewer untouched). getVerifiedRequestSession's signature and return type are unchanged. The added exports (`getVerifiedIdentity`, `requestAuthorizationBackend`, http helpers) are additive.
3. /spaces is linked from the account and operator pages but not created here (Codex's route).
4. Dependencies added (exact pins): @supabase/ssr 0.12.7 (published Sept 8), @supabase/supabase-js 2.117.2 (published Sept 25, within ssr's ^2.114 peer range; 2.118.0 was skipped as only 4 days old).
5. Self-hosting on more than one instance needs `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`; Vercel does not.
6. The SDK logs a refresh failure (for example a reused refresh token) to the server console from the proxy. The log contains no token, but expect that noise in logs.

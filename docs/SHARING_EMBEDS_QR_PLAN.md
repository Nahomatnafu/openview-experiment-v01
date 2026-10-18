# Permanent tour links, embeds and QR codes

> Owner decision, October 18, 2026: the hosted application is **OpenView the Platform**, under openviewhomes.com. **Supabase Auth** and **Stripe** are selected. The owner agreed to the remaining business direction; see [the decision record](OWNER_DECISIONS_PENDING.md) and [current business summary](BUSINESS_PRICING_AND_UPDATES_SUMMARY.md) for the revised Apartment offer. Approved direction does not mean a feature is deployed or a security/quality test has passed.

October 18, 2026. Implementation proposal; no domains, public links or QR endpoints have been deployed. Coordinate persistence contracts with Claude's P1 foundation before coding.

## Domain and link design

Keep openviewhomes.com for marketing, app.openviewhomes.com for private accounts/editor, and tours.openviewhomes.com for the public viewer. A subdomain belongs to the same registered domain; no second domain purchase is needed. DNS and HTTPS hosting still need configuration. If an exact root-domain path is wanted, add a route on the existing website: https://www.openviewhomes.com/t/EXAMPLE_ID redirects to the canonical tour URL. DNS alone cannot route a URL path; the marketing host must support a redirect/rewrite. Verify its deployment access first.

Suggested canonical link: https://tours.openviewhomes.com/t/EXAMPLE_ID. Generate a cryptographically random 128-bit-or-greater identifier, enforce a database uniqueness constraint and retry a collision. A friendly room name is optional display text; don't expose sequential database IDs, client emails or street addresses in generated URLs. Sample URLs in this document are placeholders, not live tours.

A link resolves to the space's current approved published release, not an editable draft or expiring image URL. Keep the link stable when a client changes a room name, when we publish an approved variation, or when we roll back. An optional allowlisted variation parameter can open a specific published design; define a fallback to the original if that design is withdrawn. No query parameter may reveal unpublished assets. Original versus AI badges remain visible in full tours, embeds and previews.

Proposed contract (names provisional): a share record contains tenant/space, random public ID, visibility, enabled flag, optional expiry, allowed embed origins and publication reference. Publication points to immutable release manifests with exact panorama versions and hotspot graphs. A release update is atomic and audited. Do not put permanent service credentials into a manifest. Public manifests contain only the minimum approved viewer metadata.

## Visibility, retention and revocation

| Mode | Behavior |
| --- | --- |
| Public | Anyone can view the approved tour; indexing only with the client's explicit choice. |
| Unlisted | Anyone with the link can view; excluded from our directory and search indexing. This is not confidential access control. |
| Restricted | Require an authorized viewer identity or a separate password/access grant. Ship only after the relevant access flow is tested. |
| Disabled/expired | Return a neutral unavailable page; no fresh media grants. Never silently publish a draft as a fallback. |

Public viewing does not require joining the client's organization or signing into the editor. Never put login tokens, password-reset tokens, signed image URLs or service keys in a QR code. Treat shared links as redistributable. Anyone who can view an image can potentially retain it; revocation cannot erase screenshots or downloaded copies.

Keep originals and drafts private. Resolve release authorization before serving approved derivatives. For protected assets, use short-lived signed URLs (proposed maximum five minutes) or an authorization-aware media gateway; prevent caching from defeating revocation. Public copies require cache invalidation and a stated removal delay. A metadata-only revocation is insufficient if images remain publicly accessible. Redact restricted share tokens in logs, set a restrictive referrer policy and avoid third-party trackers on sensitive tours. [Referrer policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy).

Proposed acceptance target: disabling a link blocks new manifest requests immediately and new protected media access within the documented five-minute URL lifetime. Already loaded media cannot be recalled. Verify actual CDN and service-worker behavior, including offline caches, before publishing that promise. On payment suspension, the same stable URL can show an unavailable page, then resume after recovery without reprinting the QR.

## Client-facing share panel

Offer three tabs: Link, Embed, QR. Show the selected published release, Original/AI status and visibility. Actions: copy link, preview as visitor, copy embed code, download QR, revoke/regenerate, and view allowed websites. Show clear errors and success only after saving. Drafts get an operator preview flow with expiry, never a public publish button bypass.

A proposed responsive embed, with a generated ID and escaped title:

~~~html
<div style="width:100%;aspect-ratio:16/9;min-height:320px">
  <iframe
    src="https://tours.openviewhomes.com/embed/EXAMPLE_ID"
    title="Explore this space in OpenView"
    width="100%" height="100%"
    style="border:0"
    loading="lazy"
    allow="fullscreen"
    allowfullscreen
    referrerpolicy="no-referrer">
  </iframe>
</div>
~~~

This code is an implementation example only. The embed route is not live. A direct-link fallback should accompany it for CMS platforms that strip iframes. Do not add microphone/camera/geolocation permissions to a basic tour. Add motion permissions only if that feature is implemented and explicitly requested by the viewer.

Use response-header Content-Security-Policy frame-ancestors to restrict embedding to the client's approved HTTPS origins when requested. Editor/account pages must block embedding. The embed route must not accidentally inherit an X-Frame-Options SAMEORIGIN/DENY policy that prevents intended client embeds. CORS controls data requests, not whether a page can be framed. [Browser framing rules](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors).

For public/unlisted tours, avoid relying on third-party cookies for basic iframe viewing. Restricted tours may need a top-level authenticated viewer when browser cookie policy prevents the protected embed; do not weaken access control to work around it. If using postMessage for responsive height or control, validate exact origin, source window and message schema. A parent hostname or Referer alone is not identity authorization.

## QR generation

Generate QR images within OpenView using a reviewed local library; no paid third-party QR subscription is needed. The open-source node-qrcode package supports PNG/SVG output and configurable error correction. Its use would be a separately reviewed dependency change, not installed in this branch. [Project documentation](https://github.com/soldair/node-qrcode).

Encode the permanent tour link. Offer PNG for quick use and internally generated SVG for print (this does not permit arbitrary SVG uploads). Use dark green or black on white, four-module quiet zone, and a high enough output size; 1024-pixel PNG is a useful download default. Keep the URL short, avoid decorative distortion and test actual printed sizes/distances. Launch without logos over QR modules. Print the readable URL below as a fallback. A static QR plus our editable publication pointer already gives updateable content.

Optional later analytics: a separate random campaign alias identifies a flyer or venue sign and resolves only to an OpenView share record. Never accept an arbitrary external redirect destination. Store aggregate views with bot filtering and retention limits; don't promise exact people counts from scans. Disclose any analytics and respect the applicable consent requirements. Revoking/rotating the public ID changes the QR destination, so warn before invalidating printed material.

## Mobile and verification

Use HTTPS, responsive full-height viewer layouts, touch-size controls, lazy-loaded panorama tiles, a poster while loading and portrait/landscape resize handling. A fullscreen button needs a user gesture. Browser orientation lock is not universally supported, so provide a normal rotate-your-phone fallback; never promise automatic rotation on every iPhone. [Orientation API limitations](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock).

Acceptance: inspect one published synthetic tour on iOS Safari and Android Chrome over cellular, not just the local Wi-Fi pairing page. Test original/AI toggle, hotspots, back/forward, fullscreen and orientation, slow connections and small screens. Embed it in a separate HTTPS origin and at least one real client CMS (WordPress, Wix or Squarespace as relevant), including allowed and disallowed origins. Confirm drafts remain unreachable, signed URLs expire, link removal works through the CDN, rollback preserves the stable URL, and QR scans on two physical phones open the correct approved tour. Validate a paper print as well as the on-screen QR. Public thumbnails must not reveal restricted room images.

## Delivery order

1. Review tenant/auth and release contracts with Claude's branch.
2. Build publish/release resolver, private media delivery and stable links using synthetic fixtures.
3. Build read-only responsive viewer and embed route with origin policies.
4. Add share panel and local QR export, then test revocation and mobile/cellular delivery.
5. Configure owned domain DNS/HTTPS and update marketing links only after preview acceptance.

No property photos or generated private variations are committed to Git. Existing Kuula tours remain working while OpenView sharing is developed; do not migrate client links until their new tour is approved.

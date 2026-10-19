# OpenView staging email setup

October 19, 2026. **SMTP delivery and owner onboarding now work.** Resend reports the auth domain Verified and both the named owner's invitation and password-recovery test **Delivered**. The owner created the restricted sending key and entered it into Supabase directly; the secret was not read or copied into Git. Both confirmation templates are saved and were reloaded to check persistence. The owner reported successful invitation/password setup, tenant acceptance and recovery/password replacement. Confirmed email, a configured password, owner membership, cleared recovery state and a user update after the recovery request were independently checked in staging. The recipient and one-time setup state remain in ignored local configuration, not application source. Physical-phone acceptance is still pending.

## Plain-English setup

1. The owner creates/signs into a Resend account, chooses their password and accepts the provider's terms directly. Keep the Free plan; no upgrade or payment setup is needed for this preparation.
2. The dedicated sending subdomain **auth.openviewhomes.com** is now verified, with sender **OpenView <no-reply@auth.openviewhomes.com>**. This separates transactional mail from the marketing website and any existing business inbox.
3. Resend supplies the exact verification records. Prepare those records for review in the existing domain's DNS provider. Do not invent DKIM/SPF values, replace the website's A/CNAME records or overwrite the existing domain's mail records. DNS publication is a separate reviewed step.
4. Once the domain is verified, create a sending-only key scoped to this domain. Save the key only in provider settings or the designated ignored local file, never chat, Git, browser code or the Vercel public environment.
5. Configure Supabase staging SMTP and the two templates below, then test one owner invitation, link confirmation, password setup and recovery. Only that identified owner recipient is authorized; no customer invitations are sent as part of setup.

Free currently includes **3,000 transactional emails/month, up to 100/day**. This is a sending limit, not a reason to enable paid overages. [Current Resend pricing](https://resend.com/pricing). Supabase's built-in sender is intended for project-team testing and does not replace production email delivery. [Supabase SMTP guidance](https://supabase.com/docs/guides/auth/auth-smtp).

## Supabase configuration to enter after verification

| Setting | Value |
| --- | --- |
| Sender name | OpenView |
| Sender address | no-reply@auth.openviewhomes.com, after verification |
| SMTP host | smtp.resend.com |
| SMTP port | 465, implicit TLS |
| SMTP username | resend |
| SMTP password | Sending-only Resend API key, kept private |
| Site URL | https://openview-platform-preview.vercel.app |
| Redirect allow-list | Existing protected preview origin only |

The key belongs in Supabase's SMTP configuration; this authentication path does not need a Resend secret in the browser or a new application dependency. [Resend's Supabase SMTP instructions](https://resend.com/docs/send-with-supabase-smtp), [SMTP security settings](https://resend.com/docs/send-with-smtp).

## Actual DNS records prepared for owner review

Resend created pending domain `auth.openviewhomes.com` in us-east-1, ID `bcc90b33-2b19-4ade-8717-e0f524106f08`. Its dashboard generated the following records on October 19. These are public DNS values, not API secrets. The authoritative nameservers resolve to `dns1.registrar-servers.com` and `dns2.registrar-servers.com`; Resend's provider link opens Namecheap's Advanced DNS for this domain.

Enter hosts relative to **openviewhomes.com**, not relative to the auth subdomain. Compare existing records first; do not replace any conflict silently. TTL is Automatic.

| Type | Host | Value |
| --- | --- | --- |
| TXT | `resend._domainkey.auth` | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDQ3D58pscYM/mSAcH6zBkJagO038UnIAcMXi9p9mxFdPtyKV9JDcT1Ek+Itz5WyethF53uQKzvWhJ86gKeIaKwytyn7z/mbkO6VbEcdHgao2ZW5exNqJzqdblowLxGzUe5jlKshBF5qnimcFNJ+Dcm46mYGdEYMBQnHqfSGi5LBwIDAQAB` |
| CNAME | `rsend.auth` | `rsend.forge.rmta.net` |
| CNAME | `send.auth` | `send.forge.rmta.net` |

The actual provider now supplies CNAMEs for its sending setup; use these exact dashboard values rather than substituting older generic MX/SPF examples. Receiving remains disabled. The optional `_dmarc` suggestion has **not** been applied: first inspect existing policy and determine the correct subdomain scope. No website A/CNAME, root MX or existing business-email record is part of this proposed change.

Publication update: the owner signed into Namecheap and explicitly approved these exact three additions. All three were saved with Automatic TTL; the Namecheap interface retained the original `@` A record (`76.76.21.21`), `www` CNAME (`b0ef15d501aafca0.vercel-dns-017.com.`) and root email-forwarding SPF. Public DNS at `1.1.1.1` returned the matching DKIM TXT and both CNAME targets; assertions also confirmed the existing website destinations. The first immediate query had not observed propagation; this was not treated as verification success. Resend subsequently reported **Verified**, observed directly in its domain dashboard.

SMTP follow-up: the initial saved form had an unverified stored password while Resend listed no keys; this was correctly not called working email. The owner subsequently created **OpenView staging Supabase SMTP** and saved its key directly in the SMTP Password field. Resend's key detail page independently confirms **Sending access**, domain **auth.openviewhomes.com**, with an actual use for the invitation. No full key was read, stored in application code or entered by the agent. Successful Supabase API acceptance and Resend Delivered events now establish actual SMTP delivery.

The domain Configuration tab offers to configure tracking metrics, with no tracking subdomain configured. No tracking domain or recipient-mail TLS policy was changed. A read-only preflight confirmed no existing named-owner Auth account. A trusted staging bootstrap issued a 24-hour, email-matched invitation only for the isolated demo tenant, then Supabase sent its account invitation with the tenant-acceptance redirect. The owner chose their own password and accepted in the application. Database checks confirmed email verification, a configured password, accepted invitation, owner membership, **two ready images/two scenes/one connection**. This did not grant global platform administration or bypass operator MFA.

The demo account is now **OpenView Demo**, with space **USquare · Apartment 329**. Its two original asset IDs, statuses and hashes were unchanged after handoff. Temporary test access was removed: the synthetic user is banned and has zero memberships. Its Auth identity is retained because Storage objects still name it as owner; deleting its photographs to delete the identity would destroy the demo. Its local plaintext test password and consumed application-invitation token were removed. Audit history is retained. Future deletion/reassignment of that disabled identity requires a supported Storage ownership procedure; no direct Storage-row deletion or ownership rewrite was attempted.

## Templates saved and reloaded

These point to the existing server confirmation page, where a human presses Continue. They do not silently consume a one-time link on GET. Both were saved after the owner enabled custom SMTP, and their subjects/bodies persisted on a fresh load. Resend reports both actual emails Delivered. The owner reported successful invitation and recovery flows, and database postconditions confirm continuing owner access and cleared recovery state. The owner's replacement password was never read or used by the agent.

The initial recovery postcondition check incorrectly required `recovery_sent_at` to remain populated. It returned null after completion; this was a check-assumption error, not an application failure. Supabase's [UpdatePassword implementation](https://github.com/supabase/auth/blob/master/internal/models/user.go) clears both the recovery token and timestamp. The corrected read-only check passed: confirmed email, configured password, empty recovery token, cleared timestamp, user updated after the known request and retained owner membership. An empty token alone would not prove recovery; the two actual email deliveries and the owner's successful UI report are separate evidence. No audit-log record or independent agent sign-in with the new password is claimed.

Invitation subject: **Your OpenView account invitation**

```html
<h2>Welcome to OpenView</h2>
<p>You have been invited to access your private spaces.</p>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=invite&amp;next={{ .RedirectTo }}">Set up your account</a></p>
<p>If you were not expecting this invitation, ignore this email.</p>
```

Recovery subject: **Reset your OpenView password**

```html
<h2>Reset your OpenView password</h2>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&amp;type=recovery&amp;next={{ .RedirectTo }}">Choose a new password</a></p>
<p>If you did not request this, ignore this email.</p>
```

The application invitation token is separate from the provider token hash. Use the reviewed `/accept-invite?token=…` redirect; do not log either token or put real values into documentation. Current generated tenant tokens are hex, so the nested redirect has no arbitrary user-supplied query string. Verify actual rendered links during the owner delivery test.

## Acceptance before client onboarding

- Sender domain is verified, TLS is enabled and SMTP credentials are stored privately.
- Invitation reaches the named owner; Continue → password setup → invitation acceptance works, including a fresh browser and an expired/reused link.
- Recovery reaches that same owner and completes; no token appears in app logs/analytics or shared cache.
- Staff MFA is enrolled by the actual owner, not by an agent on their behalf.
- Failed delivery, throttling and provider outage produce honest retry messages. Stay within the Free limits; no paid plan/overages activated automatically.

Completed evidence: domain verification; scoped sending key; stored SMTP configuration; persisted templates; actual invitation and recovery email delivery; owner-reported successful invitation confirmation/password setup/tenant acceptance and recovery; matching database postconditions; scoped demo handoff and synthetic-access revocation. Still open: expired/reused email-link behavior with the real provider, failure/throttling UI, owner staff-MFA enrollment and physical phone acceptance. There is no self-service Forgot password request form yet; this recovery test was initiated through the provider SDK for the identified owner. Add a rate-limited, non-enumerating recovery-request UI before client launch. The current protected demo is not a public client launch.

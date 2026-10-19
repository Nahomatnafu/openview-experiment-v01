# OpenView staging email setup

October 19, 2026. Owner selected Resend's Free plan for invitation and password-reset delivery. The owner account recipient is recorded in ignored local setup configuration, not application source. No provider account, API key, DNS record, SMTP configuration or email delivery is claimed complete by this document.

## Plain-English setup

1. The owner creates/signs into a Resend account, chooses their password and accepts the provider's terms directly. Keep the Free plan; no upgrade or payment setup is needed for this preparation.
2. Add a dedicated sending subdomain, proposed **auth.openviewhomes.com**, with sender **OpenView <no-reply@auth.openviewhomes.com>**. This separates transactional mail from the marketing website and any existing business inbox. The subdomain is a proposed configuration until its actual DNS records are available and reviewed.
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

## Templates prepared for review

These point to the existing server confirmation page, where a human presses Continue. They do not silently consume a one-time link on GET. Configure templates only after SMTP is functional; a saved template is not evidence of delivery.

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

Until these pass, report password-based staging tests separately from invitation/recovery delivery. The current protected demo is not a public client launch.

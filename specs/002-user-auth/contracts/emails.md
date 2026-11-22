# Contract: Auth Emails

**Feature**: [../spec.md](../spec.md) | **Date**: 2026-11-14

> **Since specs/014-order-emails:** the common layout is defined by
> [014 contracts/emails.md](../../014-order-emails/contracts/emails.md) (branded header, footer
> links, shared block layout). The per-email table, delivery behaviour and testing contract below
> still apply to the three auth emails.

Every email is built by `src/lib/email/templates/*.ts` and sent through `sendEmail()`
(research R4). All text comes from `emails.*` in `messages/{en,ar}.json` (FR-030–FR-032).

## Common structure

- **Envelope:** `From` is `EMAIL_FROM`, `To` is the account email, and `Subject` is translated.
- **Bodies:** each email has both an HTML and a plain-text body, with the same content.
- **HTML:**
  - `<html lang="{locale}" dir="{ltr|rtl}">`, with inline styles only and a single column.
  - `text-align: start` throughout, so the layout mirrors in Arabic.
  - The button link also appears as a plain URL underneath, for email clients that block buttons.
- **Greeting:** "Hi {name}," with `{name}` HTML-escaped. Arabic, Latin and mixed names are allowed.
- **Footer:** the store name, and "You're receiving this because someone used this address at
  {storeName}."
- **Language:** the locale comes from the email context, falling back to `User.locale` and then
  `en` (FR-031, research R5).
- **Links:** every link is absolute and built from `BETTER_AUTH_URL`, and it contains the email's
  locale (FR-033).

## Emails

| Email | Sent when | Link | Body must state | Spec |
|-------|-----------|------|-----------------|------|
| `verification` | After sign-up; on a resend for an unverified account | `{BASE}/{locale}/verify-email/{token}` | What the link does ("confirm your email address"); "This link expires in 24 hours"; "If you didn't create an account, you can ignore this email." | FR-006, FR-008, FR-010, FR-032 |
| `passwordReset` | On a forgot-password request for an existing account | `{BASE}/{locale}/reset-password/{token}` | "Choose a new password"; "This link expires in 1 hour"; "If you didn't ask to reset your password, you can ignore this email; your password won't change." | FR-023, FR-024, FR-032 |
| `passwordChanged` | After a completed reset | `{BASE}/{locale}/forgot-password` (there is no token) | "Your password was just changed"; "If this wasn't you, reset your password now using the link below." It must not include a reset token | FR-026, FR-032, clarification Q4 |

## Delivery behaviour

- **Order on sign-up:** sending happens after the user row exists.
  - If the send fails, the action returns `emailSendFailed`. The account stays, and the user can
    resend.
  - The throttle event is recorded only after a successful send, so a failed send doesn't start
    the 60-second wait.
- **Password-changed email:** it is sent from Better Auth's `onPasswordReset` hook.
  - A send failure is logged but doesn't undo the reset, because the password change has already
    happened.
- **Throttle events:** each email type records its event, `VERIFICATION_EMAIL` or `RESET_EMAIL`.
  `passwordChanged` is not throttled, because it is only sent after a successful reset.

## Testing contract

- **File transport:** `EMAIL_TRANSPORT=file` writes `.outbox/{timestamp}-{type}-{random}.json`,
  containing `{ to, subject, html, text, type, locale, links: string[] }`.
- **Reading emails in e2e:** tests pick the newest file for a `to` address and follow `links[0]`.
- **Send failures in tests:** with the `log` or `file` transport, sending to any address at the
  domain `send-fail.test` throws, so tests can check `emailSendFailed`. The `resend` transport has
  no such rule, and production only allows `resend`.
- **Unit tests,** run for each template in both locales:
  - `dir` is correct.
  - The subject isn't empty.
  - The name is escaped (`<script>` becomes `&lt;script&gt;`).
  - The link path starts with `/{locale}/`.
  - The expiry text is present for `verification` and `passwordReset`.

# Contract: "Google login was added" email

**Feature**: 021-google-login (FR-025, FR-026, clarification 3)

**Template**: `src/lib/email/templates/google-linked.ts`, built with the shared branded layout
(`src/lib/email/render.ts`, colors from `email-theme.ts`), like `password-changed.ts`.

**When**: once, from `account.create.after`, when a `google` account row is created for a user who
already had another account row (research R7). Never for a Google sign-up, never for a later
Google login.

**Sending**: `after(() => sendEmail(...))`; never awaited by the login, never retried. A failure is
logged (`email failure`, `userId`, reason) and changes nothing else.

| Part | Content |
|------|---------|
| To | the account's email |
| Language | the account's `locale` (Arabic is RTL) |
| `meta.type` (file transport) | `googleLinked` |
| Subject | en: "Google login was added to your Zahra account" (translated) |
| Greeting | by the account's name |
| Body | Google login was added on {date and time} (`formatDateTime`, `STORE_TIME_ZONE`). You can now log in with Google or, if you have one, your password. |
| If it wasn't you | Reset your password at once with the link below, and contact us. |
| Links | `/{locale}/forgot-password` and `/{locale}/contact` only. No login or reset token. |
| Must not contain | the Google account id, any token, the IP or device |

All text comes from the `emails.googleLinked.*` keys in both message files.

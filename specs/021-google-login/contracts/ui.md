# Contract: UI and messages

**Feature**: 021-google-login

## Auth card layout (login and sign-up)

```text
┌──────────── auth card (existing AuthPanel) ────────────┐
│ Heading / intro (unchanged)                            │
│ [form alert: google error | throttle] (FormAlert)      │
│ ┌────────────────────────────────────────────────────┐ │
│ │ [G]  LOG IN WITH GOOGLE                            │ │  ← GoogleLoginButton, full width
│ └────────────────────────────────────────────────────┘ │
│ ───────────────────────  OR  ───────────────────────   │  ← AuthDivider
│ Email / password form (unchanged)                      │
└────────────────────────────────────────────────────────┘
```

- Order (clarification 1): Google button first, then the divider, then the email form, on both pages.
- Arabic: the same order; the row is mirrored by the document direction, the mark sits at the start
  (right) of the label. No `left`/`right` classes.
- Hidden entirely (button and divider) when `GOOGLE_LOGIN_ENABLED` is false (FR-006).
- No horizontal scrolling at 320, 768 and 1280 px in either language (SC-007); the label wraps to
  two lines before it clips.

## `GoogleLoginButton` (`src/components/auth/google-login-button.tsx`, client)

| Prop | Type | Notes |
|------|------|-------|
| `from` | `"login" \| "signup"` | picks the label and is sent as a hidden field |
| `next` | `string` | hidden field |
| `wishlistProduct` | `string \| null` | hidden field |

- A `<form action={formAction}>` around a shadcn `Button` (outline variant, `w-full`, same height
  as the form's submit button, the store's radius, `label-caps`). Not Google's own button styling;
  only the mark is Google's (FR-002).
- Mark: `<img src="/images/brand/google-g.svg" alt="" width={18} height={18}>` before the label.
- Pending (`useFormStatus`): the spinner replaces the mark, the button is disabled and
  `aria-busy`; with JavaScript off the browser simply navigates (FR-004, FR-005).
- Focus: the shared visible focus ring. Accessible name = the visible translated label.
- Its own `FormAlert` for `tooManyAttempts` (with minutes) and `unexpected`.

## `AuthDivider` (`src/components/auth/auth-divider.tsx`, server)

Two `h-px flex-1 bg-border` lines with the translated `auth.google.or` between them in
`label-caps` and `text-muted-foreground`. The lines are `aria-hidden`; the word is plain text.

## Google error alert on the pages

The page reads `?google=` (routes.md) and shows `auth.google.errors.<key>` in the existing
`FormAlert` at the top of the card, `role="alert"`.

## "My account" password section without a password

```text
Password
You log in with Google. To also log in with your email and a password, set one:
[ SET A PASSWORD ]          ← sends the reset email to the account's address
(after) ✓ We sent a link to sara@example.com. It works for 1 hour.
```

`ChangePasswordForm` is replaced by `SetPasswordLinkForm`
(`src/components/account/set-password-link-form.tsx`) when `hasPassword` is false.

## Message keys (both `messages/en.json` and `messages/ar.json`)

| Key | English |
|-----|---------|
| `auth.google.login` | Log in with Google |
| `auth.google.signup` | Sign up with Google |
| `auth.google.or` | or |
| `auth.google.errors.cancelled` | Google login was cancelled. You can try again, or use your email and password. |
| `auth.google.errors.emailNotVerified` | Google hasn't confirmed this email address yet. Use another Google account, or sign up with your email. |
| `auth.google.errors.accountMismatch` | This email is already connected to a different Google account. Log in with that Google account, or with your email and password. |
| `auth.google.errors.failed` | Google login didn't work. Please try again, or use your email and password. |
| `account.password.googleOnly` | You log in with Google. To also log in with your email and a password, set one. |
| `account.password.setPassword` | Set a password |
| `account.password.linkSent` | We sent a link to {email}. It works for {hours, plural, …} hour(s). |

Arabic text is written with the copy, not machine-translated; `linkSent` uses `{hours, number,
latn}` and all six Arabic plural forms. "Google" stays in Latin letters in Arabic, as Google's
branding rules require. `tooManyAttempts` and `unexpected` reuse the existing `auth.errors.*` keys.
Exact wording may change during design; keys and meanings may not.

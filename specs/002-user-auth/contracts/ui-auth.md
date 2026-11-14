# Contract: Auth UI (Forms, Account Menu, Messages)

**Feature**: [../spec.md](../spec.md) | **Date**: 2026-11-14

This contract covers user-visible structure, accessible names and behaviour. E2E tests use the
roles and names given here as selectors. The names shown are English; Arabic uses the
matching translation keys.

## Forms (all auth pages)

Every form follows these rules:

- **Labels:** each field has a visible `<label>`. Every field and button name comes from
  `auth.*` messages. There is no placeholder-only labelling.
- **Field errors:** an error is rendered next to its field, and the field gets
  `aria-invalid="true"` and `aria-describedby` pointing to the error.
- **Form errors:** form-level errors appear at the top of the form in a `role="alert"` region.
  The region receives focus after a failed submission.
- **Pending state (FR-029):** while the form is submitting, the submit button is disabled, shows
  a spinner and pending text (for example "Logging in…"), and has `aria-busy="true"`. This also
  prevents double submission.
- **Kept values (FR-028):** after an error, name and email keep their values, and password fields
  are cleared.
- **Password fields (FR-005):**
  - Each password field has a show/hide toggle: a `button` with `aria-pressed` and the name
    "Show password" / "Hide password". The toggle is a Client Component.
  - Password fields use `autocomplete="new-password"` on sign-up and reset, and
    `autocomplete="current-password"` on login.
- **Email fields:** `type="email"`, `autocomplete="email"`, and `dir="ltr"`, so that Latin
  addresses display correctly inside right-to-left pages.
- **Password rules (FR-004):** the rules are shown under the password field on the sign-up and
  reset pages before submission. The text is "At least 8 characters".
- **Layout:** forms are a single column, mobile-first and at most `max-w-md`. They use only
  logical utilities, and no element causes horizontal scroll at 320px.

### Per page

| Page | Fields | Submit | Links |
|------|--------|--------|-------|
| Sign up | Name, Email, Password | "Create account" | "Already have an account? Log in" |
| Check your email (sign-up success panel) | — | "Resend email" (shows a countdown while `resendTooSoon`) | "Back to log in" |
| Log in | Email, Password | "Log in" | "Forgot your password?", "New here? Create an account" |
| Forgot password | Email | "Send reset link" | "Back to log in" |
| Reset password | New password, Confirm new password | "Change password" | — |
| Verify email (expired / invalid) | Email (prefilled when known) | "Send a new link" | "Back to log in" |

The check-your-email panel has a `role="status"` heading "Check your email" and names the
address: "We sent a link to sara@example.com".

## Error messages (FR-027)

| Key (`auth.errors.*`) | Where | English text (Arabic in `ar.json`) | Next step offered |
|-----------------------|-------|-------------------------------------|-------------------|
| `invalidCredentials` | Login form | The email or password is incorrect. | Link: "Forgot your password?" |
| `emailTaken` | Sign-up form | An account with this email already exists. | Links: "Log in", "Reset your password", and "Resend verification email" when `unverified` |
| `emailNotVerified` | Login form | Please verify your email address before logging in. | Button: "Resend verification email" |
| `linkInvalid` | Reset page, verify page | This link has expired or is no longer valid. | Form or link to request a new one |
| `linkExpired` | Verify page | This link has expired. | Resend form |
| `passwordsDoNotMatch` | Confirm field | The passwords do not match. | — |
| `passwordTooShort` / `passwordTooLong` | Password field | Use at least 8 characters. / Use at most 128 characters. | — |
| `emailInvalid` / `emailRequired` | Email field | Enter a valid email address. / Enter your email address. | — |
| `nameRequired` / `nameTooLong` / `passwordRequired` | Field | Enter your name. / Use at most 100 characters. / Enter your password. | — |
| `tooManyAttempts` | Login form | Too many attempts. Try again in {minutes, plural, …}. | Link: "Forgot your password?" |
| `resendTooSoon` | Resend and forgot forms | Please wait {seconds} seconds before requesting another email. | A countdown; the button is re-enabled at 0 |
| `emailSendFailed` | Sign-up, resend, forgot | We couldn't send the email. Please try again. | Retry button |
| `unexpected` | Any form | Something went wrong. Please try again. | Retry |

- Numbers inside messages are formatted by next-intl (ICU `plural`/`number`) in the active locale.

## Header account area (FR-020–FR-022)

The header's login link is replaced by `HeaderAccount`, a Client Component (research R3). It
renders the same slot inline on desktop, at 1024px and wider, and inside the mobile menu panel
below 1024px.

| Session state | Desktop slot | Mobile menu panel |
|---------------|--------------|-------------------|
| Loading | An invisible, `aria-hidden` placeholder the size of the login link; no layout shift | Same |
| Logged out | Login link: user icon + "Log in", `href="/{locale}/login?next=<current path>"` | The same link |
| Logged in | Account menu button (below) | A section with the name and email as text, plus a "Log out" button. It is not a nested menu |

### Account menu (desktop)

- **Button:**
  - It is a `button` with `aria-haspopup="menu"`, `aria-expanded` and `aria-controls`.
  - It shows the user icon and the user's **name**, truncated with `truncate` and a maximum width
    so long names don't break the header (FR-022).
  - Its accessible name is "Account menu for {name}" (`accountMenu.label`).
- **Panel:**
  - It is a `role="menu"` panel anchored to `end-0`, so it mirrors in right-to-left.
  - It contains the full name and the email (`dir="ltr"`) as non-interactive text, then one
    `menuitem` button, "Log out".
- **Keyboard:**
  - Enter, Space or ArrowDown opens the panel and focuses "Log out".
  - Escape closes it and returns focus to the button.
  - Tab out, a click outside, or a route change also closes it (FR-021).
- **Logout:**
  - Clicking "Log out" disables the item and shows "Logging out…".
  - It then calls `authClient.signOut()` and navigates to `/{locale}` with `router.replace`.
    The header then shows the login link (FR-019).
  - If logout fails, the menu shows `unexpected` inline and stays logged in.
- **Back/forward cache:** on `pageshow` with `persisted === true`, the session is refetched.

## Accessibility and RTL checks (added to the e2e suite)

- Every auth page is checked at 320, 768 and 1280px, in both locales, for no horizontal scroll and
  for the correct `dir`.
- Each full flow (sign up, log in, menu, log out) must be completable using only the keyboard.
- No auth page or email shows untranslated text. The existing parity test covers the messages,
  and e2e tests check rendered Arabic pages for leftover English UI words.

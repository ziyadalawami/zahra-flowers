# Contract: Auth Routes, Server Actions & HTTP Surface

**Feature**: [../spec.md](../spec.md) | **Date**: 2026-11-14

This contract extends the routes contract of feature 001
(`specs/001-site-foundation/contracts/routes.md`). Locale handling, redirects for paths without a
prefix, and 404 behaviour stay as they are. `{locale}` is `en` or `ar`.

## Pages

| Path | Page | Rendering | Logged-in visitor | Spec |
|------|------|-----------|-------------------|------|
| `/{locale}/signup` | Sign-up form; after success, the "check your email" panel in place | Per request | Redirect → `/{locale}` | US1, FR-001, FR-018 |
| `/{locale}/login?next=…` | Login form | Per request | Redirect → `/{locale}` | US2, FR-012, FR-018 |
| `/{locale}/forgot-password` | Email form; after submitting, a neutral confirmation in place | Per request | Redirect → `/{locale}` | US4, FR-023, FR-018 |
| `/{locale}/reset-password/{token}` | New-password form, or the invalid-link panel | Per request | Allowed (spec edge case) | US4, FR-024–FR-026 |
| `/{locale}/verify-email/{token}` | Verifies on load and shows one of: verified, already verified, invalid or expired (with a resend form) | Per request | Allowed | US1, US5, FR-008–FR-010 |

The pages above have these properties:

- **Shared shell:** each one uses the shared header and footer, plus `<html lang dir>` from
  feature 001.
- **Metadata:** the title and description come from `buildPageMetadata` (`<title>` is
  `{page} | {store}`). Each page also sets `robots: { index: false }`, because auth pages
  shouldn't appear in search results.
- **Token pages:** pages with a token also set `referrer: "no-referrer"` (research R7).
- **Malformed tokens:** a missing or malformed `{token}` shows the invalid-link panel with status
  200, not a 404, so the user can recover.
- **Navigation:** these pages are not added to `NAV_ITEMS`. Sign-up, login and forgot-password
  link to one another.

### Redirects without a prefix

These follow the rule from feature 001: `R` is the remembered locale, or `en` if there is none.

| Request | Response |
|---------|----------|
| `/login`, `/signup`, `/forgot-password` | 307 → `/{R}/<same path>` |
| `/verify-email/{token}`, `/reset-password/{token}` | 307 → `/{R}/<same path>` (email links always include the locale, so this only matters for hand-typed links) |

### Language switch on auth pages

- The switch keeps the path, so it also keeps the token: `/en/reset-password/abc` ↔
  `/ar/reset-password/abc` (spec edge case).
- It drops the `?next=` query (research R12).

## Server Actions (`src/app/[locale]/(auth)/**/actions.ts`, plus `(auth)/resend-verification-actions.ts`)

All actions follow the same rules:

- **Validation:** inputs come from `FormData` plus a bound `locale`, and each action validates
  them with Zod (constitution II).
- **Return value:** each action returns a serializable `ActionState` for `useActionState`:

  ```ts
  type ActionState =
    | { status: "idle" }
    | { status: "success"; /* action-specific fields below */ }
    | { status: "error"; formError?: AuthErrorKey; fieldErrors?: Partial<Record<Field, AuthErrorKey>>;
        values?: Partial<Record<"name" | "email", string>>; retryAfterSeconds?: number; unverified?: boolean };
  ```

- **Translation keys:** `AuthErrorKey` is a key under `auth.errors`. The client translates it;
  actions never return display text.
- **Kept values:** `values` echoes the non-password entries, so the form keeps them (FR-028).
- **No thrown errors:** each action catches unexpected errors, logs them and returns
  `formError: "unexpected"`. Errors thrown while a page renders are caught by the translated
  `src/app/[locale]/error.tsx` boundary.

### Actions

| Action | Input | Success | Errors (form-level unless noted) |
|--------|-------|---------|----------------------------------|
| `signUpAction` | name, email, password, locale | `{ status: "success", email }` → the page shows the "check your email" panel | Field: `nameRequired`, `nameTooLong`, `emailRequired`, `emailInvalid`, `passwordRequired`, `passwordTooShort`, `passwordTooLong`. Form: `emailTaken` (+ `unverified`), `emailSendFailed` (the account is still created, and the panel offers a resend), `unexpected` |
| `loginAction` | email, password, next, locale | Sets the session cookie; returns `{ status: "success", redirectTo }`. The client refetches the session, then calls `router.replace(redirectTo)` | `invalidCredentials`, `emailNotVerified` (+ the resend option), `tooManyAttempts` (+ `retryAfterSeconds`), field `emailRequired`/`emailInvalid`/`passwordRequired`, `unexpected` |
| `resendVerificationAction` | email, locale | `{ status: "success" }`: a neutral "if this address needs verifying, we've sent a new link" | `resendTooSoon` (+ `retryAfterSeconds`), `emailSendFailed`, field `emailRequired`/`emailInvalid` |
| `requestPasswordResetAction` | email, locale | `{ status: "success" }`: a neutral "if an account exists, we've sent a link" (FR-023) | `resendTooSoon` (+ `retryAfterSeconds`), `emailSendFailed`, field `emailRequired`/`emailInvalid` |
| `resetPasswordAction` | token, password, confirmPassword, locale | `{ status: "success" }`: the page shows "password changed" with a login link | Field: `passwordTooShort`, `passwordTooLong`, `passwordsDoNotMatch`. Form: `linkInvalid` (expired, used, replaced or tampered), `unexpected` |

Rules shared by the actions:

- **Neutral responses (FR-035):**
  - `resendVerificationAction` and `requestPasswordResetAction` always return the same success,
    whether the address has no account, an unverified account, or a verified account.
  - Both check the 60-second limit for **every** address, so `resendTooSoon` reveals nothing.
- **Emails:**
  - `resendVerificationAction` sends only for unverified accounts.
  - `requestPasswordResetAction` sends only for existing accounts.
- **Login failures:** only `invalidCredentials` records a `LOGIN_FAILURE` throttle event. The
  throttle check runs **before** the password check (research R6).
- **Email failures:** `emailSendFailed` is returned when the email transport throws. For sign-up,
  the user row has already been created.
- **Server-side token check:** `resetPasswordAction` checks the token on the server again. A
  rendered form never proves that the token is still valid.

### Verification on page load (`/{locale}/verify-email/{token}`)

The page is a Server Component. It calls `verifyEmailToken(token)` (`src/lib/auth/verify.ts`), which
returns one of four results. The checks run in this order: token format → signature → expiry →
user lookup → already verified → newest link → `auth.api.verifyEmail`. Nothing about the account is
revealed until the signature has been checked (FR-035).

| Result | Condition | Page shows |
|--------|-----------|------------|
| `verified` | The token is valid and newest; the account was unverified | "Your email is verified" + a link to `/{locale}/login` (FR-009) |
| `alreadyVerified` | The token decodes to an account that is already verified | "Already verified" + a login link |
| `expired` | The signature is valid but the token is past 24 h | "Link expired" + a resend form, prefilled with the email from the token |
| `invalid` | Bad or forged signature, garbled token, unknown user, or not the newest link | "Link not valid" + a resend form (empty) |

Verification never creates a session (FR-009).

## HTTP surface: `src/app/api/auth/[...all]/route.ts`

This route is outside the locale proxy; `/api` is excluded by the matcher.

| Method + path | Allowed | Purpose |
|---------------|---------|---------|
| `GET /api/auth/get-session` | ✅ | Header `useSession()` (research R3). Returns `{ user: { id, name, email } , session: { expiresAt } }` or `null` |
| `POST /api/auth/sign-out` | ✅ | Logout from the account menu (FR-019) |
| anything else | ❌ 404 | Sign-up, sign-in, reset and verification are reachable only through the Server Actions (research R2) |

- The route rebuilds the `get-session` body to exactly the shape above. Better Auth's full
  response (session token, IP address, user agent, extra user fields) never reaches the browser.
- Better Auth's own CSRF/origin check applies to `POST /sign-out`.
- `trustedOrigins` is `[BETTER_AUTH_URL]`.

## Cookies

| Cookie | Set by | Attributes | Lifetime |
|--------|--------|------------|----------|
| Better Auth session token (default name, `__Secure-` prefix in production) | `loginAction` (via `nextCookies`) | HttpOnly, Secure (prod), SameSite=Lax, Path=/ | 30 days, never extended (FR-017) |
| `NEXT_LOCALE` | Unchanged from 001 | | |

`src/proxy.ts` must not remove or alter the session cookie. Its `NEXT_LOCALE` filter only drops
cookies by that exact name.

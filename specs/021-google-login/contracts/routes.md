# Contract: Routes and actions

**Feature**: 021-google-login

All new entry points validate input with Zod on the server (constitution II) and are added to the
020 input review (`specs/020-roles-security-hardening/contracts/input-entry-points.md`).

## `googleLoginAction` (Server Action)

File: `src/app/[locale]/(auth)/google-actions.ts`. Used by the Google button on `/login` and
`/signup`. Passed straight to `useActionState`, never `.bind()`.

**Form fields**

| Field | Schema | Notes |
|-------|--------|-------|
| `locale` | `"en" \| "ar"` | hidden |
| `from` | `"login" \| "signup"` | hidden; where errors that are cancellations return |
| `next` | `returnPathSchema(locale)` | hidden; the page to return to, store pages only |
| `wishlist` | `pendingWishlistProductSchema` | hidden; heart pressed before logging in |

**Behaviour**

1. `GOOGLE_LOGIN_ENABLED` false → `{ status: "error", formError: "unexpected" }`.
2. Device limit `GOOGLE_LOGIN_REQUEST` (20 / 15 min) → `{ status: "error", formError:
   "tooManyAttempts", retryAfterSeconds }`. The start is recorded only when allowed.
3. Sets the `google_login` cookie (data-model.md).
4. `auth.api.signInSocial` with `provider: "google"`, `callbackURL` and `errorCallbackURL` both
   `/{locale}/login/google`, `disableRedirect: true`, `additionalData: { locale,
   replacedSessionId? }`, `additionalParams: { hl: locale }`.
5. `redirect(url)` (`next/navigation`, 303 after a form post). Any unexpected error →
   `unexpectedErrorState`.

Works without JavaScript: the form posts, the action redirects.

## `GET /api/auth/callback/google` (Better Auth, newly allowlisted)

File: `src/app/api/auth/[...all]/route.ts`. Added to the GET allowlist **only when**
`GOOGLE_LOGIN_ENABLED`; otherwise 404 as today. `POST` stays closed. Response is Better Auth's: a
redirect to `/{locale}/login/google` (success, with the session cookie set) or
`/{locale}/login/google?error=<code>`.

## `GET /{locale}/login/google` (route handler)

File: `src/app/[locale]/(auth)/login/google/route.ts`. Dynamic, `Cache-Control: no-store`.

| Request | Response |
|---------|----------|
| `?error=<code>` | 303 to `/{locale}/{target}?google=<key>&next=…&wishlist=…` where `key = googleErrorKey(code)` and `target = googleErrorTarget(key, from)` (`from` from the cookie, `login` if none). Deletes the cookie. |
| logged in, cookie present | Merges the guest cart, saves the wishlist heart (best effort, never fails the login), logs `google login success`, deletes the cookie, 303 to `wishlistReturnUrl(next, outcome)`. |
| logged in, no cookie | 303 to `/{locale}` (no other work). |
| logged out, no error | 303 to `/{locale}/login?google=failed`. |

The `error` value is never echoed; only the five keys reach the page.

## `/login` and `/signup` pages (changed)

New optional search parameter `google`, parsed with `z.enum(["cancelled", "emailNotVerified",
"accountMismatch", "failed"]).optional().catch(undefined)`; shown as the form-level alert above the
Google button. Unknown values are ignored. The Google button and divider render only when
`GOOGLE_LOGIN_ENABLED`. The login page still shows them with `reason=adminReauth`.

## `requestPasswordLinkAction` (Server Action, "My account")

File: `src/app/[locale]/account/actions.ts`. Form fields: `locale` only. Requires a session
(otherwise the usual login redirect state). Uses the session's email, never a submitted one.

1. Account has a password → `{ status: "error", formError: "unexpected" }` (the form isn't shown
   then).
2. Device limit `RESET_REQUEST` (5 / 15 min) and the per-email 60-second send limit, as the
   forgot-password action → `tooManyAttempts` with the wait.
3. `auth.api.requestPasswordReset` inside `runWithEmailLocale(locale)`; an email failure →
   `emailSendFailed`.
4. Success → `{ status: "success" }`; the section shows "We sent a link to {email}".

## `changePasswordAction` (existing, guarded)

Refuses accounts without a password with `formError: "unexpected"` before calling Better Auth.

## `GET /test-google/authorize` (test only)

File: `src/app/test-google/authorize/route.ts`. 404 unless `GOOGLE_LOGIN=fake` (which `env.ts`
refuses in production). Query: `redirect_uri`, `state` (and the other OAuth parameters, ignored).
`redirect_uri` must equal `{BETTER_AUTH_URL}/api/auth/callback/google`, else 400. Returns a plain
HTML form (no app layout, not translated, `noindex`) with `sub`, `email`, `name`, `email_verified`
and two buttons:

- **Approve** → 302 to `redirect_uri?code=<base64url(JSON identity)>.<HMAC>&state=<state>`
- **Cancel** → 302 to `redirect_uri?error=access_denied&state=<state>`

The proxy's locale handling must skip `/test-google` (like `/api`, `/media`).

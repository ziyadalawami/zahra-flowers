# Research: Login with Google

**Feature**: 021-google-login | **Date**: 2026-11-26

All findings about Better Auth were read from `node_modules/better-auth@1.7.23` and
`@better-auth/core` (the pinned versions), not from memory. File references are to `dist/`.

## Current state

- `src/lib/auth/auth.ts` configures Better Auth with email and password only. There is no
  `socialProviders`, no `account` block, no `databaseHooks`.
- `src/app/api/auth/[...all]/route.ts` is an allowlist: only `GET /api/auth/get-session` and
  `POST /api/auth/sign-out` reach Better Auth's HTTP handler (002 research R2). Everything else is
  called through `auth.api.*` from Server Actions.
- `accounts` (Prisma `Account`) has no unique constraint on `(providerId, accountId)`. Every user
  today has exactly one `credential` account whose `accountId` is the user id.
- After a password login, `loginAction` merges the guest cart, saves a pending wishlist heart,
  revokes the session it replaced (admin re-login, 008 R2) and redirects to a checked return path.
- Throttle events live in `auth_throttle_events` with a Prisma enum `AuthThrottleKind` and a pure
  sliding-window helper `decideWindowLimit` (020 R3).
- The e2e server runs with fakes for outside services (`EMAIL_TRANSPORT=file`,
  `PAYMENT_PROVIDER=fake`).

## R1. Use Better Auth's built-in Google provider

**Decision**: Add `socialProviders.google` to the existing Better Auth instance, with `prompt:
"select_account"`, the default scopes (`openid email profile`), and `mapProfileToUser` (R5). No new
dependency.

**Rationale**: The constitution (VI) requires an established auth library; Better Auth already owns
our sessions, so a Google login produces exactly the same session as a password login (30 days, no
refresh, same cookie, FR-016). The provider uses PKCE and checks the ID token's issuer and audience
(`social-providers/google.mjs`).

**Alternatives considered**: Google Identity Services / One Tap (needs JavaScript, breaks FR-005,
and One Tap is out of scope); a hand-written OAuth flow (prohibited by VI); Auth.js alongside Better
Auth (two session systems).

## R2. Starting the login: a Server Action, then a redirect

**Decision**: The Google button is a `<form>` that posts to `googleLoginAction` (in
`src/app/[locale]/(auth)/google-actions.ts`, shared by login and sign-up). The action:

1. validates `locale`, `from` (`login` | `signup`), `next` and `wishlist` with Zod (hidden fields,
   no `.bind()`);
2. checks the device limit (R9) and records the start;
3. stores the post-login data in a short-lived cookie (R4);
4. calls `auth.api.signInSocial({ body: { provider: "google", callbackURL, errorCallbackURL,
   disableRedirect: true, additionalData, additionalParams: { hl: locale } }, headers })`;
5. calls `redirect(url)` from `next/navigation` (an outside URL, like the payment provider
   redirect, which CLAUDE.md already allows).

`signInSocial` writes the state cookie through the `nextCookies()` plugin, which works in Server
Actions. A plain form post followed by a 303 redirect works with JavaScript off (FR-005), and
`useActionState` gives the pending state and the "too many attempts" message (FR-004, FR-018).

**Rationale**: Keeps the "Server Actions only" pattern and the HTTP allowlist: `POST
/api/auth/sign-in/social` stays closed, so `additionalData` can only come from our action.

**Alternatives considered**: Opening `/api/auth/sign-in/social` to the browser (bypasses our
throttle and validation); a client-side `authClient.signIn.social` call (needs JavaScript).

`hl` asks Google's screens to use the store's language (FR-021, SHOULD). If Better Auth's
`additionalAuthorizationParamsSchema` rejects it at implementation time, drop it: it is not
required.

## R3. The callback: open exactly one more path

**Decision**: Add `GET /api/auth/callback/google` to the route allowlist. Nothing else.

Better Auth's callback (`api/routes/callback.mjs`):
- reads the state from the `verifications` table and **deletes it** (single use), checks that the
  signed `state` cookie from the starting browser matches, and that the state is less than 10
  minutes old (`state.mjs`; the cookie itself lasts 5 minutes). This satisfies FR-019 as shipped.
- exchanges the code with PKCE, reads the user from the ID token, then calls `handleOAuthUserInfo`
  (`oauth2/link-account.mjs`, R6).
- on success sets the session cookie and redirects to `callbackURL`; on failure redirects to
  `errorCallbackURL?error=<code>`. Errors thrown by our hooks as `APIError` with `body.code` become
  that `error` code.

The `POST` variant of the callback only re-redirects to `GET` (used by `form_post` providers, not
Google), so it stays closed.

## R4. Finishing the login: one route handler and a pending cookie

**Decision**: `callbackURL` and `errorCallbackURL` both point to a route handler,
`src/app/[locale]/(auth)/login/google/route.ts` (`GET /{locale}/login/google`). The start action
sets an HttpOnly cookie `google_login` (10 minutes, `SameSite=Lax`, `Secure` per `SECURE_COOKIES`,
path `/`) holding `{ from, next, wishlist }`. The handler:

- **with `?error=`**: maps the code to a message key (R8) and redirects with `?google=<key>` plus
  the original `next`/`wishlist`, so the visitor can try again: a cancellation goes back to the page
  the visitor started from (`/login` or `/signup`, US1-4), every other failure to `/login` (spec
  edge case "Something fails"). The choice is the pure `googleErrorTarget(key, from)`.
- **with a session and the cookie**: merges the guest cart, saves the pending wishlist heart (the
  existing `mergeGuestCartIntoAccount` and `saveAfterLogin`), deletes the cookie, logs the login
  and redirects to `wishlistReturnUrl(next, outcome)` (FR-016).
- **without the cookie** (a link opened by someone else, or a repeat): does no work and redirects
  to the Home page (or the login page when logged out).

The post-login work therefore runs only in the browser that started a Google login in the last
10 minutes, so a crafted link can't save a heart or merge a cart in someone else's browser. All
values in the cookie are validated again with the same schemas as the login action
(`returnPathSchema`, `pendingWishlistProductSchema`).

**Alternatives considered**: Putting `next`/`wishlist` in the `callbackURL` query (a GET that
changes state, open to crafted links); doing the work inside Better Auth hooks (the cart cookie
and wishlist live outside Better Auth, and hooks also run for password logins); a page with a
form that auto-submits (needs JavaScript).

The handler is a route, not a page, so it needs no `loading.tsx` and renders nothing.

## R5. Name, picture and language of a new account

**Decision**:
- `mapProfileToUser(profile)` returns `{ name: googleAccountName(profile.name, profile.email),
  image: undefined }`. `googleAccountName` (pure, in `src/lib/auth/google-rules.ts`) trims, falls
  back to the email's local part, and shortens to 100 characters by code point, never splitting a
  surrogate pair (FR-008). `image: undefined` overrides `picture`, so the photo is never stored
  (FR-015).
- `overrideUserInfoOnSignIn` stays off and `accountLinking.updateUserInfoOnLink` stays off, so a
  later login or a link never changes the name (FR-010).
- The account language comes from the start action's `additionalData.locale`. It is read in
  `databaseHooks.user.create.before` with `getOAuthState()` (exported by `better-auth/api`, holds
  the parsed state during the callback), validated as `en | ar`, and written to `locale`. The
  `/sign-in/social` endpoint is not reachable over HTTP (R3), so `additionalData` can only come
  from our action. *Implementation check*: if Better Auth validates the required `locale`
  additional field before the hook runs, set it in `mapProfileToUser` instead (it runs inside the
  same request, so `getOAuthState()` works there too) and keep the hook as the check.

## R6. Linking to an existing account

Better Auth's `handleOAuthUserInfo`, in order:
1. finds the owner of `(providerId: "google", accountId: <Google sub>)`. If found, logs that user
   in, whatever the current Google email is (FR-012).
2. otherwise finds the user by the lowercased Google email (our emails are stored lowercased, 002
   FR-003) and, if found, links a new `google` account to it when the provider is trusted **or**
   Google says the email is verified, and (by default) the local user is verified. Then it sets
   `emailVerified = true` if Google's email is verified and equals the local one.
3. otherwise creates the user and the account in one transaction.

**Decision**: `account.accountLinking = { enabled: true, requireLocalEmailVerified: false,
allowDifferentEmails: false, updateUserInfoOnLink: false }`, with **no** `trustedProviders`, plus
three hooks (R7):

- **Google email not verified** (FR-014): for an existing user, Better Auth itself refuses to link
  (`account_not_linked`). For a new user, `user.create.before` throws
  `APIError("FORBIDDEN", { code: "google_email_not_verified" })` when the OAuth `emailVerified` is
  false.
- **Unverified local account** (FR-011, clarification 2): `requireLocalEmailVerified: false` lets
  the link happen; Better Auth then marks the account verified; our `account.create.after` hook
  deletes the user's `credential` account row when the user was not yet verified, so the typed
  password stops working. Better Auth's reset (`utils/password.mjs` `resetCredentialPassword`)
  **creates** a credential account when none exists, so "Forgot your password?" adds a password
  later (FR-023).
- **A second, different Google account** (FR-013): `account.create.before` throws
  `APIError("CONFLICT", { code: "google_account_mismatch" })` when the user already has a `google`
  account. A database partial unique index enforces the same rule under races (data-model.md).

**Alternatives considered**: Keep `requireLocalEmailVerified: true` and refuse Google for
unverified accounts (rejected in clarification 2); delete the unverified user and create a new one
(loses the id; rejected in clarification 2); `trustedProviders: ["google"]` (would link even when
Google says the email is not verified).

## R7. Hooks, and what they may touch

All in `src/lib/auth/google-hooks.ts`, wired into `databaseHooks` in `auth.ts`. Each acts only when
the row is a Google one (`account.providerId === "google"`) or when `getOAuthState()` is set (user
creation from the callback), so password sign-ups and resets are untouched.

| Hook | Does |
|------|------|
| `user.create.before` | Refuses unverified Google emails; sets `locale` (R5). |
| `account.create.before` | Refuses a second Google account (R6); drops `accessToken`, `refreshToken` and `idToken` from the row (R10). |
| `account.create.after` | If the user has other accounts (so existed before): deletes the `credential` row when the user is unverified (R6), and queues the "Google login was added" email with `after()` (R11). New users have no other committed rows, so they get neither. |
| `session.create.after` | When `additionalData.replacedSessionId` is set and belongs to the same user, deletes that session (admin re-login, same as `revokeReplacedSession`, 008 R2). |

The hooks run inside Better Auth's callback request (a Next route handler), so `after()` from
`next/server` is available. The "other accounts" check uses `prisma` directly, outside Better
Auth's transaction: for a new user the uncommitted user has no visible accounts, which is the
desired answer.

`replacedSessionId` is the id (not the token) of the session the start action saw, and is used only
when its user matches the new session's user.

## R8. Error codes and messages

**Decision**: A pure `googleErrorKey(code)` in `google-rules.ts` maps the callback's `error` to one
of five message keys (FR-020), and the login and sign-up pages read `?google=` through a Zod enum:

| `error` from Google or Better Auth | Key |
|-----|-----|
| `access_denied` | `cancelled` |
| `google_email_not_verified`, `account_not_linked` | `emailNotVerified` |
| `google_account_mismatch`, `account_already_linked_to_different_user` | `accountMismatch` |
| anything else (`state_mismatch`, `invalid_code`, `please_restart_the_process`, …) | `failed` |

`tooManyAttempts` is returned by the start action itself, with the wait in minutes. Messages never
say whether an email has an account (FR-024): `accountMismatch` only appears after Google has
proved the visitor owns that email.

## R9. Device limit on Google login starts

**Decision**: A new `AuthThrottleKind.GOOGLE_LOGIN_REQUEST` and a `DEVICE_REQUEST_RULES` entry
(20 per 15 minutes, constants in `throttle.ts`), checked and recorded by the start action with the
existing `checkDeviceRequests`/`recordDeviceRequest`. `recordDeviceRequest(kind, email, ip)` takes
an email today; it becomes optional (`email?: string`), since a Google start has none. The failed-password limits are not consulted
(FR-018).

## R10. Keep nothing from Google but the identity

**Decision**: `account.updateAccountOnSignIn: false`, and `account.create.before` removes tokens, so
the `accounts` row keeps only `providerId`, `accountId` (Google's `sub`) and timestamps. The store
never calls Google APIs, so it needs no tokens; the ID token holds the name and photo URL (FR-015).

## R11. The "Google login was added" email

**Decision**: A new template `src/lib/email/templates/google-linked.ts` in the shared branded
layout (`render.ts`), in the account's `locale` (clarification 3), with the time in
`STORE_TIME_ZONE` via `formatDateTime` (`locale-format.ts`), a link to `/{locale}/forgot-password` and the
store contact, and no login link (FR-025). Sent with `after()` from the hook, never awaited by the
login, failure only logged (FR-026). Outbox `meta.type = "googleLinked"` for e2e.

## R12. Showing or hiding the button

**Decision**: New env `GOOGLE_LOGIN` = `google` | `fake` | unset (off). `google` requires
`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`; `fake` is refused when `VERCEL_ENV` is
`production`. Rules live in a pure `src/lib/auth/google-env.ts` shared by `env.ts` and its unit
test, like `payment-env.ts`. `GOOGLE_LOGIN_ENABLED` is exported from `env.ts`; when false,
`auth.ts` registers no provider, the pages render no button or divider, the start action refuses,
and the callback path is not allowlisted (FR-006). `.env.example` documents the three variables.

## R13. Testing without the real Google

Google's endpoints are fixed in the built-in provider, and the token exchange happens on the
server, so Playwright cannot intercept it.

**Decision**: With `GOOGLE_LOGIN=fake`, `auth.ts` registers Better Auth's `genericOAuth` plugin with
`providerId: "google"` instead of the built-in provider. Better Auth puts generic providers **in
front of** `socialProviders` (`plugins/generic-oauth/index.mjs` `init`), and with no
`callbackPath` they use the same `/callback/google` route, so `signInSocial`, the state checks,
`handleOAuthUserInfo`, all our hooks, the start action and the finish route run exactly as in
production. Only the authorization page and the code exchange differ:

- `authorizationUrl`: `{BETTER_AUTH_URL}/test-google/authorize`, an in-app route handler
  (`src/app/test-google/authorize/route.ts`) that returns 404 unless `GOOGLE_LOGIN=fake`. It shows a
  plain form (sub, email, name, "email verified", Approve, Cancel). Approve redirects to
  `redirect_uri?code=<signed identity>&state=…`; Cancel to `redirect_uri?error=access_denied&state=…`.
- `getToken(code)`: checks the HMAC signature (`fake-google.ts`, keyed from `BETTER_AUTH_SECRET`)
  and returns the identity as the access token; `getUserInfo` decodes it. A forged or reused code
  fails like an invalid Google code.

The real provider is covered by `quickstart.md` step 6 with a Google test client.

**Alternatives considered**: Patching `fetch` on the server in test mode (fragile, global); skipping
e2e (the linking rules are the riskiest part of the feature).

## R14. "My account" for accounts without a password

**Decision**: The account page loads `hasPassword` (a `credential` account with a non-null
password). Without one, the password section shows a note and a "Set a password" form posting to
`requestPasswordLinkAction` (in `src/app/[locale]/account/actions.ts`), which runs the same steps as
the forgot-password action for the session's own email: device and per-email limits, then
`auth.api.requestPasswordReset` inside `runWithEmailLocale`. The confirmation names the address
(the customer is logged in, so this reveals nothing). The change-password action refuses accounts
without a password with the "not available" state as a server-side guard (FR-022).

## R15. Button design

**Decision**: `GoogleLoginButton` (`src/components/auth/google-login-button.tsx`) uses the shadcn
`Button` with the store's outline style, full width, the same height as the form's submit button,
`label-caps` text, a pending spinner (the existing `Spinner`) and the Google "G" mark at the start.
The mark is the official SVG file served from `public/images/brand/google-g.svg` and shown with
`<img alt="">` (the label already names Google), so no hex colors appear in components. The label
is per page (`auth.google.login` "Log in with Google", `auth.google.signup` "Sign up with Google"),
which Google's branding rules allow (FR-002). `AuthDivider` (`src/components/auth/auth-divider.tsx`)
draws two `bg-border` lines around a translated "or" in `label-caps` (Arabic has no letter-spacing,
per the design system). Both are added to `/style-guide`. Everything uses logical utilities, so
the mark sits at the start in both directions (US3-2).

The Google mark is not a Lucide icon; it is a required brand mark, so it is recorded as an
exception in the Constitution Check and listed in `src/assets/images/CREDITS.md`.

## R16. Other code that assumes a password

Searched `src/` for `credential` and password reads: only Better Auth's own `signInEmail`,
`changePassword` and reset touch the credential account. `signInEmail` already returns
`INVALID_EMAIL_OR_PASSWORD` when there is no credential account (`api/routes/sign-in.mjs`), so
FR-023's login message needs no change. The sign-up "email already used" check looks up users, not
accounts, so it covers Google-created accounts as is.

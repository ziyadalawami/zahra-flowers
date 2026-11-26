---

description: "Task list for 021-google-login"
---

# Tasks: Login with Google

**Input**: Design documents from `specs/021-google-login/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included. The constitution (IV) and CLAUDE.md require unit and e2e tests to pass before
merging, and plan.md lists the test files. Pure rules get Vitest tests; flows get Playwright tests
against `GOOGLE_LOGIN=fake` (research R13).

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on unfinished tasks)
- **[Story]**: US1–US4 from spec.md
- Paths are from the repository root (single Next.js project)

Before writing code, read the matching guide in `node_modules/next/dist/docs/` (AGENTS.md) for
route handlers, Server Actions, `redirect` and `after()`. Better Auth behaviour cited below was
read from `node_modules/better-auth@1.7.23` (research.md); re-check it there, not from memory.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Settings, the brand mark, and the test environment.

- [ ] T001 [P] Create the pure env rules in `src/lib/auth/google-env.ts`: export `GOOGLE_LOGIN_MODES = ["google", "fake"] as const` and `googleEnvIssues(values: { GOOGLE_LOGIN?, GOOGLE_CLIENT_ID?, GOOGLE_CLIENT_SECRET?, VERCEL_ENV? })` returning `{ path, message }[]`: unset or empty `GOOGLE_LOGIN` = off and valid; any other value than `google`/`fake` is an issue; `google` requires non-empty `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`; `fake` is an issue when `VERCEL_ENV === "production"` (contracts/environment.md). Model it on `src/lib/payments/payment-env.ts`.
- [ ] T002 [P] Write `tests/unit/google-env.test.ts` covering every rule in T001 (off, google with/without each secret, fake locally, fake in production, unknown value).
- [ ] T003 Wire the rules into `src/lib/env.ts`: add optional `GOOGLE_LOGIN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` to the schema, report `googleEnvIssues` in the existing `superRefine`, and export `GOOGLE_LOGIN_MODE: "google" | "fake" | null` and `GOOGLE_LOGIN_ENABLED: boolean` (depends on T001).
- [ ] T004 [P] Document the three variables with placeholders and comments in `.env.example` (unset = button hidden; `fake` = local test page; redirect URI `{BETTER_AUTH_URL}/api/auth/callback/google`).
- [ ] T005 [P] Add the official Google "G" mark as `public/images/brand/google-g.svg` (unaltered, from Google's sign-in branding guidelines) and list it with its source and terms in `src/assets/images/CREDITS.md`.
- [ ] T006 [P] Set `GOOGLE_LOGIN: "fake"` in the e2e `webServer.env` in `playwright.config.ts`.
- [ ] T007 [P] Exclude `/test-google` from the locale proxy: add `test-google` to the negative lookahead of `config.matcher` in `src/proxy.ts` (`"/((?!api|trpc|_next|_vercel|test-google|.*\\..*).*)"`), and keep the comment above it accurate.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database constraints, limits, pure rules, the fake Google, the Better Auth provider and
the allowlisted callback. Every story depends on these.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T008 Update `prisma/schema.prisma`: add `@@unique([providerId, accountId])` to `Account` and the enum value `GOOGLE_LOGIN_REQUEST` to `AuthThrottleKind`. Create the migration with `npx prisma migrate dev --create-only --name google_login`, then append by hand to its `migration.sql`: `CREATE UNIQUE INDEX "accounts_one_google_per_user" ON "accounts" ("user_id") WHERE "provider_id" = 'google';` with a comment citing FR-013 and data-model.md. Run `npm run db:migrate`.
- [ ] T009 [P] Add the Google start limit to `src/lib/auth/throttle.ts` (`GOOGLE_LOGIN_DEVICE_LIMIT = 20`, `GOOGLE_LOGIN_WINDOW_MS = 15 * 60 * 1000`) and to `src/lib/auth/throttle-store.ts`: `DeviceRequestKind` gains `"GOOGLE_LOGIN_REQUEST"` with its `DEVICE_REQUEST_RULES` entry, and `recordDeviceRequest(kind, email, ip)` makes `email` optional (no `emailKey` stored when absent). Update callers' types only if needed (depends on T008).
- [ ] T010 [P] Extend `tests/unit/throttle.test.ts` (or the file that covers `DEVICE_REQUEST_RULES`) to pin the Google rule at 20 per 15 minutes.
- [ ] T011 [P] Create the pure rules in `src/lib/auth/google-rules.ts`:
  - `googleAccountName(name: string | undefined, email: string): string`: trim; if empty use the part of the email before "@"; shorten to at most 100 **code points** without splitting a surrogate pair, then trim again (FR-008: "trimmed and shortened to at most 100 characters, or the part of the email address before the "@" when Google provides no name").
  - `GOOGLE_ERROR_KEYS = ["cancelled", "emailNotVerified", "accountMismatch", "failed"] as const` and `googleErrorKey(code: string | null)`: `access_denied` → `cancelled`; `google_email_not_verified`, `account_not_linked` → `emailNotVerified`; `google_account_mismatch`, `account_already_linked_to_different_user` → `accountMismatch`; anything else → `failed` (research R8).
  - `googleErrorTarget(key, from: "login" | "signup")`: `cancelled` → `from`, otherwise `"login"` (research R4).
  - `googleErrorParamSchema = z.enum(GOOGLE_ERROR_KEYS).optional().catch(undefined)` and `googleLoginCookieSchema` for `{ from: "login" | "signup", next: string, wishlist: string | null }` (data-model.md "Pending Google login cookie").
  - `GOOGLE_LOGIN_COOKIE = "google_login"` and `GOOGLE_LOGIN_COOKIE_MAX_AGE = 600`.
- [ ] T012 [P] Write `tests/unit/google-rules.test.ts`: names (trimmed, empty → local part, Arabic and mixed script kept, 100-code-point cut with emoji at the boundary, 101 → 100), every error code mapping including unknown and null, error targets, cookie schema rejects bad shapes.
- [ ] T013 [P] Create `src/lib/auth/fake-google.ts` (server-only): `signFakeGoogleCode(identity)` and `readFakeGoogleCode(code)` where `identity = { sub, email, name, emailVerified }`, the code is `base64url(JSON).base64url(HMAC-SHA256)` keyed with a purpose-derived key from `BETTER_AUTH_SECRET` (e.g. HMAC of `"fake-google"`), compared in constant time, returning `null` for anything forged or malformed; and `fakeGoogleOAuthConfig(baseUrl)` returning the `genericOAuth` config: `providerId: "google"`, `clientId: "fake"`, `clientSecret: "fake"`, `authorizationUrl: `${baseUrl}/test-google/authorize``, `scopes: ["openid", "email", "profile"]`, `pkce: true`, `getToken` (reads the code, returns `{ accessToken: code, tokenType: "Bearer" }` or throws), `getUserInfo` (decodes the identity into `{ id: sub, email, name, emailVerified, image: undefined }`), and `mapProfileToUser` matching the real provider (T015). Check option names against `node_modules/better-auth/dist/plugins/generic-oauth/index.d.mts`.
- [ ] T014 [P] Write `tests/unit/fake-google.test.ts`: round trip, tampered payload, tampered signature, wrong secret, malformed input all return `null`.
- [ ] T015 Configure Google in `src/lib/auth/auth.ts` (depends on T003, T011, T013):
  - when `GOOGLE_LOGIN_MODE === "google"`: `socialProviders.google = { clientId, clientSecret, prompt: "select_account", mapProfileToUser: (p) => ({ name: googleAccountName(p.name, p.email), image: undefined }) }`;
  - when `"fake"`: add `genericOAuth({ config: [fakeGoogleOAuthConfig(env.BETTER_AUTH_URL)] })` to `plugins` (keep `nextCookies()` last);
  - always: `account: { updateAccountOnSignIn: false, accountLinking: { enabled: true, requireLocalEmailVerified: false, allowDifferentEmails: false, updateUserInfoOnLink: false } }`, no `trustedProviders` entry for Google (research R6, R10);
  - add an empty `databaseHooks` object that the story tasks fill from `src/lib/auth/google-hooks.ts`;
  - extend the comment block at the top with the verified Better Auth facts from research R3 and R6.
- [ ] T016 Allowlist the callback in `src/app/api/auth/[...all]/route.ts`: when `GOOGLE_LOGIN_ENABLED`, `GET /api/auth/callback/google` goes to `handler.GET` and is returned as is (a redirect); everything else unchanged; `POST` stays sign-out only. Update the comment (contracts/routes.md).
- [ ] T017 Create the fake Google page `src/app/test-google/authorize/route.ts` (depends on T013): `GET` returns 404 unless `GOOGLE_LOGIN_MODE === "fake"`; 400 unless `redirect_uri === `${BETTER_AUTH_URL}/api/auth/callback/google``; otherwise a plain HTML page (`noindex`, no app layout) with a GET form back to the same route carrying `redirect_uri` and `state`, inputs `sub`, `email`, `name`, checkbox `email_verified` (checked by default), and buttons `decision=approve` / `decision=cancel`. With `decision=approve` → 302 to `redirect_uri?code=<signFakeGoogleCode(...)>&state=…`; `decision=cancel` → 302 to `redirect_uri?error=access_denied&state=…`. Escape every echoed value. Validate the query with Zod.
- [ ] T018 [P] Add an e2e helper `tests/e2e/helpers/google.ts`: `loginWithFakeGoogle(page, { from: "login" | "signup", locale, sub, email, name, emailVerified = true, decision = "approve" })` that clicks the Google button, fills the fake page and submits; `uniqueGoogleSub()`; and `expectLoggedInAs(page, name)` (reuse existing header helpers if present). Add `"googleLinked"` to `OutboxEmail["type"]` in `tests/e2e/helpers/outbox.ts`.
- [ ] T019 Add the shared message keys to both `messages/en.json` and `messages/ar.json` (contracts/ui.md): `auth.google.login`, `auth.google.signup`, `auth.google.or`, and `auth.google.errors.{cancelled,emailNotVerified,accountMismatch,failed}`. Arabic written properly, "Google" in Latin letters. `npx vitest run tests/unit/messages-parity.test.ts` must pass.

**Checkpoint**: Migration applied, `npm run typecheck` and `npm run test` pass, `/test-google/authorize` answers only in fake mode, and the callback path is reachable only when enabled.

---

## Phase 3: User Story 1 - Create an account with Google (Priority: P1) 🎯 MVP

**Goal**: A new visitor selects the Google button on login or sign-up, approves, and comes back
logged in to a new verified account in the page's language, with no verification email.

**Independent Test**: With a new email, use the Google button on `/en/signup`; you return logged in,
the header shows the name, no verification email is in the outbox. Repeat on `/ar/signup`; the new
account's `locale` is `ar`.

### Tests for User Story 1

- [ ] T020 [P] [US1] Write `tests/e2e/google-login.spec.ts` "new account" tests (fake Google, fresh email and `X-Forwarded-For` per test): sign-up from `/en/signup` and from `/en/login` → logged in, returned to the `next` page (or Home), name in the header, `expectNoEmail(email, "verification")`; from `/ar/signup` → Arabic pages, and the user's `locale` is `ar` (read with the e2e database helper); no name from Google → the email's local part; cancel → back on the starting page with `auth.google.errors.cancelled`; `emailVerified` unchecked → `/en/login` with `emailNotVerified` and no user created; a guest cart and a pending heart are kept after a Google sign-up (US2-5 applies to new accounts too, FR-016); opening `/en/login/google` in a fresh context does nothing and redirects; replaying the already used `/api/auth/callback/google?code=…&state=…` URL after a login (in a logged-out context) does not log anyone in and ends on `/en/login?google=failed`; completing the fake Google page in a second browser context with a state started in the first does not log either context in (FR-019).
- [ ] T021 [P] [US1] Add a "device limit" test in the same file: 20 starts from one IP succeed in reaching the fake page, the 21st shows the throttle message with minutes (FR-018); a password-login block on the same IP does not stop a Google login.

### Implementation for User Story 1

- [ ] T022 [P] [US1] Create `src/lib/auth/google-hooks.ts` (server-only) with `googleUserCreateBefore(user, ctx)`: act only when `getOAuthState()` (from `better-auth/api`) is non-null; if `user.emailVerified` is not true throw `new APIError("FORBIDDEN", { code: "google_email_not_verified" })` (FR-014); read `additionalData.locale` with `z.enum(["en", "ar"])` (default `"en"`) and return `{ data: { ...user, locale, image: null } }` (FR-007, FR-015). Wire it as `databaseHooks.user.create.before` in `src/lib/auth/auth.ts`. **Verify** in the e2e run that the required `locale` field reaches the database; if Better Auth rejects the user before the hook, also set `locale` in `mapProfileToUser` via `getOAuthState()` (research R5).
- [ ] T023 [P] [US1] Create the start action `src/app/[locale]/(auth)/google-actions.ts` (`"use server"`, contracts/routes.md): `googleLoginAction(previous, formData)` parses `locale`, `from`, `next` (`returnPathSchema(locale)`), `wishlist` (`pendingWishlistProductSchema`); refuses when `!GOOGLE_LOGIN_ENABLED`; checks `checkDeviceRequests("GOOGLE_LOGIN_REQUEST", ip)` and returns `tooManyAttempts` with `retryAfterSeconds`, else `recordDeviceRequest("GOOGLE_LOGIN_REQUEST", undefined, ip)`; sets the `GOOGLE_LOGIN_COOKIE` (HttpOnly, `SameSite=Lax`, `secure: SECURE_COOKIES`, path `/`, `maxAge: 600`) with `{ from, next, wishlist }`; reads the current session id (`auth.api.getSession`) as `replacedSessionId`; calls `auth.api.signInSocial({ body: { provider: "google", callbackURL: `/${locale}/login/google`, errorCallbackURL: `/${locale}/login/google`, disableRedirect: true, additionalData: { locale, replacedSessionId }, additionalParams: { hl: locale } }, headers })` and then `redirect(url)` from `next/navigation` (drop `additionalParams` if Better Auth rejects `hl`, research R2). Log start with no email. Wrap with `withNonce` and `unexpectedErrorState` like `login/actions.ts`; never `.bind()`.
- [ ] T024 [US1] Extract the post-login steps from `src/app/[locale]/(auth)/login/actions.ts` (`keepGuestCart`, `keepWishlistChoice`) into `src/lib/auth/after-login.ts` (server-only) and use them from the login action unchanged in behaviour (depends on nothing else in this phase).
- [ ] T025 [US1] Create the finish route `src/app/[locale]/(auth)/login/google/route.ts` (contracts/routes.md table; depends on T011, T024): `GET`, dynamic, `Cache-Control: no-store`; validate the locale; read and delete the `GOOGLE_LOGIN_COOKIE` (parse with `googleLoginCookieSchema`, re-check `next` with `returnPathSchema(locale)` and `wishlist` with `pendingWishlistProductSchema`); `?error=` → 303 to `/{locale}/{googleErrorTarget(key, from)}?google=<key>` with the original `next`/`wishlist`; session + cookie → `keepGuestCart`, `keepWishlistChoice`, log `google login success` (userId only), 303 to `wishlistReturnUrl(next, outcome)`; session without cookie → 303 to `/{locale}`; no session → 303 to `/{locale}/login?google=failed`. Never echo the raw `error`.
- [ ] T026 [P] [US1] Create `src/components/auth/auth-divider.tsx` (server component, contracts/ui.md): two `aria-hidden` `h-px flex-1 bg-border` lines around `t("auth.google.or")` in `label-caps text-muted-foreground`, logical spacing only.
- [ ] T027 [P] [US1] Create `src/components/auth/google-login-button.tsx` (`"use client"`, contracts/ui.md): props `from`, `next`, `wishlistProduct`; `useActionState(googleLoginAction, …)`; hidden `locale`, `from`, `next`, `wishlist`; a full-width shadcn `Button` (outline) with `<img src="/images/brand/google-g.svg" alt="" width={18} height={18}>` before `t(from === "login" ? "auth.google.login" : "auth.google.signup")`; a pending child using `useFormStatus` that swaps the mark for `Spinner`, sets `disabled` and `aria-busy`; its own `FormAlert` for `tooManyAttempts` (minutes) and `unexpected` using the existing `auth.errors.*` keys.
- [ ] T028 [US1] Show the button and divider at the top of the auth card, above the email form (clarification 1), only when `GOOGLE_LOGIN_ENABLED`: pass a `googleEnabled` flag and the `google` error from `src/app/[locale]/(auth)/login/page.tsx` and `src/app/[locale]/(auth)/signup/page.tsx` (parse `?google=` with `googleErrorParamSchema`) into `src/components/auth/login-form.tsx` and `src/components/auth/sign-up-form.tsx`; render the error with the existing `FormAlert` (`role="alert"`) above the button. Keep it on the login page with `reason=adminReauth`. The sign-up page must also accept `next`/`wishlist` for the button if it does not already (pass `/` and `null` otherwise).

- [ ] T029 [US1] Adjust the existing auth e2e specs to the new button and form on the login and sign-up pages: review selectors in `tests/e2e/login.spec.ts`, `tests/e2e/auth-i18n.spec.ts`, `tests/e2e/auth-no-js.spec.ts`, the sign-up specs, and the axe/layout specs that open `/login` or `/signup`; scope generic `getByRole("button")`/`form` locators to the email form so they don't match the Google button. Run them with `GOOGLE_LOGIN=fake`.

**Checkpoint**: A brand-new customer can sign up and log in with fake Google in both languages; T020–T021 and the adjusted auth specs (T029) pass.

---

## Phase 4: User Story 2 - Log in with Google to an account that already exists (Priority: P1)

**Goal**: A Google login with an existing account's email links to that account (never a duplicate),
handles unverified accounts and mismatched Google accounts safely, and emails the owner once.

**Independent Test**: Sign up with a password, verify, place an order, log out; use the Google button
with the same email in capitals; you see the same account and its order, one `googleLinked` email
arrives, and the password still works.

### Tests for User Story 2

- [ ] T030 [P] [US2] Add "existing account" tests to `tests/e2e/google-login.spec.ts`: verified password account + Google with the email in capitals → same user id, still one user for that email, one `googleLinked` email in the account's language (`waitForEmail(email, "googleLinked")`), password login still works; second Google login with the same `sub` → no new email (`countEmails` stays 1); same `sub` with a changed Google email → same account (FR-012); unverified password account + Google → logged in, account verified, the old password is refused (`invalidCredentials` message), one `googleLinked` email; a different `sub` for an already linked email → `/en/login?google=accountMismatch`; Google email unverified for an existing account → `emailNotVerified`; an admin with `reason=adminReauth` logs in with Google → admin pages open and the previous session row is gone; a verified password account at a `@send-fail.test` address links with Google → logged in, the `google` account row exists, no error is shown (FR-026).
- [ ] T031 [P] [US2] Add a "no data leaks" check in the same file: the `accounts` row for `google` has null `access_token`, `refresh_token`, `id_token`, and the user's `image` is null (FR-015, research R10).

### Implementation for User Story 2

- [ ] T032 [US2] Add `googleAccountCreateBefore(account)` to `src/lib/auth/google-hooks.ts`: for `providerId === "google"` only, if the user already has a `google` account throw `new APIError("CONFLICT", { code: "google_account_mismatch" })` (FR-013); return `{ data: { ...account, accessToken: null, refreshToken: null, idToken: null, accessTokenExpiresAt: null, refreshTokenExpiresAt: null, scope: null } }` (FR-015). Wire as `databaseHooks.account.create.before` in `src/lib/auth/auth.ts`.
- [ ] T033 [P] [US2] Create the email template `src/lib/email/templates/google-linked.ts` and add `"googleLinked"` to the email type union used by `sendEmail` (contracts/emails.md): branded layout from `render.ts`, subject/greeting/body/"if it wasn't you" from new `emails.googleLinked.*` keys in both `messages/en.json` and `messages/ar.json`, linked time via `formatDateTime` in `STORE_TIME_ZONE`, links only to `/{locale}/forgot-password` and `/{locale}/contact` built with `buildEmailLink`; no token, Google id, IP or device. Model it on `password-changed.ts`.
- [ ] T034 [US2] Add `googleAccountCreateAfter(account)` to `src/lib/auth/google-hooks.ts` (depends on T033): for `providerId === "google"` only, count the user's other `accounts` rows with `prisma` (outside Better Auth's transaction, research R7); if none, return (new user). Otherwise load the user; if `!emailVerified`, delete the user's `credential` account row (FR-011) and log `google link removed unverified password` (userId). This relies on Better Auth creating the account row **before** it marks the user verified (`oauth2/link-account.mjs` `handleOAuthUserInfo`); the unverified-account test in T030 protects that order; then `after(() => send googleLinked email)` in the user's `locale`, catching and logging failures without rethrowing (FR-025, FR-026); log `google linked` (userId). Wire as `databaseHooks.account.create.after` in `src/lib/auth/auth.ts`.
- [ ] T035 [US2] Add `googleSessionCreateAfter(session)` to `src/lib/auth/google-hooks.ts`: when `getOAuthState()` is non-null and `additionalData.replacedSessionId` (Zod string) names a different session of the **same** user, delete it through `(await auth.$context).internalAdapter` or `prisma.session.delete` (ignore not-found), mirroring `revokeReplacedSession` in `login/actions.ts` (008 research R2). Wire as `databaseHooks.session.create.after`.
- [ ] T036 [US2] Add the new log event names to `src/lib/auth/log.ts` (`google login start`, `google login success`, `google login failure`, `google linked`, `google link removed unverified password`) with ids and reason keys only; log `google login failure` with the error key in the finish route (T025).

**Checkpoint**: Linking, mismatch, unverified accounts, the email and admin re-login all pass T030–T031; US1 tests still pass.

---

## Phase 5: User Story 3 - The Google button fits the auth pages in both languages and on mobile (Priority: P2)

**Goal**: The button and divider look like part of the auth card in English and Arabic at every
width, are keyboard-accessible, show a pending state and work without JavaScript.

**Independent Test**: Open `/en/login`, `/ar/login`, `/en/signup`, `/ar/signup` at 320, 768 and 1280
px: no horizontal scrolling, button as wide as the fields, mark at the start of the label, visible
focus on Tab; with JavaScript off the Google login still completes.

### Tests for User Story 3

- [ ] T037 [P] [US3] Add `tests/e2e/google-login-layout.spec.ts`: for both pages × both locales × widths 320/768/1280, assert `document.documentElement.scrollWidth <= clientWidth`, the button's width equals the email input's width (±1 px), the button comes before the divider and the divider before the email field, and in Arabic the mark's box is on the right of the label text; Tab reaches the button with a visible focus outline and Enter starts the flow; run the existing axe helper (`tests/e2e/helpers/axe.ts`) on all four pages.
- [ ] T038 [P] [US3] Add a JavaScript-off case to `tests/e2e/auth-no-js.spec.ts`: with `javaScriptEnabled: false`, the Google button on `/en/login` reaches the fake page and completes a new-account login.

### Implementation for User Story 3

- [ ] T039 [US3] Polish `src/components/auth/google-login-button.tsx` and `src/components/auth/auth-divider.tsx` to the auth card (FR-002, FR-003): same height and radius as the card's submit button, theme tokens only, `label-caps` (no letter-spacing in Arabic via the existing `:lang(ar)` rule), gap and padding with logical utilities, label allowed to wrap rather than clip at 320 px, mark kept unaltered; motion 150–200 ms. Use the `design-taste-frontend` skill's rules where they don't conflict with the design system.
- [ ] T040 [US3] Add the Google button (enabled look and pending look) and the divider to `/style-guide`: create `src/components/style-guide/google-login-sample.tsx` (the button, its pending look, and the divider) and render it in a `StyleGuideSection` in `src/app/[locale]/style-guide/page.tsx`, with labels from messages; check `/en/style-guide` and `/ar/style-guide`.

**Checkpoint**: T037–T038 pass; the pages are reviewed by eye in both languages on a phone width.

---

## Phase 6: User Story 4 - Customers who only use Google can still manage their account (Priority: P3)

**Goal**: An account without a password sees "You log in with Google" and a "Set a password" button
that sends the reset email; reset adds a password; password login on such an account shows the usual
message.

**Independent Test**: Create an account with fake Google, open My account, select "Set a password",
open the reset email, set a password, log out and log in with email and password.

### Tests for User Story 4

- [ ] T041 [P] [US4] Write `tests/e2e/google-account-password.spec.ts`: a Google-only account sees `account.password.googleOnly` and no "Current password" field; "Set a password" shows `linkSent` with the email and sends one `passwordReset` email in the page's language; completing it lets the password log in; a password login before that shows "The email or password is incorrect" (FR-023); "Forgot your password?" also works for the account; a second request within 60 seconds shows the throttle message; a password account still sees the change-password form.

### Implementation for User Story 4

- [ ] T042 [P] [US4] Add `hasPassword(userId)` to `src/lib/account/profile-store.ts`: true when a `credential` account with a non-null `password` exists (data-model.md).
- [ ] T043 [US4] Add `requestPasswordLinkAction` to `src/app/[locale]/account/actions.ts` (contracts/routes.md): `locale` hidden field; requires a session; refuses when `hasPassword`; reuses the forgot-password steps from `src/app/[locale]/(auth)/forgot-password/actions.ts` (device `RESET_REQUEST` limit, 60-second per-email send limit, `auth.api.requestPasswordReset` inside `runWithEmailLocale(locale)`, `emailSendFailed` on send failure) for the **session's** email only; extract the shared part into a helper rather than duplicating it. Add a guard to the existing change-password action that returns `unexpected` when `!hasPassword`.
- [ ] T044 [P] [US4] Create `src/components/account/set-password-link-form.tsx` (`"use client"`): note `account.password.googleOnly`, a "Set a password" submit with pending state, success `account.password.linkSent` with `{email}` and `{hours, number, latn}` (1 hour) and all six Arabic plural forms, errors via the existing account notice. Add the three keys to both message files.
- [ ] T045 [US4] In `src/app/[locale]/account/page.tsx`, load `hasPassword` and render `SetPasswordLinkForm` instead of `ChangePasswordForm` when it is false (FR-022).

**Checkpoint**: T041 passes; password accounts behave as before (`tests/e2e/account-password.spec.ts` still passes).

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T046 [P] Update CLAUDE.md: add 021 to the spec table; in Architecture → Auth, describe the Google provider, the allowlisted callback, the start action and finish route, the hooks, and `GOOGLE_LOGIN` (`google` | `fake` | unset); in Environment and the e2e notes, add `GOOGLE_LOGIN=fake`; in Design system, note the Google mark exception to the Lucide rule; in Conventions, extend the `next/navigation` redirect exception from the payment provider to the Google start action.
- [ ] T047 [P] Add the new entry points (`googleLoginAction`, `GET /{locale}/login/google`, `GET /api/auth/callback/google`, `GET /test-google/authorize`, `requestPasswordLinkAction`) with their schemas to `specs/020-roles-security-hardening/contracts/input-entry-points.md`, and the new device limit to `specs/020-roles-security-hardening/contracts/rate-limits.md`.
- [ ] T048 [P] Review every new `logAuthEvent` call in `src/lib/auth/google-hooks.ts`, `src/app/[locale]/(auth)/google-actions.ts` and `src/app/[locale]/(auth)/login/google/route.ts`: only user ids, session ids and reason keys; no email, name, Google `sub` or token (CLAUDE.md Logs).
- [ ] T049 Run `npm run typecheck`, `npm run lint` (no literal text, no physical-direction classes, no bound actions, no direct formatting), `npm run test`, and `npm run test:e2e`; all must pass. Stop any server left on port 3000 afterwards.
- [ ] T050 Walk through [quickstart.md](./quickstart.md) steps 3–5 by hand (button off, checked only here because the e2e server always runs with `GOOGLE_LOGIN=fake`; then the fake Google table and the design review), then step 6 once with a real Google test client, and confirm in psql that the `google` account row has no tokens.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies; T003 needs T001.
- **Foundational (Phase 2)**: needs Setup. T009 needs T008; T015 needs T003, T011, T013; T016 needs T003; T017 needs T013. Blocks every story.
- **US1 (Phase 3)**: needs Foundational. MVP.
- **US2 (Phase 4)**: needs Foundational; its e2e tests start from the US1 button, start action and finish route (T023, T025, T027, T028), so build US1 first.
- **US3 (Phase 5)**: needs the US1 button and divider (T026–T028).
- **US4 (Phase 6)**: needs Foundational and a way to create a Google-only account (US1).
- **Polish (Phase 7)**: after the stories you ship.

### Within Each Story

- Write the story's e2e tests first and see them fail, then implement.
- Hooks (`google-hooks.ts`) before their wiring in `auth.ts`; templates before the hook that sends them.
- `google-hooks.ts` and `auth.ts` are touched by T022, T032, T034, T035: do these in order, not in parallel.

### Parallel Opportunities

- Setup: T001, T004, T005, T006, T007 together; T002 with T003.
- Foundational: T009–T014 and T018 together after T008; T019 any time.
- US1: T020, T021, T022, T023, T026, T027 together; then T024 → T025 → T028 → T029.
- US2: T030, T031, T033 together; then T032 → T034 → T035 → T036.
- US3: T037, T038 together; then T039 → T040.
- US4: T041, T042, T044 together; then T043 → T045.
- Polish: T046, T047, T048 together.

---

## Parallel Example: User Story 1

```bash
# Tests and independent files first:
Task: "T020 new-account e2e tests in tests/e2e/google-login.spec.ts"
Task: "T022 googleUserCreateBefore in src/lib/auth/google-hooks.ts"
Task: "T023 googleLoginAction in src/app/[locale]/(auth)/google-actions.ts"
Task: "T026 AuthDivider in src/components/auth/auth-divider.tsx"
Task: "T027 GoogleLoginButton in src/components/auth/google-login-button.tsx"

# Then in order:
Task: "T024 extract after-login steps to src/lib/auth/after-login.ts"
Task: "T025 finish route in src/app/[locale]/(auth)/login/google/route.ts"
Task: "T028 place button and divider on login and sign-up pages"
Task: "T029 adjust existing auth e2e specs to the new button"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 Setup, Phase 2 Foundational.
2. Phase 3 (US1): new customers can sign up and log in with Google.
3. **Stop and validate**: T020–T021 pass, quickstart step 4 first two rows by hand.
4. **Do not release US1 alone**: without US2's hooks, a Google login on an existing email of an
   unverified account would link without removing the password, and a second Google account could
   be linked. Ship US1 and US2 together.

### Incremental Delivery

1. Setup + Foundational.
2. US1 + US2 (both P1) → validate → the releasable core.
3. US3 → design review in both languages and widths.
4. US4 → Google-only accounts can add a password.
5. Polish → docs, full test run, real Google check.

---

## Notes

- Commit after each phase or logical group, with Conventional Commits (`feat:`, `test:`, `docs:`).
- Never put literal text in `.tsx`; every label comes from messages, in both files.
- Logs carry user ids and reason keys only, never emails, names or Google ids.
- Stop the e2e server on port 3000 when done.

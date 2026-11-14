---

description: "Task list for feature 002-user-auth"
---

# Tasks: User Authentication (Sign Up, Login, Email Verification, Password Reset)

**Input**: Design documents from `/specs/002-user-auth/`

**Prerequisites**: plan.md, spec.md, research.md (R1–R15), data-model.md, contracts/ (routes.md, ui-auth.md, emails.md), quickstart.md

**Tests**: Included. plan.md (Testing, Project Structure) and research R14 explicitly list the unit
and e2e test files, and the constitution (IV) requires unit tests for the security rules.

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US5)
- Paths are relative to the repository root (single Next.js project)

## Ground rules for every task

- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next.js code (AGENTS.md).
- No literal text in JSX or in `aria-label`/`alt`/`title`/`placeholder`; every string goes in
  **both** `messages/en.json` and `messages/ar.json` (Arabic must be a real translation).
- Logical Tailwind utilities only (`ms-`, `pe-`, `start-`, `end-`, `text-start`…), never `ml-`,
  `pr-`, `left-`, `text-right`.
- Navigation helpers come from `@/i18n/navigation`. `params` and `searchParams` are Promises and
  must be awaited.
- No `any`: narrow `unknown`. Server Actions return translation keys (`auth.errors.*`), never text.
- **All input is parsed with the Zod schemas from `src/lib/auth/schemas.ts`** (constitution II):
  form fields, the `next` search param (`returnPathSchema`) and path tokens (`tokenSchema`).
- **Every Server Action body is wrapped in `try`/`catch`.** Errors that are not mapped to a
  specific key are logged and returned as `{ status: "error", formError: "unexpected" }`; actions
  never throw to the client (constitution III). Exception: `redirect()` errors are rethrown.
- Logs follow research R15: one-line JSON `{ event, outcome, userId? | emailKey? }`; never
  passwords, tokens or full email addresses.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Dependencies, local database and configuration files

- [ ] T001 Install runtime dependencies `better-auth` (exact pinned version, no `^`), `@prisma/client`, `@prisma/adapter-pg`, `zod`, and dev dependency `prisma`; add scripts `"db:migrate": "prisma migrate dev"`, `"postinstall": "prisma generate"` and `"vercel-build": "prisma migrate deploy && next build"` in package.json
- [ ] T002 [P] Create docker-compose.yml with a `db` service: image `postgres:17`, port `5432:5432`, `POSTGRES_USER=flower`, `POSTGRES_PASSWORD=flower`, `POSTGRES_DB=flower_store`, a named volume, and a `pg_isready` healthcheck
- [ ] T003 [P] Replace the contents of .env.example with the R11 variables and placeholder values: `DATABASE_URL=postgresql://flower:flower@localhost:5432/flower_store`, `BETTER_AUTH_SECRET=` (comment: ≥ 32 random bytes, with the `node -e` generator from quickstart.md), `BETTER_AUTH_URL=http://localhost:3000`, `EMAIL_TRANSPORT=log` (comment: `resend` | `log` | `file`), `EMAIL_FROM=Flower Store <no-reply@localhost>`, `RESEND_API_KEY=` (comment: required when `EMAIL_TRANSPORT=resend`)
- [ ] T004 [P] Add `/.outbox/` (e2e email outbox) to .gitignore under a `# e2e email outbox` comment
- [ ] T005 Create prisma.config.ts (schema `prisma/schema.prisma`, migrations `prisma/migrations`, datasource from `DATABASE_URL`); **verify on install** (research R13) whether the installed Prisma major requires `@prisma/adapter-pg` and record the answer in a comment

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Database, configuration, auth server/client core, email pipeline, throttling, shared
error/loading/form UI and test helpers that every story uses

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Configuration and database

- [ ] T006 Create src/lib/env.ts: a Zod schema parsed once at import (server-only) for `DATABASE_URL` (url), `BETTER_AUTH_SECRET` (string, min 32 chars), `BETTER_AUTH_URL` (url, no trailing slash), `EMAIL_TRANSPORT` (`z.enum(["resend","log","file"])`), `EMAIL_FROM` (non-empty), `RESEND_API_KEY` (required when `EMAIL_TRANSPORT=resend`); refuse any transport other than `resend` when `VERCEL_ENV === "production"`; throw one clear error listing every invalid variable (research R11)
- [ ] T007 Write prisma/schema.prisma per data-model.md: generate the Better Auth core models once with the Better Auth CLI (research R13), then edit by hand so models are PascalCase, fields camelCase, tables/columns snake_case via `@@map`/`@map`. `User` (`users`): `id`, `name`, `email` **unique**, `emailVerified Boolean @default(false)`, `image String?`, `locale String` (`en` | `ar`), `emailVerificationSentAt DateTime?`, `createdAt`, `updatedAt`, relations to `Session` and `Account` with `onDelete: Cascade`. `Session` (`sessions`): `id`, `token` **unique**, `userId` FK cascade, `expiresAt`, `ipAddress String?`, `userAgent String?`, timestamps. `Account` (`accounts`): Better Auth credential schema. `Verification` (`verifications`): `id`, `identifier`, `value`, `expiresAt`, timestamps. `AuthThrottleEvent` (`auth_throttle_events`): `id String @id @default(cuid())`, `kind AuthThrottleKind` (enum `LOGIN_FAILURE`, `VERIFICATION_EMAIL`, `RESET_EMAIL`), `emailKey String`, `deviceKey String?`, `createdAt DateTime @default(now())`, indexes `@@index([kind, emailKey, createdAt])` and `@@index([kind, deviceKey, createdAt])`, no relation to `User`
- [ ] T008 Run `docker compose up -d db` and `npx prisma migrate dev --name auth_init` to create and commit prisma/migrations/<timestamp>_auth_init/migration.sql (depends on T005, T007)
- [ ] T009 Create src/lib/db.ts: `server-only` PrismaClient singleton using `@prisma/adapter-pg` with `env.DATABASE_URL`, cached on `globalThis` in development to survive hot reload

### Pure auth modules and their unit tests

- [ ] T010 [P] Create src/lib/auth/schemas.ts (research R10, data-model.md validation table) with Zod schemas returning translation keys as messages: name "trim; 1–100 characters" → `nameRequired`/`nameTooLong`; email "trim, lowercase; valid email format" → `emailRequired`/`emailInvalid`; new password "8–128 characters; not trimmed" → `passwordRequired`/`passwordTooShort`/`passwordTooLong`; login password "1–128 characters" → `passwordRequired`; `confirmPassword` "equals `password`" → `passwordsDoNotMatch`; locale one of `routing.locales`; `tokenSchema` "non-empty, at most 2,048 characters" → `linkInvalid`; `returnPathSchema(locale)` = `z.unknown().transform((value) => safeReturnPath(value, locale))` (never fails, invalid values become `/{locale}`). Export `signUpSchema`, `loginSchema`, `emailOnlySchema`, `resetPasswordSchema`, `tokenSchema`, `returnPathSchema`, constants `NAME_MAX_LENGTH = 100`, `PASSWORD_MIN_LENGTH = 8`, `PASSWORD_MAX_LENGTH = 128`, `TOKEN_MAX_LENGTH = 2048`, the `z.infer` types, the `AuthErrorKey` union, and a helper `toFieldErrors(zodError)` returning `Partial<Record<Field, AuthErrorKey>>`
- [ ] T011 [P] Create src/lib/auth/safe-return-path.ts: `safeReturnPath(next: unknown, locale: Locale): string` accepting only paths that are exactly `/en`/`/ar` or start with `/en/`/`/ar/`, contain no `//`, no backslash, no scheme (`:` before the first `/`), no control characters, and do not point to an auth page (`/login`, `/signup`, `/forgot-password`, `/reset-password/…`, `/verify-email/…`); anything else returns `/{locale}` (research R12, FR-016)
- [ ] T012 [P] Create src/lib/auth/throttle.ts with pure decision functions and constants `LOGIN_DEVICE_LIMIT = 5`, `LOGIN_DEVICE_WINDOW_MS = 15 min`, `LOGIN_EMAIL_LIMIT = 20`, `LOGIN_EMAIL_WINDOW_MS = 60 min`, `LOGIN_BLOCK_MS = 15 min`, `EMAIL_RESEND_INTERVAL_MS = 60 s`: `decideLogin({ deviceFailures, emailFailures, now })` → `{ allowed: true } | { allowed: false; retryAfterSeconds }` where a rule blocks while count ≥ limit **and** now < newest counted failure + 15 min, and the longer wait wins; `decideEmailSend({ lastSentAt, now })` → allowed or `retryAfterSeconds` until newest event + 60 s (data-model.md "Throttle rules")
- [ ] T013 [P] Create src/lib/auth/error-mapping.ts: `mapLoginError(error: unknown): "invalidCredentials" | "emailNotVerified" | "unexpected"` narrowing Better Auth `APIError` codes (`INVALID_EMAIL_OR_PASSWORD` → `invalidCredentials`, `EMAIL_NOT_VERIFIED` → `emailNotVerified`, anything else → `unexpected`), plus `isUniqueConstraintError(error: unknown)` for Prisma `P2002` (research R9)
- [ ] T014 [P] Unit tests in tests/unit/auth-schemas.test.ts: name trimmed and 1/100/101 chars, Arabic/Latin/mixed names accepted, `" Sara@Example.com "` → `sara@example.com`, invalid email, passwords of 7/8/128/129 chars, password not trimmed, mismatched confirm, `tokenSchema` with empty and 2,049-char tokens, invalid locale, `returnPathSchema("ar")` turning `//evil.com` and `undefined` into `/ar`
- [ ] T015 [P] Unit tests in tests/unit/safe-return-path.test.ts: open-redirect list (`//evil.com`, `/\evil.com`, `https://evil.com`, `javascript:alert(1)`, `/en//evil.com`, `/fr/shop`, empty, non-string, `/en/login`, `/ar/reset-password/x`) all return `/{locale}`; `/en`, `/ar/shop`, `/en/shop?x=1` are kept
- [ ] T016 [P] Unit tests in tests/unit/throttle.test.ts: device 4 vs 5 failures in 15 min, email 19 vs 20 in 60 min, block ends exactly 15 min after newest failure, longer wait wins when both apply, `retryAfterSeconds` rounding, email send blocked at 59 s and allowed at 60 s

### Throttle store, email pipeline and auth core

- [ ] T017 Create src/lib/auth/throttle-store.ts (server-only): `emailKey(email)` and `deviceKey(ip)` as HMAC-SHA-256 (Node `crypto`) keyed with `env.BETTER_AUTH_SECRET`; `getClientIp(headers)` = first `x-forwarded-for` entry (fallback `"unknown"`); `checkLogin(email, ip)` reading `LOGIN_FAILURE` counts/newest timestamps via Prisma and calling `decideLogin`; `recordLoginFailure(email, ip)`; `checkEmailSend(kind, email)` calling `decideEmailSend`; `recordEmailSent(kind, email)`; every write also deletes rows older than 24 hours (depends on T009, T012)
- [ ] T018 [P] Create src/lib/auth/email-context.ts: `AsyncLocalStorage<{ locale: Locale; sendFailed: boolean }>`, `runWithEmailLocale(locale, fn)`, `getEmailLocale(fallback?: string): Locale` (context → `user.locale` fallback → `en`), `markEmailSendFailed()` and `didEmailSendFail()` (research R5)
- [ ] T019 [P] Create src/lib/email/send-email.ts: `sendEmail({ to, subject, html, text, type, locale, links })` switching on `env.EMAIL_TRANSPORT`: `resend` → `fetch("https://api.resend.com/emails", …)` with `Authorization: Bearer RESEND_API_KEY`, throws on non-2xx; `log` → prints subject, recipient and links to the console; `file` → writes `.outbox/{timestamp}-{type}-{random}.json` containing `{ to, subject, html, text, type, locale, links }`. In the `log` and `file` transports only, throw a send error when the recipient's domain is `send-fail.test`, so tests can exercise `emailSendFailed` (contracts/emails.md testing contract; `env.ts` already forbids these transports in production)
- [ ] T020 [P] Create src/lib/email/render.ts: `escapeHtml()`, `getEmailTranslator(locale)` using next-intl `createTranslator` with `messages/{locale}.json` and namespace `emails`, and `renderEmail({ locale, greetingName, paragraphs, button: { label, url }, footer })` producing `<html lang dir>` (direction from `getDirection`), inline styles only, single column, `text-align: start`, the button URL repeated as plain text underneath, plus a matching plain-text body; `buildEmailLink(locale, path)` builds absolute links from `env.BETTER_AUTH_URL` with the locale prefix (FR-033)
- [ ] T021 Add the shared `emails.common` keys (`greeting` "Hi {name},", `signOff`, `footer` "You're receiving this because someone used this address at {storeName}.", `storeName`) to messages/en.json and messages/ar.json
- [ ] T022 Create src/lib/auth/auth.ts (server-only): `betterAuth({ database: prismaAdapter(prisma, { provider: "postgresql" }), secret, baseURL: env.BETTER_AUTH_URL, trustedOrigins: [env.BETTER_AUTH_URL], user: { additionalFields: { locale: { type: "string", required: true, input: true }, emailVerificationSentAt: { type: "date", required: false, input: false } } }, session: { expiresIn: 30 days, disableSessionRefresh: true }, emailAndPassword: { enabled: true, requireEmailVerification: true, autoSignIn: false, minPasswordLength: 8, maxPasswordLength: 128, revokeSessionsOnPasswordReset: true, resetPasswordTokenExpiresIn: 3600 }, emailVerification: { expiresIn: 86400, sendOnSignUp: false, sendOnSignIn: false, autoSignInAfterVerification: false }, plugins: [nextCookies()] })` with Prisma model names mapped to `users`/`sessions`/`accounts`/`verifications`. `locale` is validated as `en` | `ar` by the sign-up Zod schema before it reaches Better Auth. **Verify on install** `disableSessionRefresh` (fallback `updateAge = expiresIn`) and record the result in a comment. Email callbacks are added by the story phases (research R1, R8)
- [ ] T023 [P] Create src/lib/auth/auth-client.ts: `"use client"`-safe `createAuthClient()` (same-origin `/api/auth`) exporting `useSession` and `signOut`
- [ ] T024 Create src/lib/auth/session.ts: server-only `getSession()` calling `auth.api.getSession({ headers: await headers() })`, and `redirectIfLoggedIn(locale)` that calls `redirect({ href: "/", locale })` from `@/i18n/navigation` when a session exists (FR-018) (depends on T022)
- [ ] T025 Create src/app/api/auth/[...all]/route.ts: wrap `toNextJsHandler(auth)` and allow only `GET …/get-session` and `POST …/sign-out`; every other method/path returns `404` (contracts/routes.md HTTP surface, research R2); `export const runtime = "nodejs"`. For `get-session`, **rebuild the JSON body** to exactly `{ user: { id, name, email }, session: { expiresAt } }` or `null`, keeping the handler's status and `Set-Cookie` headers, so the session token, IP address, user agent and extra user fields never reach JavaScript

### Shared page, error, loading and form building blocks

- [ ] T026 [P] Extend `buildPageMetadata` in src/lib/page-metadata.ts with optional `{ noIndex?: boolean; noReferrer?: boolean }` that set `robots: { index: false }` and `referrer: "no-referrer"`; existing callers stay unchanged
- [ ] T027 [P] Create src/app/[locale]/(auth)/layout.tsx: a centred, single-column `mx-auto w-full max-w-md px-4 py-8` container that only wraps `children` (no providers)
- [ ] T028 Add shared keys to messages/en.json and messages/ar.json: `errorPage` (`title` "Something went wrong", `body` "We couldn't load this page. Please try again.", `retry` "Try again", `backHome` "Back to home"), `auth.loading` ("Loading…"), `auth.fields` (`name`, `email`, `password`, `newPassword`, `confirmPassword`, `showPassword`, `hidePassword`, `passwordRules` "At least 8 characters") and every `auth.errors` key from contracts/ui-auth.md with its English text (`invalidCredentials`, `emailTaken`, `emailNotVerified`, `linkInvalid`, `linkExpired`, `passwordsDoNotMatch`, `passwordTooShort`, `passwordTooLong`, `passwordRequired`, `emailInvalid`, `emailRequired`, `nameRequired`, `nameTooLong`, `tooManyAttempts` with ICU `{minutes, plural, …}`, `resendTooSoon` with `{seconds, number}`, `emailSendFailed`, `unexpected`)
- [ ] T029 [P] Create src/app/[locale]/error.tsx (`"use client"`, as required for error boundaries; check the error-handling guide in `node_modules/next/dist/docs/` for the exact props in Next 16): shows `errorPage.title`/`body` in a `role="alert"` region, a "Try again" button that retries the segment and a "Back to home" `Link`; never shows `error.message` or a stack trace (constitution III)
- [ ] T030 [P] Create src/app/[locale]/(auth)/loading.tsx (`"use client"`, `useTranslations("auth")`): a `role="status"` spinner with the `auth.loading` text, sized like the auth card so the layout doesn't jump (constitution III)
- [ ] T031 [P] Create src/components/auth/form-field.tsx: visible `<label>`, input, optional hint and error; the input gets `aria-invalid="true"` and `aria-describedby` pointing to the error/hint ids when present; accepts `dir`, `type`, `autoComplete`, `defaultValue`, `required`, `minLength`, `maxLength`
- [ ] T032 [P] Create src/components/auth/password-field.tsx (`"use client"`): wraps the field with a show/hide `button` that has `aria-pressed` and the name `auth.fields.showPassword`/`hidePassword`, keeps `autoComplete` from props, never receives a default value (FR-005, FR-028)
- [ ] T033 [P] Create src/components/auth/form-alert.tsx (`"use client"`): a `role="alert"` region at the top of the form, `tabIndex={-1}`, that receives focus whenever its content changes, and accepts children for next-step links/buttons
- [ ] T034 [P] Create src/components/auth/submit-button.tsx (`"use client"`): uses `useFormStatus`; while pending it is `disabled`, has `aria-busy="true"`, shows a spinner and the `pendingLabel` prop (FR-029)
- [ ] T035 [P] Create src/components/auth/auth-panel.tsx: a server-safe panel (heading + body + optional actions) used for success, "check your email", verified, and invalid-link states; headings are passed in already translated
- [ ] T036 [P] Create src/lib/auth/action-state.ts with the `ActionState` type from contracts/routes.md (`idle` | `success` | `error` with `formError`, `fieldErrors`, `values`, `retryAfterSeconds`, `unverified`) and `INITIAL_ACTION_STATE`

### Test infrastructure

- [ ] T037 Update playwright.config.ts: `webServer.env` sets `EMAIL_TRANSPORT=file` and passes `DATABASE_URL`, `BETTER_AUTH_SECRET` (a fixed test value if unset), `BETTER_AUTH_URL=http://localhost:3000`, `EMAIL_FROM`; add a `globalSetup` file tests/e2e/global-setup.ts that runs `npx prisma migrate deploy` and empties `.outbox/`
- [ ] T038 [P] Create tests/e2e/helpers/outbox.ts: `waitForEmail(to, type, { after })` polling `.outbox/` for the newest file whose `to`/`type` match, returning `{ subject, html, text, locale, links }`; and `expectNoEmail(to, type, { after, waitMs })`
- [ ] T039 [P] Create tests/e2e/helpers/users.ts: `uniqueEmail()`, `failingEmail()` (an address at `send-fail.test`), `randomIp()`, a fixture that sets `extraHTTPHeaders: { "X-Forwarded-For": randomIp() }` per test, a `db` helper (Prisma client on `DATABASE_URL`) for ageing rows in tests, and helpers `signUpAndVerify(page, { locale })` and `logIn(page, email, password)` (filled in as US1/US2 land)

**Checkpoint**: `npm run typecheck`, `npm run lint` and `npm run test` pass; database migrated;
`GET /api/auth/get-session` returns `null` and `POST /api/auth/sign-up/email` returns 404.

---

## Phase 3: User Story 1 - Create an account and verify the email address (Priority: P1) 🎯 MVP

**Goal**: A visitor signs up in either language, receives a verification email in that language,
and the link verifies the account without logging them in. Expired or invalid links, and the
check-your-email panel, offer to send a new link (US1-6), so this phase also builds the resend
action and form; US5 then tests the resend rules end to end.

**Independent Test**: Sign up with a new address in English, open the newest `.outbox/` email,
follow the link, see "Your email is verified". Repeat in Arabic: pages and email are Arabic and RTL.
An expired link shows "Link expired" with a working resend form.

### Tests for User Story 1 ⚠️

> Write these first and confirm they fail before implementation.

- [ ] T040 [P] [US1] Unit tests in tests/unit/verify-token.test.ts for the pure functions in src/lib/auth/verify.ts, signing test tokens with a fixed test secret: `checkTokenSignature` accepts a valid token, rejects a wrong signature, a wrong `alg`, a payload edited after signing and a garbled token, and reports `expired` (with the email) when `exp` is in the past; `isNewestToken` with `iat` equal to, 5 s before, and 6 s before `emailVerificationSentAt`, and with `emailVerificationSentAt` null
- [ ] T041 [P] [US1] Unit tests for the verification template in tests/unit/email-templates.test.ts (both locales): `dir` is `ltr`/`rtl`, subject not empty, `<script>` name escaped to `&lt;script&gt;`, link path starts with `/{locale}/verify-email/`, "24" hour expiry text present, every interpolated key resolves
- [ ] T042 [P] [US1] E2E tests in tests/e2e/sign-up.spec.ts: valid sign-up shows `role="status"` "Check your email" naming the address (US1-1); email is English, greets by name, states 24 h expiry (US1-2); link shows "Your email is verified" with a login link and the header still shows "Log in" (US1-3, FR-009); same link again shows "Already verified"; existing email in capitals shows `emailTaken` with "Log in" and "Reset your password" links and no second account (US1-4, FR-003); an existing **unverified** email also offers "Resend verification email" (FR-007); empty/invalid fields show per-field errors with name/email kept and password cleared (US1-5, FR-028); a tampered token shows the invalid-link panel with status 200; a forged, unsigned token carrying the email of a **verified** account shows the same invalid-link panel, not "Already verified" (FR-035); a verification link whose token is signed with an `exp` in the past (built with the test secret) shows "Link expired" with the email prefilled in a "Send a new link" form (US1-6); sign-up with `failingEmail()` shows `emailSendFailed`, the account exists, and the panel offers a resend; double-clicking submit creates one account and one email

### Implementation for User Story 1

- [ ] T043 [P] [US1] Add messages to messages/en.json and messages/ar.json: `auth.signUp` (`title`, `description`, `heading`, `submit` "Create account", `pending`, `haveAccount` "Already have an account?", `logIn`, `resetPassword` "Reset your password"), `auth.checkEmail` (`heading` "Check your email", `sentTo` "We sent a link to {email}", `backToLogin`), `auth.verifyEmail` (`title`, `description`, `verifiedHeading`, `verifiedBody`, `alreadyVerifiedHeading`, `alreadyVerifiedBody`, `expiredHeading`, `invalidHeading`, `logIn`, `backToLogin`), `auth.resendVerification` (`submit` "Resend email", `submitNewLink` "Send a new link", `resendLink` "Resend verification email", `pending`, `sentBody` "If this address needs verifying, we've sent a new link."), `emails.verification` (`subject`, `intro` "confirm your email address", `button`, `expiry` "This link expires in {hours, plural, …}", `ignore` "If you didn't create an account, you can ignore this email.")
- [ ] T044 [P] [US1] Create src/lib/email/templates/verification.ts: `buildVerificationEmail({ locale, name, url })` → `{ subject, html, text, links }` using `renderEmail` and `emails.verification`/`emails.common` (contracts/emails.md)
- [ ] T045 [US1] In src/lib/auth/auth.ts add `emailVerification.sendVerificationEmail({ user, token })`: first capture `const sentAt = new Date()` (before any network call, so the newest-link check in data-model.md never rejects the link it is sending even if the provider is slow); locale from `getEmailLocale(user.locale)`; link `buildEmailLink(locale, "/verify-email/" + token)` (our page, not Better Auth's URL); send via `sendEmail`; on success set `User.emailVerificationSentAt = sentAt` and `recordEmailSent("VERIFICATION_EMAIL", email)`; on transport error call `markEmailSendFailed()`, log `email failure`, and do not rethrow. **Verify on install** (research R7) that verification tokens are HS256 JWTs signed with `BETTER_AUTH_SECRET` and carrying `email`, `iat` and `exp`; if the installed version stores them in `verifications` instead, delete the user's older rows here and note it in a comment
- [ ] T046 [US1] Create src/lib/auth/verify.ts (contracts/routes.md "Verification on page load"; the order matters for FR-035): pure `checkTokenSignature(token, secret, now)` → `{ kind: "invalid" } | { kind: "expired"; email } | { kind: "valid"; email; iat }`, verifying the HS256 signature with Node `crypto` (`createHmac` + `timingSafeEqual`) **before** trusting any payload field, and only then checking `exp` (no new dependency); pure `isNewestToken(iat, emailVerificationSentAt)` (reject when `iat` is more than 5 s older); and server-only `verifyEmailToken(token)` returning `"verified" | "alreadyVerified" | { kind: "expired"; email } | "invalid"`: parse with `tokenSchema` → check the signature (`invalid` on failure, `expired` on a valid signature past `exp`) → look up the user by `email` (`invalid` if unknown) → `alreadyVerified` if verified → `invalid` if not newest → `auth.api.verifyEmail({ query: { token } })`, mapping any error to `invalid`; never creates a session. Account state is only revealed after the signature check passes
- [ ] T047 [US1] Create src/app/[locale]/(auth)/resend-verification-actions.ts `resendVerificationAction(locale, prevState, formData)`: validate with `emailOnlySchema`; `checkEmailSend("VERIFICATION_EMAIL", email)` for **every** address → `resendTooSoon` + `retryAfterSeconds`; look up the user and call `auth.api.sendVerificationEmail({ body: { email } })` inside `runWithEmailLocale` only when the account exists and is unverified; return `emailSendFailed` on failure, otherwise the same neutral `{ status: "success" }` (contracts/routes.md, FR-010, FR-035)
- [ ] T048 [US1] Create src/components/auth/resend-verification-form.tsx (`"use client"`): props `email?`, `showEmailField`, `submitLabelKey`; hidden or visible Email field (`dir="ltr"`); on `resendTooSoon` show `auth.errors.resendTooSoon` with a 1-second countdown formatted through next-intl, and keep the button disabled until 0; on success show the neutral `sentBody`; `emailSendFailed` offers retry
- [ ] T049 [US1] Create src/app/[locale]/(auth)/signup/actions.ts `signUpAction(locale, prevState, formData)`: validate with `signUpSchema`; on field errors return them with `values` (name, email); look up the normalized email with Prisma and return `emailTaken` (+ `unverified`) if found; otherwise run `auth.api.signUpEmail({ body: { name, email, password, locale } })` inside `runWithEmailLocale(locale, …)`, then `auth.api.sendVerificationEmail({ body: { email } })` in the same context; map `isUniqueConstraintError` to `emailTaken`; return `emailSendFailed` when `didEmailSendFail()` (account kept), otherwise `{ status: "success", email }`; log `sign-up` and `verification sent` (FR-006, FR-007, research R9)
- [ ] T050 [US1] Create src/components/auth/sign-up-form.tsx (`"use client"`): `useActionState(signUpAction.bind(null, locale), INITIAL_ACTION_STATE)`; fields Name (`autocomplete="name"`, `maxLength=100`), Email (`type="email"`, `dir="ltr"`, `autocomplete="email"`), Password (`PasswordField`, `autocomplete="new-password"`, `minLength=8`, `maxLength=128`, rules hint "At least 8 characters" shown before submit); `FormAlert` for `emailTaken` with links to `/login` and `/forgot-password`, plus a `ResendVerificationForm` (hidden email, "Resend verification email") when `unverified`, and for `emailSendFailed`/`unexpected`; on success, or on `emailSendFailed`, replace the form with the check-your-email `AuthPanel` (`role="status"`, "We sent a link to {email}", a `ResendVerificationForm` with hidden email and "Resend email", "Back to log in"); link "Already have an account? Log in" to `/login` (FR-001, FR-004, FR-005, FR-007, FR-010, FR-027–FR-029)
- [ ] T051 [US1] Create src/app/[locale]/(auth)/signup/page.tsx following the page pattern: `resolveLocale`, `redirectIfLoggedIn(locale)` (renders per request), `generateMetadata` via `buildPageMetadata({ …, href: "/signup", noIndex: true })`, renders `SignUpForm`
- [ ] T052 [US1] Create src/app/[locale]/(auth)/verify-email/[token]/page.tsx: `resolveLocale`, await `params.token`, call `verifyEmailToken` (which parses it with `tokenSchema`), render the matching `AuthPanel`: verified + login link; already verified + login link; expired + `ResendVerificationForm` prefilled with the token's email and "Send a new link"; invalid + `ResendVerificationForm` with a visible empty email field; both with "Back to log in". Use `buildPageMetadata({ href: "/verify-email/" + token, noIndex: true, noReferrer: true })`; a missing/malformed token gives the invalid panel with status 200; log `verified` (FR-008–FR-010)
- [ ] T053 [US1] Make tests T040–T042 pass and fill `signUpAndVerify` in tests/e2e/helpers/users.ts

**Checkpoint**: US1 works on its own: accounts can be created and verified in both languages, and
expired or lost links can be replaced.

---

## Phase 4: User Story 2 - Log in and see the account menu (Priority: P1)

**Goal**: A verified user logs in, returns to the page they were on, and sees an account menu with
their name in the header on every page and in the mobile menu.

**Independent Test**: With a verified account, log in from `/en/shop`; you return to `/en/shop`, the
header shows your name, the login link is gone; reload and open a new tab, still logged in.

### Tests for User Story 2 ⚠️

- [ ] T054 [P] [US2] E2E tests in tests/e2e/login.spec.ts: log in from `/en/shop` returns to `/en/shop` (US2-1) and from `/en/login` with no `next` goes to `/en`; header shows "Account menu for {name}" and no "Log in" link at 1280px and inside the mobile menu at 375px (US2-2, FR-020); wrong password and unknown email both show exactly "The email or password is incorrect." with a "Forgot your password?" link (US2-3, FR-013); correct password on an unverified account shows `emailNotVerified` with a working "Resend verification email" button and stays logged out, wrong password on an unverified account shows `invalidCredentials` (US2-4, FR-014, research R9); new page in the same context is still logged in (US2-5); the session cookie is HttpOnly and expires about 30 days after login, and after several page loads neither the cookie expiry nor the session row's `expiresAt` has moved (FR-017); `GET /api/auth/get-session` returns only `user.id`, `user.name`, `user.email` and `session.expiresAt`, with no `token` (contracts/routes.md); logged-in visit to `/en/login`, `/en/signup`, `/en/forgot-password` redirects to `/en` (FR-018); `?next=//evil.com` lands on `/en` (FR-016); account menu opens with Enter/ArrowDown focusing "Log out", closes with Escape returning focus, and closes on outside click (FR-021); a 100-character name does not cause horizontal scroll at 320px (FR-022)
- [ ] T055 [P] [US2] E2E tests in tests/e2e/throttling.spec.ts: 5 failures from one `X-Forwarded-For` then the 6th attempt (even with the right password) shows "Too many attempts. Try again in 15 minutes" and "Forgot your password?" still works, while a different IP can still log in (FR-015 device); 20 failures for one email across 5 IPs then a correct login from a fresh IP is refused with the same message (FR-015 email); the refusal for an unknown email is identical to a known one (FR-035)

### Implementation for User Story 2

- [ ] T056 [P] [US2] Add messages to messages/en.json and messages/ar.json: `auth.login` (`title`, `description`, `heading`, `submit` "Log in", `pending` "Logging in…", `forgotPassword` "Forgot your password?", `newHere` "New here?", `createAccount` "Create an account"), `accountMenu` (`label` "Account menu for {name}", `signedInAs` "Signed in as"); remove the old top-level `login` namespace (including `login.body`) from both files
- [ ] T057 [US2] Delete the placeholder src/app/[locale]/login/page.tsx (it would clash with the new `(auth)/login` route)
- [ ] T058 [US2] Create src/app/[locale]/(auth)/login/actions.ts `loginAction(locale, prevState, formData)`: validate the fields with `loginSchema` and `next` with `returnPathSchema(locale)`; `checkLogin(email, getClientIp(await headers()))` **before** the password check, returning `tooManyAttempts` + `retryAfterSeconds` (log `throttled`); call `auth.api.signInEmail({ body: { email, password }, headers })`; on error use `mapLoginError`: `invalidCredentials` → `recordLoginFailure` (log `login failure`), `emailNotVerified` → return it with `unverified: true` and `values.email`, `unexpected` → log; on success return `{ status: "success", redirectTo }` (session cookie set by `nextCookies`; log `login success`) (FR-011–FR-016, research R6, R9)
- [ ] T059 [US2] Create src/components/auth/login-form.tsx (`"use client"`): `useActionState(loginAction.bind(null, locale), …)`; hidden `next` input from a `next` prop; Email (`dir="ltr"`, `autocomplete="email"`) and Password (`autocomplete="current-password"`); `FormAlert` for `invalidCredentials`/`tooManyAttempts` (with `{minutes}` = `Math.ceil(retryAfterSeconds / 60)`, both with a "Forgot your password?" link), `emailNotVerified` (with a `ResendVerificationForm` using `values.email`, hidden field, "Resend verification email") and `unexpected`; on success call `useSession().refetch()` then `router.replace(redirectTo)` from `@/i18n/navigation`; links "Forgot your password?" (to `/forgot-password`) and "New here? Create an account" (to `/signup`)
- [ ] T060 [US2] Create src/app/[locale]/(auth)/login/page.tsx: `resolveLocale`, `redirectIfLoggedIn(locale)`, await `searchParams` and pass `next` through `returnPathSchema(locale)` before giving it to `LoginForm` (the action parses it again), `buildPageMetadata({ href: "/login", noIndex: true })`, render `LoginForm`
- [ ] T061 [P] [US2] Create src/components/layout/account-menu.tsx (`"use client"`): menu `button` with `aria-haspopup="menu"`, `aria-expanded`, `aria-controls`, accessible name `accountMenu.label`, user icon and the name with `truncate max-w-[10rem]`; `role="menu"` panel anchored `end-0` containing the full name and the email (`dir="ltr"`) as text, then a `menuitem` slot for "Log out" (wired in US3); keyboard: Enter/Space/ArrowDown open and focus the item, Escape closes and returns focus, Tab out / outside click / route change close (contracts/ui-auth.md "Account menu", FR-021, FR-022)
- [ ] T062 [US2] Create src/components/layout/header-account.tsx (`"use client"`) with `variant: "inline" | "panel"`: uses `useSession()`; while pending renders an invisible `aria-hidden` placeholder the size of the login link; logged out renders the login `Link` (user icon + `nav.login`) with `href={{ pathname: "/login", query: { next: <current path with locale> } }}` built from `usePathname`/`useLocale`; logged in renders `AccountMenu` for `inline` and a plain section (name, email `dir="ltr"`) for `panel` (research R3, R12, contracts/ui-auth.md header table)
- [ ] T063 [US2] Update src/components/layout/site-header.tsx: replace the `loginLink` element with `<HeaderAccount variant="inline" />` in the desktop group and `<HeaderAccount variant="panel" />` inside `MobileMenu`; drop the now-unused `UserIcon` import; the header stays a Server Component and pages stay static (FR-020)
- [ ] T064 [US2] Make tests T054–T055 pass and fill `logIn` in tests/e2e/helpers/users.ts; confirm `npm run build` still lists the existing pages (home, shop, about, contact, cart) as static

**Checkpoint**: US1 + US2 give a working sign-up → verify → log-in slice with the header menu.

---

## Phase 5: User Story 3 - Log out (Priority: P1)

**Goal**: A logged-in user logs out from the account menu (desktop or mobile), lands on Home in the
current language, and going Back never shows a logged-in header.

**Independent Test**: While logged in, log out from the account menu; the header shows "Log in", and
the browser Back button also shows the logged-out header.

### Tests for User Story 3 ⚠️

- [ ] T065 [P] [US3] E2E tests in tests/e2e/logout.spec.ts: log out at 1280px from the account menu → URL is `/en` (and `/ar` when in Arabic), header shows "Log in" (US3-1, FR-019); press Back → header shows "Log in" (US3-2, bfcache); two browser contexts logged in, log out in one, reload the other → still logged in (US3-3); log out from the mobile menu panel at 375px; whole flow (Tab to "Log in", log in, open menu, Escape, reopen, log out) using only the keyboard (SC-008)

### Implementation for User Story 3

- [ ] T066 [P] [US3] Add `accountMenu.logOut` "Log out", `accountMenu.loggingOut` "Logging out…" to messages/en.json and messages/ar.json
- [ ] T067 [US3] In src/components/layout/account-menu.tsx add the "Log out" `menuitem` button: on click disable it and show `loggingOut`, call `signOut()` from `@/lib/auth/auth-client`, then `router.replace("/")` from `@/i18n/navigation`; on failure show `auth.errors.unexpected` inline in the panel and stay logged in (contracts/ui-auth.md "Logout")
- [ ] T068 [US3] In src/components/layout/header-account.tsx add the same "Log out" button to the `panel` variant, and add a `pageshow` listener that calls `refetch()` when `event.persisted` is true (research R3 freshness, US3-2)
- [ ] T069 [US3] Make tests T065 pass

**Checkpoint**: The P1 stories (US1–US3) are complete; this is the MVP.

---

## Phase 6: User Story 4 - Reset a forgotten password (Priority: P2)

**Goal**: A user requests a reset link, receives it in the page's language, sets a new password, all
their sessions end, the account becomes verified, and a "password changed" email is sent.

**Independent Test**: Request a reset for a verified account, open the email, set a new password;
the old password fails and the new one works.

### Tests for User Story 4 ⚠️

- [ ] T070 [P] [US4] Extend tests/unit/email-templates.test.ts for `passwordReset` (link path starts with `/{locale}/reset-password/`, "1 hour" expiry text) and `passwordChanged` (link path is `/{locale}/forgot-password`, contains no token), both locales, `dir`, non-empty subject, escaped name
- [ ] T071 [P] [US4] E2E tests in tests/e2e/password-reset.spec.ts: same neutral confirmation for a known and an unknown email, and an email only for the known one (US4-1, FR-023); reset email in the request page's language with 1 h expiry (US4-2); mismatched passwords show "The passwords do not match." with fields cleared (FR-025); valid reset shows "Password changed" + login link (US4-3); old password rejected, new one works, a second context logged in before the reset is logged out after reload (US4-4, FR-026); same link again and an older link after requesting a newer one show the invalid-link panel with a link to request a new one (US4-5, FR-024); a link whose `verifications.expires_at` has been set to the past through the `db` helper shows the invalid-link panel and cannot change the password (FR-024, SC-006); reset on an unverified account makes it able to log in (US4-6); "password changed" email arrives in the reset page's language with a forgot-password link and no token (US4-7); a second request within 60 s shows `resendTooSoon` with seconds; a request for an existing account at `send-fail.test` shows `emailSendFailed` with a retry; a logged-in user can open and complete a reset link

### Implementation for User Story 4

- [ ] T072 [P] [US4] Add messages to messages/en.json and messages/ar.json: `auth.forgotPassword` (`title`, `description`, `heading`, `intro`, `submit` "Send reset link", `pending`, `sentHeading`, `sentBody` "If an account exists for {email}, we've sent a link", `backToLogin`), `auth.resetPassword` (`title`, `description`, `heading`, `submit` "Change password", `pending`, `changedHeading`, `changedBody`, `logIn`, `invalidHeading`, `requestNew`), `emails.passwordReset` (`subject`, `intro` "Choose a new password", `button`, `expiry` "This link expires in {hours, plural, …}", `ignore`), `emails.passwordChanged` (`subject`, `intro` "Your password was just changed", `notYou` "If this wasn't you, reset your password now using the link below.", `button`)
- [ ] T073 [P] [US4] Create src/lib/email/templates/password-reset.ts `buildPasswordResetEmail({ locale, name, url })`
- [ ] T074 [P] [US4] Create src/lib/email/templates/password-changed.ts `buildPasswordChangedEmail({ locale, name })` linking to `buildEmailLink(locale, "/forgot-password")` and never to a token
- [ ] T075 [US4] In src/lib/auth/auth.ts add `emailAndPassword.sendResetPassword({ user, token })`: delete the user's other `reset-password:*` rows in `verifications` except the current token (**verify on install** the identifier format, research R7), build `/{locale}/reset-password/{token}` with `getEmailLocale(user.locale)`, send, then `recordEmailSent("RESET_EMAIL", email)`; on failure `markEmailSendFailed()` and log. Add `emailAndPassword.onPasswordReset({ user })`: set `emailVerified = true` if not already, send the password-changed email (log but never rethrow a send failure), log `reset completed` (FR-024, FR-026)
- [ ] T076 [US4] Create src/app/[locale]/(auth)/forgot-password/actions.ts `requestPasswordResetAction(locale, prevState, formData)`: validate with `emailOnlySchema`; `checkEmailSend("RESET_EMAIL", email)` for **every** address and return `resendTooSoon` + `retryAfterSeconds` when blocked; call `auth.api.requestPasswordReset({ body: { email, redirectTo: "/" } })` inside `runWithEmailLocale`; return `emailSendFailed` if `didEmailSendFail()`, else the same neutral `{ status: "success" }` whether or not an account exists; log `reset requested` (FR-023, FR-024, FR-035)
- [ ] T077 [US4] Create src/components/auth/forgot-password-form.tsx (`"use client"`): Email field (`dir="ltr"`), `FormAlert` for `resendTooSoon` (with a live countdown, button re-enabled at 0), `emailSendFailed` and `unexpected`; on success the neutral `AuthPanel`; "Back to log in" link
- [ ] T078 [US4] Create src/app/[locale]/(auth)/forgot-password/page.tsx: `resolveLocale`, `redirectIfLoggedIn(locale)`, `buildPageMetadata({ href: "/forgot-password", noIndex: true })`, render `ForgotPasswordForm`
- [ ] T079 [US4] Create src/app/[locale]/(auth)/reset-password/[token]/actions.ts `resetPasswordAction(locale, token, prevState, formData)`: parse the token with `tokenSchema` and the fields with `resetPasswordSchema`; call `auth.api.resetPassword({ body: { token, newPassword } })` inside `runWithEmailLocale(locale, …)` (re-checks the token server side); map an invalid/expired token error to `linkInvalid`, others to `unexpected`; on success `{ status: "success" }`
- [ ] T080 [US4] Create src/components/auth/reset-password-form.tsx (`"use client"`): New password and Confirm new password (`PasswordField`, `autocomplete="new-password"`, rules hint "At least 8 characters"); field errors including `passwordsDoNotMatch`; `linkInvalid` swaps to the invalid-link panel with a link to `/forgot-password`; success shows "Password changed" `AuthPanel` with a login link
- [ ] T081 [US4] Create src/app/[locale]/(auth)/reset-password/[token]/page.tsx: `resolveLocale`, await `params.token` and parse it with `tokenSchema`; if parsing fails or there is no unexpired `reset-password:{token}` row, render the invalid-link panel (status 200); otherwise render `ResetPasswordForm` bound to the token; `buildPageMetadata({ href: "/reset-password/" + token, noIndex: true, noReferrer: true })`; logged-in users are allowed (spec edge case)
- [ ] T082 [US4] Make tests T070–T071 pass

**Checkpoint**: Password reset works independently; US1–US3 still pass.

---

## Phase 7: User Story 5 - Resend the verification email (Priority: P3)

**Goal**: Prove the resend rules end to end: only the newest link works, requests are limited to
one per 60 seconds, and responses never reveal whether an address has an account. The resend
action and form are built in US1 (T047, T048) and wired into the login page in US2 (T059), because
US1-6 and US2-4 need them; this phase adds the dedicated tests and closes any gaps they find.

**Independent Test**: Sign up, don't verify, resend; the new link verifies and the first one shows
"Link not valid".

### Tests for User Story 5 ⚠️

- [ ] T083 [P] [US5] E2E tests in tests/e2e/resend-verification.spec.ts: resend from the check-your-email panel after waiting 60 s (or after moving the user's `VERIFICATION_EMAIL` throttle event back 60 s with the `db` helper) sends a new email; the first link then shows the invalid panel and the newest verifies (US5-1, FR-008); an immediate second request shows "Please wait {n} seconds…", the countdown reaches 0 and re-enables the button, and no email is written (US5-2); resend for an unknown address and for a verified address shows the same neutral confirmation and writes no email (US5-3, FR-035); resend works from the login `emailNotVerified` alert, from the expired/invalid verify page, and from the sign-up `emailTaken` alert for an unverified account (FR-007, FR-010)

### Implementation for User Story 5

- [ ] T084 [US5] Make tests T083 pass, fixing any gaps in src/app/[locale]/(auth)/resend-verification-actions.ts, src/components/auth/resend-verification-form.tsx or the places that use it

**Checkpoint**: All user stories are independently functional.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Language/RTL coverage, docs, and the full quality gate

- [ ] T085 [P] E2E tests in tests/e2e/auth-i18n.spec.ts: every auth page (signup, login, forgot-password, reset-password/{token}, verify-email/{token}) in both locales has the correct `lang`/`dir` and no horizontal scroll at 320, 768 and 1280px (SC-008); sign-up, forgot-password and reset-password can each be completed using only the keyboard (SC-008, contracts/ui-auth.md); Arabic sign-up sends an Arabic RTL email with a `/ar/verify-email/` link (FR-031, FR-033); switching language on `/en/reset-password/{token}` keeps the token and the form still works (spec edge case); rendered Arabic auth pages contain none of the English UI words ("Log in", "Password", "Email", "Create account") (SC-005); Arabic and mixed-script names display in the account menu and emails
- [ ] T086 [P] Add a comment in src/proxy.ts stating that the session cookie passes through untouched and that the `NEXT_LOCALE` filter only drops cookies with that exact name (contracts/routes.md "Cookies"); confirm the matcher still excludes `/api`
- [ ] T087 [P] Review every log call in src/lib/auth/** and src/app/[locale]/(auth)/** against research R15: events `sign-up`, `verification sent`, `verified`, `login success`, `login failure`, `throttled`, `reset requested`, `reset completed`, `email failure`; no passwords, tokens or full emails; and check that every Server Action has its `try`/`catch` (ground rules)
- [ ] T088 [P] Update CLAUDE.md: project overview (accounts now exist), new folders (`prisma/`, `src/lib/auth/`, `src/lib/email/`, `src/components/auth/`), the `(auth)` route group, `/api/auth` allowlist, new commands (`docker compose up -d db`, `npm run db:migrate`), env vars, the e2e outbox and the `send-fail.test` test domain
- [ ] T089 Run `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e` (with the db container running); fix every failure, including the existing guard tests (messages parity, no physical direction classes, no-literal lint)
- [ ] T090 Walk through quickstart.md "Manual walkthrough" steps 1–19 with `EMAIL_TRANSPORT=log` and fix any mismatch

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none; T005 needs T001.
- **Foundational (Phase 2)**: needs Setup. Blocks every story.
  - T008 needs T005 + T007; T009 needs T008; T017 needs T009 + T012; T022 needs T009, T018, T019; T024–T025 need T022; T029–T030 need T028.
  - T010–T016, T018–T020, T023, T026–T027, T029–T036, T038–T039 are parallel within the phase once their inputs exist.
- **US1 (Phase 3)**: needs Foundational.
- **US2 (Phase 4)**: needs Foundational and US1's `ResendVerificationForm` (T048) for the `emailNotVerified` alert; its tests use US1's `signUpAndVerify` helper.
- **US3 (Phase 5)**: needs US2 (the account menu and login).
- **US4 (Phase 6)**: needs Foundational; its tests log in, so practically after US2.
- **US5 (Phase 7)**: needs US1 (resend action, form, panels) and US2 (login alert).
- **Polish (Phase 8)**: after the desired stories are done.

### User Story Dependencies

```text
Setup → Foundational ─▶ US1 ─▶ US2 ─▶ US3
                         │      │
                         │      └────▶ US4 (tests need login)
                         └──────┴────▶ US5 (tests only)
```

### Within Each User Story

- Tests first, confirmed failing.
- Messages and templates → `auth.ts` callbacks → actions → client forms → pages → make tests pass.
- `src/lib/auth/auth.ts` is edited by T022, T045 and T075 in sequence; never in parallel.
- messages/en.json and messages/ar.json are touched by many tasks; tasks marked [P] that edit them
  must be merged carefully, or done one after another if working in one tree.

### Parallel Opportunities

- Setup: T002, T003, T004.
- Foundational: T010–T016 (pure modules and their tests), T018–T020, T023, T026–T027, T029–T036, T038–T039.
- Per story: the test tasks and the message/template tasks marked [P].
- Across stories: once US1 is done, US2 and US4 implementation can proceed in parallel.

---

## Parallel Example: Foundational

```bash
Task: "Create src/lib/auth/schemas.ts"               # T010
Task: "Create src/lib/auth/safe-return-path.ts"      # T011
Task: "Create src/lib/auth/throttle.ts"              # T012
Task: "Unit tests in tests/unit/throttle.test.ts"    # T016
Task: "Create src/app/[locale]/error.tsx"            # T029
Task: "Create src/components/auth/form-field.tsx"    # T031
Task: "Create src/components/auth/submit-button.tsx" # T034
```

## Parallel Example: User Story 1

```bash
Task: "Unit tests in tests/unit/verify-token.test.ts"                      # T040
Task: "Verification template tests in tests/unit/email-templates.test.ts"  # T041
Task: "E2E tests in tests/e2e/sign-up.spec.ts"                             # T042
Task: "Create src/lib/email/templates/verification.ts"                     # T044
```

## Parallel Example: User Story 4

```bash
Task: "Create src/lib/email/templates/password-reset.ts"   # T073
Task: "Create src/lib/email/templates/password-changed.ts" # T074
Task: "E2E tests in tests/e2e/password-reset.spec.ts"      # T071
```

---

## Implementation Strategy

### MVP First (US1 → US2 → US3, all P1)

1. Phase 1: Setup.
2. Phase 2: Foundational (blocks everything).
3. Phase 3: US1. **Stop and validate**: sign up, verify, and replace an expired link, in both languages.
4. Phase 4: US2. **Stop and validate**: log in, header menu, throttling, unverified-login resend.
5. Phase 5: US3. **Stop and validate**: log out, back button, two browsers. This is the shippable MVP
   (the spec marks all three as P1, and login is unsafe without logout). It already includes the
   resend path that US1-6 and US2-4 require.

### Incremental Delivery

1. Setup + Foundational → foundation ready.
2. + US1 → accounts exist, verify, and can request a new link.
3. + US2 + US3 → MVP: sign up, log in, log out.
4. + US4 → self-service password reset.
5. + US5 → resend rules proven end to end.
6. Polish → full RTL/i18n e2e, docs, quality gate, then merge.

---

## Notes

- [P] = different files, no dependency on an unfinished task.
- Every "verify on install" item (T005, T022, T045, T046, T075) must be resolved against the
  installed package and the outcome recorded in a code comment; each has a fallback in research.md.
- Commit after each task or logical group with Conventional Commits (`feat:`, `test:`, `chore:`…).
- Do not build anything out of scope: Google login, profile editing, roles, "remember me", protected
  pages, or account-menu links beyond name, email and "Log out".

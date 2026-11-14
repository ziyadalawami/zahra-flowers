# Research: User Authentication

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-14

This is the first feature that stores data and sends email. The constitution already fixes
PostgreSQL + Prisma, Zod, and "an established auth library, chosen by the first plan that needs
it". This document picks that library and the email service, and records how each spec rule maps
onto them. Items marked **Verify on install** must be confirmed against the installed package
version during the first implementation task. Each has a fallback that keeps the spec behaviour.

---

## R1. Auth library: Better Auth

- **Decision**: Use **Better Auth** (latest stable 1.x, pinned exactly at install) with its
  email-and-password authenticator, email verification, the Prisma adapter, and the `nextCookies`
  plugin (it lets Server Actions set the session cookie).
- **Rationale**:
  - The Next.js 16 auth guide (`node_modules/next/dist/docs/01-app/02-guides/authentication.md`)
    recommends an auth library and lists Better Auth.
  - It has everything the spec needs: sign-up/sign-in, `requireEmailVerification`,
    `sendVerificationEmail`, `sendResetPassword`, `onPasswordReset`,
    `revokeSessionsOnPasswordReset`, configurable token and session lifetimes, and the password
    length limits.
  - It hashes passwords and manages sessions itself (constitution VI: no custom hashing or
    sessions).
  - Its data lives in our own PostgreSQL database through Prisma (constitution: Prisma for all
    database access).
  - It's self-hosted and free, so there's no per-user vendor cost and the customer data stays
    in the store's own database.
- **Alternatives considered**:
  - **Auth.js (NextAuth)**: its credentials provider deliberately leaves out sign-up, email
    verification, and password reset, so we would build those ourselves.
  - **Hosted providers (Clerk, Auth0, Supabase Auth, WorkOS)**: Arabic and right-to-left support
    in their hosted UIs and emails is uneven, the customer data lives outside our database, and
    the cost grows with users.
  - **Lucia**: no longer maintained as a library.
  - **Custom**: forbidden by constitution VI.

## R2. How the app calls Better Auth: Server Actions only, small HTTP surface

- **Decision**:
  - Every form (sign up, log in, forgot password, reset password, resend verification) submits
    to a **Server Action**. The action validates the input with Zod, applies our throttling (R6),
    and then calls `auth.api.*` on the server.
  - The `/api/auth/[...all]` route handler exposes **only** `GET /api/auth/get-session` and
    `POST /api/auth/sign-out`. Every other path returns 404.
- **Rationale**:
  - Constitution II requires server-side Zod validation of every input.
  - If Better Auth's own sign-in and sign-up endpoints were reachable over HTTP, a client could
    skip our throttling and our "email already used" check.
  - The allowlist keeps those checks the only way in.
  - Server Actions also know the page's locale, which the emails need (R5).
- **Alternatives considered**: calling Better Auth's HTTP endpoints from the browser with its
  client SDK. That is less code, but the validation and throttling would then live in Better Auth
  hooks that are harder to test.

## R3. Header account menu without making every page dynamic

- **Decision**: The header's account area becomes a Client Component (`HeaderAccount`).
  - It reads the session with Better Auth's React client `useSession()`, which calls
    `GET /api/auth/get-session`.
  - While the session is loading, it shows an invisible placeholder the same size as the login
    link, so the header doesn't shift.
  - It then shows either the login link or the account menu.
  - Pages stay statically rendered, as in feature 001.
- **Rationale**:
  - Reading cookies in the `[locale]` layout would make every page dynamic, losing the static
    rendering and the < 1 s language switch from feature 001 (SC-002).
  - The Next.js guide warns against session checks in layouts, because layouts don't re-render
    on navigation.
  - Only the header needs the session, and no page in this feature is protected.
- **Freshness**:
  - The login action calls `refetch()` before it navigates.
  - Logout uses the client's `signOut()`, which updates the store.
  - The component refetches on window focus (the library default) and on `pageshow` with
    `persisted` (back/forward cache), so going **back** after logging out never shows a logged-in
    header (US3 scenario 2).
- **Alternatives considered**:
  - A server-rendered header with dynamic pages: simpler, but gives up static rendering
    everywhere for one menu.
  - Enabling `cacheComponents` and streaming the menu behind `<Suspense>` (the Next.js
    "auth with Cache Components" guide): a site-wide caching change that belongs in its own
    feature.
  - Better Auth's signed `cookieCache`, to skip the database on `get-session`: not needed at this
    scale, and it would leave a revoked session looking logged in for the cache lifetime.
    Revisit if session lookups become a load issue.

## R4. Email: Resend over its HTTP API, plain HTML templates, swappable transport

- **Decision**:
  - Send email through `sendEmail()` in `src/lib/email/`, with three transports chosen by
    `EMAIL_TRANSPORT`:
    - `resend` (production): `POST https://api.resend.com/emails` with `fetch`, no SDK.
    - `log` (local dev): prints the email, including the link, to the server console.
    - `file` (e2e): writes one JSON file per email to `.outbox/`, which the tests read.
  - Only `resend` is allowed when `VERCEL_ENV=production`; the env check (R11) enforces this.
- **Templates**:
  - Plain TypeScript functions build the subject, the HTML, and a text version.
  - All text comes from the `emails.*` namespace of `messages/{en,ar}.json`, through next-intl's
    `createTranslator`.
  - The HTML sets `lang` and `dir` on the root element and escapes every interpolated value
    (the user's name).
- **Rationale**:
  - Resend works well on Vercel and needs only an API key and a verified sending domain.
  - Calling its REST API directly avoids a runtime dependency.
  - Three short transactional emails don't justify React Email (two or more packages).
  - A file outbox lets e2e tests follow real links without a mail server.
- **Alternatives considered**:
  - SMTP with `nodemailer`: an extra dependency, and SMTP from serverless functions is slow and
    often blocked.
  - Postmark or SES: equally capable; Resend has the simplest setup. The transport interface
    keeps switching cheap.
  - React Email: nicer authoring, but extra dependencies.
- **Deliverability (SC-002)**: production needs a verified sending domain (SPF + DKIM records)
  in Resend. This is a deployment prerequisite, listed in [quickstart.md](./quickstart.md).

## R5. Email language

- **Decision**:
  - Each Server Action runs its `auth.api.*` call inside an `AsyncLocalStorage` context that holds
    the page's locale (`runWithEmailLocale(locale, fn)`, `src/lib/auth/email-context.ts`).
  - Better Auth's email callbacks run inside that call, so they read the locale from the context.
    The fallback is `user.locale`, then `en`.
  - The sign-up action also stores the locale on the new user (`User.locale`), so the verification
    email after sign-up uses the sign-up language (FR-031).
- **Rationale**: the callbacks only receive the user, a URL, and a token, so the context is the
  cleanest way to get the request's language to them. `AsyncLocalStorage` is built into Node, so
  this adds no dependency.
- **Alternatives considered**:
  - Always using `user.locale`: breaks FR-031 for reset and resend requests made in the other
    language.
  - Encoding the locale in the callback URL and parsing it back: fragile.

## R6. Throttling: device and email limits in one table

- **Decision**: Add one Prisma model, `AuthThrottleEvent`, and a pure decision module,
  `src/lib/auth/throttle.ts`.
  - **Login (FR-015)**: before calling `signInEmail`, count `login_failure` events.
    - Refuse if the device has ≥ 5 in the last 15 minutes, or the email has ≥ 20 in the last hour.
    - Either block lasts until 15 minutes after the newest counted failure, and the refusal
      says when that is, in whole minutes (exact rule in
      [data-model.md](./data-model.md#throttle-rules)).
    - Only "wrong email or password" results are recorded as failures. A correct password on an
      unverified account is not a failure.
  - **Email sends (FR-010, FR-024)**: before sending a verification or reset email, check the
    `verification_email` or `reset_email` events for the **email key**. Refuse if one is less
    than 60 seconds old, and say how many seconds to wait. The check runs whether or not an
    account exists, so the wait message reveals nothing (FR-035).
  - **Device** means the client IP: the first `x-forwarded-for` entry, which Vercel sets and
    overwrites, so clients can't spoof it.
  - Emails and IPs are stored only as HMAC-SHA-256 hashes, keyed with `BETTER_AUTH_SECRET`, so
    the table holds no readable personal data about non-customers.
  - Events older than 24 hours are deleted whenever a new event is written.
- **Rationale**:
  - Better Auth's built-in rate limiter keys requests by IP and path, not by email.
  - On Vercel, its default in-memory storage isn't shared between function instances.
  - The limits are business rules, so they belong in plain, unit-tested functions
    (constitution IV pattern).
- **Alternatives considered**:
  - Better Auth `rateLimit` with database storage: gives the per-IP limit only.
  - Redis or Upstash: a new service for one table's worth of data.
- **Known limitation**: customers behind one shared IP (an office NAT) share the device limit.
  That's acceptable: 5 failures in 15 minutes from one network is rare, and the block is short.
- **E2E tests**: each test sets a random `X-Forwarded-For` through Playwright `extraHTTPHeaders`,
  so the tests' failed logins don't block one another.

## R7. Link tokens in the path, and "only the newest link works"

- **Decision**:
  - Email links point to our own localized pages, with the token as a path segment:
    `/{locale}/verify-email/{token}` and `/{locale}/reset-password/{token}`.
  - Each page passes the token to `auth.api.verifyEmail` or `auth.api.resetPassword`.
- **Why the path**: the existing language switch keeps the pathname but drops the query string,
  so a path token survives a language switch (spec edge case) without changing the switch.
- **Referrer**: token pages set `referrer: "no-referrer"`, so the token never leaks to other
  sites.
- **Reset links (FR-024)**:
  - Better Auth stores reset tokens in its `Verification` table, keyed `reset-password:{token}`,
    and deletes them when used (single use).
  - Inside `sendResetPassword`, we delete the user's other `reset-password:*` rows, so only the
    newest link works.
  - **Verify on install**: the identifier format.
- **Verification links (FR-008)**:
  - Better Auth 1.x signs verification tokens as JWTs (with `email` and `iat`) instead of storing
    them, so an old token can't be revoked by deleting a row.
  - We record `User.emailVerificationSentAt` in `sendVerificationEmail`, using a timestamp
    captured **before** the email is sent, so a slow provider can't make the newest link look old.
  - Before calling `verifyEmail`, the page first checks the token's HS256 signature with
    `BETTER_AUTH_SECRET` (Node `crypto`, no new dependency). Only a correctly signed token is
    decoded further, so a forged token can't reveal whether an address has a verified account
    (FR-035).
  - It then rejects the token as invalid when `iat` is more than 5 seconds older than
    `emailVerificationSentAt`.
  - The 60-second resend limit guarantees an older token is at least 60 seconds older.
  - Single use: after verification, the same link shows "already verified" (spec edge case).
  - **Verify on install**: the signing algorithm and secret (expected HS256 with
    `BETTER_AUTH_SECRET`). If the installed version stores verification tokens in the
    `Verification` table instead, use the same delete-older-rows approach as reset.
- **Lifetimes**: `emailVerification.expiresIn = 24 h` and `resetPasswordTokenExpiresIn = 1 h`.
- **Rationale**: the link opens a page that is translated, shows the right error state
  (expired, invalid, or already verified), and can offer to resend. Better Auth's own
  `/api/auth/verify-email` redirect can only append an error code.
- **Alternatives considered**:
  - Query-string tokens with a language switch that keeps the query: needs `useSearchParams` in
    the shared header, which turns static pages client-rendered under a Suspense boundary.
  - Our own token table for verification: duplicates library logic.

## R8. Sessions

- **Decision**:
  - `session.expiresIn = 30 days`.
  - Session refresh disabled (`session.disableSessionRefresh: true`; **verify on install**,
    fallback `updateAge = expiresIn`), so using the site never extends a session (FR-017, Q3).
  - The cookie is HttpOnly, Secure in production, and SameSite=Lax (library defaults).
  - `emailAndPassword.revokeSessionsOnPasswordReset: true` (FR-026).
  - `emailAndPassword.autoSignIn: false`, so sign-up doesn't log in.
  - `emailVerification.autoSignInAfterVerification: false` (FR-009, Q2).
  - `emailVerification.sendOnSignIn: false`: we offer an explicit resend instead of emailing on
    every login attempt.
- **Rationale**: these map one-to-one to the spec and the clarifications.

## R9. Sign-up "email already used" and login error mapping

- **Decision**:
  - **Sign up**: the action normalizes the email, then looks it up with Prisma **before** calling
    `signUpEmail`.
    - If the email exists, it returns `emailTaken`, with `unverified: true` when the account isn't
      verified, so the UI can offer a resend (FR-007).
    - A unique constraint on `User.email` handles the double-submit race: the second insert fails
      and is mapped to `emailTaken`.
  - **Login**: Better Auth's error codes map to our errors:
    - `INVALID_EMAIL_OR_PASSWORD` → `invalidCredentials`, and records a failure.
    - `EMAIL_NOT_VERIFIED` → `emailNotVerified`.
    - Anything else → `unexpected`, which is logged.
- **Verify on install**:
  - Better Auth checks the password **before** the verification status, so `emailNotVerified`
    is only returned for a correct password (FR-014). An e2e test asserts this.
  - Some Better Auth versions answer a duplicate sign-up with a fake success, to prevent
    discovering which emails have accounts. Our lookup runs first, so the spec's explicit
    "already used" message (FR-007) doesn't depend on that behaviour.

## R10. Validation and normalization (Zod)

- **Decision**: Zod schemas live in `src/lib/auth/schemas.ts`. TypeScript types come from them
  through `z.infer`, and the Server Actions validate with them.
  - **Name**: `trim`, 1–100 characters (FR-002).
  - **Email**: `trim`, lowercase, valid format (FR-003).
  - **Password**: 8–128 characters, not trimmed (FR-004). Better Auth's `minPasswordLength` and
    `maxPasswordLength` are set to the same values.
  - **Reset**: `confirmPassword` must equal `password` (FR-025).
  - **Locale**: one of `routing.locales`.
  - **Return path**: checked by `safeReturnPath()` (R12).
- Field errors are returned as translation keys (`auth.errors.*`), never as Zod's English text.
- The browser gets `required`, `type="email"`, and `minLength`/`maxLength` attributes for quick
  feedback. The server stays authoritative.

## R11. Configuration and secrets

- **Decision**: add the following environment variables, validated at startup by a Zod schema in
  `src/lib/env.ts`.

  | Variable | Purpose |
  |----------|---------|
  | `DATABASE_URL` | PostgreSQL connection |
  | `BETTER_AUTH_SECRET` | ≥ 32 random bytes; signs tokens, keys the throttle hashes |
  | `BETTER_AUTH_URL` | Public site origin; email links are built from it |
  | `EMAIL_TRANSPORT` | `resend` \| `log` \| `file` |
  | `EMAIL_FROM` | Sender address, e.g. `Flower Store <hello@…>` |
  | `RESEND_API_KEY` | Required when `EMAIL_TRANSPORT=resend` |

- `.env.example` lists all of them with placeholder values (constitution VI).
- Missing or invalid values fail fast with a clear message at server start, not at the first
  email.

## R12. Return to the previous page after login

- **Decision**:
  - The header login link adds `?next=<current path>`; `HeaderAccount` already reads the path.
  - The login action passes `next` through `safeReturnPath()`, which accepts only same-site paths:
    - The path must start with `/en/` or `/ar/`, or be exactly `/en` or `/ar`.
    - It must not contain `//`, a backslash, or a scheme.
    - It must not point to an auth page.
    - Anything else becomes `/{locale}` (FR-016).
  - A logged-in user opening `/login`, `/signup` or `/forgot-password` is redirected to
    `/{locale}` (FR-018). Those pages are rendered per request.
- **Known limitation**: the language switch keeps the path but not `?next=`. After a switch on
  the login page, a successful login goes to Home. That's acceptable; the spec only requires
  links in emails to survive a switch.
- **Rationale**: an unchecked return URL would be an open redirect (constitution VI).

## R13. Database hosting and migrations

- **Decision**:
  - **Production**: PostgreSQL from Neon, through the Vercel Marketplace.
  - **Local and e2e**: Postgres 17 from a committed `docker-compose.yml`.
  - **ORM**: Prisma (latest major) with the PostgreSQL driver adapter (`@prisma/adapter-pg`) and
    a `prisma.config.ts`. **Verify on install**: whether the installed major version requires the
    adapter.
  - The Better Auth tables (`user`, `session`, `account`, `verification`) are generated into
    `prisma/schema.prisma` by the Better Auth CLI once. After that, the schema is edited by hand
    (snake_case through `@@map`/`@map`) and changed only through committed migrations.
  - On Vercel, `prisma migrate deploy` runs before `next build`.
- **Alternatives considered**: Supabase Postgres (fine, but Neon is integrated with Vercel);
  SQLite for local work (it would differ from production).

## R14. Testing strategy

- **Unit (Vitest)**, plain functions in `src/lib/auth/` and `src/lib/email/`:
  - The throttle decision: thresholds, windows, and the retry-after value.
  - `safeReturnPath()`: an open-redirect test list.
  - The Zod schemas: name, email and password limits, and normalization.
  - The verification-token "is newest" check.
  - The email templates: both locales render, `dir` is correct, the name is escaped, the link is
    present, and every key exists.
- **E2E (Playwright)**, against a real Postgres database with `EMAIL_TRANSPORT=file`:
  - One spec per user story, plus throttling and language.
  - Tests read the newest email for an address from `.outbox/`.
  - Each test uses a unique email address and a random `X-Forwarded-For`, so tests stay
    independent without database resets.
- The existing guard tests (message parity, physical-direction classes, no-literal lint) cover
  the new UI automatically.

## R15. Logging

- **Decision**: auth events are logged as one-line JSON with an event name and an outcome:
  - sign-up, verification sent, verified, login success, login failure, throttled, reset
    requested, reset completed, email failure.
- Logs never contain passwords, tokens, or full email addresses. They use the user id, or the
  email's HMAC key.
- They go to `console`, which Vercel collects. No new service.
- **Rationale**: an unusual rise in throttled or failed logins is the first sign of a
  password-guessing attack.

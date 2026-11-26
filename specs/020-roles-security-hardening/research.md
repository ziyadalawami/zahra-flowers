# Research: Roles and Security Hardening

Spec: [spec.md](./spec.md). Each decision cites the requirements it serves. Facts about the current
code were checked on `main` at `1514a16` (2026-11-26).

## Current state (what already exists)

| Area | Today | Gap |
|------|-------|-----|
| Admin pages | All 18 `admin/**/page.tsx` call `requireAdmin` (12-hour rule, `access-rules.ts`). `admin-access.spec.ts` opens every page as guest and customer. | No test fails when a new page forgets the call. |
| Admin actions | All 11 exported actions in 7 `admin/**/actions.ts` files call `authorizeAdminAction`. | No test checks this, and no e2e test sends an admin action directly as a customer. |
| Role | `users.isAdmin`, `input: false` in Better Auth, changed only by `scripts/admin-role.ts`. No `cookieCache`, so every request reads the session and user from the database. | Nothing guards against someone enabling `cookieCache` later (role change would lag). |
| Ownership | Order, address, wishlist, review and cart stores take the user from the session (`readOrderForOwner`, etc.). `/media/reviews` shows hidden photos to the author or `isAdmin`. | Never audited as a whole. `/media/reviews` checks `isAdmin` without the 12-hour rule. |
| Login limits | 5 per device / 15 min, 20 per email / 1 h (`throttle.ts`). | — |
| Sign-up | No limit. | FR-015. |
| Reset / resend | One email per address per 60 s. | No per-device limit (FR-016, FR-017). |
| Coupons | 10 failures per customer / 15 min (`coupon_attempt_failures`). Message says "in a few minutes". | No device limit (FR-018); message gives no minutes (FR-019). |
| Input checks | Zod in every action seen; shop/search params parsed by `shop-query`. | No written list; never audited as a whole (FR-028). |
| Body size | `serverActions.bodySizeLimit: "11mb"` applies to **every** action. | FR-026: a cart or login post may be 11 MB. |
| Cookies | Better Auth: `HttpOnly`, `SameSite=Lax`, `Secure` + `__Secure-` prefix when `BETTER_AUTH_URL` is `https://`. Guest cart: `HttpOnly`, `Lax`, `Secure` when `NODE_ENV=production`, 32-byte random token, hashed in the database. | Two different "secure" rules; nothing stops a production `http://` base URL. |
| Cross-site posts | Next.js compares `Origin` with `Host` for Server Actions; Better Auth checks `trustedOrigins` on `POST sign-out`. | Not tested (FR-032). |
| Headers | None set; `X-Powered-By: Next.js` sent. | FR-034. |
| Auth forms | `use-auth-action.ts` binds the locale with `.bind()`: a no-JavaScript post suspends React's server renderer forever and pins a CPU core. | FR-036. |

## R1 — Admin entry list enforced by a source scan plus a replay test

**Decision**:
1. A unit test (`tests/unit/admin-entries.test.ts`) walks `src/app/[locale]/admin/`:
   - every `page.tsx` must call `requireAdmin(` before any other `await` in its default export;
   - every `"use server"` file there must call `authorizeAdminAction(` as the first `await` in each
     exported function.
   - the set of found pages and actions must equal the list in
     [contracts/admin-entries.md](./contracts/admin-entries.md), kept as `ADMIN_ENTRIES` in the test.
   A new admin page or action fails the test until it has the check and is added to the list
   (FR-008, SC-001).
2. An e2e test (`admin-actions-replay.spec.ts`) logs in as an admin, opens each admin form with
   JavaScript off, captures the form's fields (including Next's hidden action id), then replays the
   same POST as a guest and as a customer. Each replay is refused and the database is unchanged
   (FR-006, US1-3).

**Rationale**: The scan catches forgetting at review time without running the app; the replay
proves the server refuses the real request, not only that a function name appears in the file.

**Alternatives**: A wrapper (`adminAction(fn)`) that every action must use — cleaner, but it changes
all 11 actions and their `useActionState` types for no extra safety over the scan. An ESLint rule —
more machinery than a 60-line test.

## R2 — Customer ownership: audit, one rule, one two-customer test

**Decision**: Every customer entry point is listed in
[contracts/input-entry-points.md](./contracts/input-entry-points.md) with its owner check. The rule
is: the user comes only from `getSession()`; stores query with `where: { id, userId }` (or the
owner relation) and return `null` for both "missing" and "someone else's", so callers cannot tell
them apart (FR-009, FR-010). A new e2e test (`ownership.spec.ts`) creates customers A and B and,
as A, uses B's order number, address id, review id and product slugs in every page, action and data
route; it asserts the "not found" response and B's unchanged rows (SC-002).

Fix found during research: `/media/reviews/[file]` lets any session with `isAdmin` see hidden
photos regardless of login age. It will use `adminAccess(...) === "ok"` (FR-007, FR-030).

**Alternatives**: Row-level security in PostgreSQL — strong but a large change across every store,
and Prisma connects with one role; out of proportion for this feature.

## R3 — Rate limits reuse the existing event table, with sliding windows

**Decision**:
- `AuthThrottleKind` gains `SIGN_UP_REQUEST`, `RESET_REQUEST` and `VERIFICATION_REQUEST`. Each
  row stores the device key and the submitted email's key (the column is required; the hash holds
  no readable data, FR-021).
- `coupon_attempt_failures` gains a nullable `device_key` with an index on
  `(device_key, created_at)`; old rows keep `NULL` and simply don't count toward the device limit.
- One pure helper in `throttle.ts`, `decideWindowLimit({ recent, limit, windowMs, now })`: `recent`
  holds the newest `limit` event times inside the window, newest first. Refused when
  `recent.length >= limit`; the wait is until the oldest of them leaves the window. Used for
  sign-up (5 / 1 h), reset and resend requests (5 / 15 min), and both coupon limits (10 per
  customer and 30 per device / 15 min). The existing login and password-change rules (fixed
  15-minute block after the newest failure) stay as they are (FR-014).
- What counts: a sign-up, reset or resend request that passes input validation, recorded **before**
  the account lookup or email, so the count never depends on whether the address has an account
  (FR-019). Refused requests are not recorded, so a blocked device's wait doesn't keep growing. A
  coupon attempt counts only when it fails, as today.
- Order of checks for reset and resend: device limit and per-address limit are both checked; the
  longer wait wins. Waits up to 60 s use the existing seconds message (`resendTooSoon`); longer
  waits use a minutes message. Both messages appear for every address, so neither reveals an
  account.
- The coupon `tooManyAttempts` message gains the minutes (`{minutes, plural, …}` with
  `{minutes, number, latn}`) in both languages.
- Cleanup: the existing `deleteExpiredEvents` (older than 24 h) runs after every insert; coupon
  rows are already pruned per customer, and now also by age for device-only reads.

**Rationale**: The table, hashing and cleanup are already tested and work across instances and
restarts (FR-020). Sliding windows match the spec's "until fewer than N fall within the window".

**Alternatives**: An in-memory or Redis limiter — memory fails across Vercel instances; Redis
adds a service and a dependency. Better Auth's built-in rate limiter — it only covers its HTTP
routes, which this app doesn't use for these forms.

## R4 — Device identity

**Decision**: Keep `getClientIp` (first `x-forwarded-for` entry, which Vercel overwrites) and
`deviceKey` (HMAC). A missing address becomes `"unknown"` and shares one key (spec edge case).
E2E tests keep sending their own `X-Forwarded-For`.

## R5 — Input review method

**Decision**: [contracts/input-entry-points.md](./contracts/input-entry-points.md) lists all 39
Server Actions, 8 route handlers and the pages that read search params or dynamic segments, with
columns for accepted shape, schema, who may use it, owner check and limit. During implementation
each row is verified against the code and marked; every gap is fixed in this feature (FR-028).
Extra-field tampering (price, total, userId, isAdmin, status) is tested on the money and role
paths: checkout, cart, coupon, profile, sign-up (FR-023, US4-2).

**Rationale**: Next's own audit guide asks the same questions per `"use server"` file (validate
arguments, re-authorize, check ownership, filter return values). A table is reviewable by a person;
tests cover the paths where tampering costs money or grants access.

## R6 — Request size per entry point

**Decision**: `src/proxy.ts` refuses a `POST` to a page path whose `Content-Length` exceeds its
limit, with `413`, before Next parses it:
- `/{locale}/admin/products/**` and `/{locale}/reviews/**`: 11 MB (the photo uploads);
- every other page path: 1 MB (Next's default for actions).
`bodySizeLimit` stays `11mb` as the global ceiling (it also catches chunked bodies with no length).
API routes are excluded from the matcher already and keep their own handling (webhook reads the raw
body; others are GET). (FR-026)

**Alternatives**: Lowering the global limit — would break photo uploads, since Next has one limit
for all actions.

## R7 — Browser protections (clarified: basic only)

**Decision**: `next.config.ts` adds `poweredByHeader: false` and, for `/:path*`:
- `X-Frame-Options: DENY` and `Content-Security-Policy: frame-ancestors 'none'` (framing only,
  not a script policy);
- `X-Content-Type-Options: nosniff`;
- `Strict-Transport-Security: max-age=63072000; includeSubDomains` (browsers ignore it over
  plain `http://`, so local development is unaffected);
- `Referrer-Policy: strict-origin-when-cross-origin`.
Card payments redirect to the provider's page and are never framed, so `DENY` is safe. A strict
script/style content security policy is out of scope (clarification 2026-11-26). (FR-034)

## R8 — One secure-cookie rule

**Decision**: `src/lib/env.ts` derives `SECURE_COOKIES = BETTER_AUTH_URL.startsWith("https://")`
and refuses to start when `VERCEL_ENV=production` and the URL is not `https://`. Better Auth gets
`advanced.useSecureCookies: SECURE_COOKIES` (explicit instead of inferred), and
`guestCookieOptions()` uses the same value instead of `NODE_ENV`. A unit test asserts both cookie
option sets have `httpOnly: true`, `sameSite: "lax"`, `path: "/"` and `secure === SECURE_COOKIES`,
and that the auth config has no `session.cookieCache` (so a role change applies on the next request,
FR-003). (FR-029, FR-033)

**Rationale**: Production behaviour is unchanged (the live URL is `https://`), but the rule is now
one value, checked at start-up and covered by a test.

## R9 — Cross-site posts

**Decision**: No new code: Next.js aborts Server Actions whose `Origin` doesn't match the host, and
Better Auth checks `trustedOrigins` on sign-out. `allowedOrigins` stays unset. A new e2e test posts
a captured cart form and the sign-out route with `Origin: https://evil.example` and asserts nothing
changed and the session still works (FR-032, SC-007).

## R10 — Auth forms without `.bind()`

**Decision**: The five auth actions change to `(previous, formData)` and read the locale from a
hidden `locale` field with `parseActionLocale(formData.get("locale"))`, the pattern every other
form already uses. `useAuthAction` passes the action straight to `useActionState`; each auth form
renders `<input type="hidden" name="locale" value={locale} />`. A unit test scans `src/components/`
and `src/app/` for `.bind(` on any imported Server Action and fails (FR-036).

E2E: `auth-no-js.spec.ts` submits each of the five forms 20 times with JavaScript off and asserts
every response arrives within the normal timeout with the expected page (SC-009). Idle CPU after the
run is checked by hand in the quickstart (no reliable automated CPU probe on Windows and Vercel).

## R11 — Logging

**Decision**: Reuse each feature's `log.ts`. Refusals log reason keys:
`admin.refused.{login|home|reauth}`, `owner.notFound` with the record kind, and
`throttle.{signUp|reset|resend|couponDevice}` with the device key. No emails or names (FR-035).

## R12 — Accepted residual risks

- The sign-up page still says "email already used" (002 FR-035); the 5-per-hour device limit
  bounds how many addresses can be checked.
- A reset or resend request answers `emailSendFailed` only when an account exists and the email
  provider fails; this needs a provider outage and is left as is.
- The fake payment gateway accepts any session id, but `payment-env.ts` already refuses
  `PAYMENT_PROVIDER=fake` when `VERCEL_ENV=production`.

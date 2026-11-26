# Implementation Plan: Roles and Security Hardening

**Branch**: `020-roles-security-hardening` | **Date**: 2026-11-26 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/020-roles-security-hardening/spec.md`

## Summary

Make the store's existing protections complete, consistent and enforced by tests, and close the
gaps found in research ([research.md](./research.md), "Current state"):

- **Admin role**: keep `users.isAdmin` and its two scripts. A source-scan unit test keeps a fixed
  list of the 18 admin pages and 11 admin actions and fails when one lacks `requireAdmin` /
  `authorizeAdminAction` or isn't listed; an e2e test replays every admin form as a guest and a
  customer (R1). The hidden-review-photo route uses the 12-hour admin rule (R2).
- **Own data only**: a written audit of every customer entry point and one two-customer e2e test
  that uses B's identifiers as A everywhere (R2).
- **Rate limits**: new device limits for sign-up (5/h), reset and resend requests (5/15 min) and
  coupons (30/15 min), on the existing hashed event tables with one pure sliding-window helper;
  the coupon message gains the minutes (R3).
- **Input checks**: a 39-action / 8-route / page-params review table, fixed where it finds gaps, a
  tampering e2e test on money and role paths, and per-path request-size limits in `proxy.ts` (R5,
  R6).
- **Sessions, cookies, headers**: one `SECURE_COOKIES` rule for both cookies (production must be
  `https://`), tests that pin cookie flags and the absence of a session cookie cache, basic
  browser-protection headers, no `X-Powered-By`, and a cross-origin replay test (R7–R9).
- **Auth forms without JavaScript**: the five auth actions take the locale from a hidden field
  instead of `.bind()`, with a scan test that forbids bound Server Actions (R10).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Next.js 16.4.6 (`next.config.ts` `headers()` and `poweredByHeader`,
`src/proxy.ts`, Server Actions' built-in origin check), Better Auth 1.7.23 (`advanced.useSecureCookies`,
`trustedOrigins`), Prisma 7.10, Zod 4, next-intl ^4.15.1. **No new dependencies.**

**Storage**: PostgreSQL 17. **One migration**: three `AuthThrottleKind` values and a nullable
`coupon_attempt_failures.device_key` with an index ([data-model.md](./data-model.md)).

**Testing**:
- **Vitest** (new): `admin-entries.test.ts`, `no-bound-actions.test.ts`, `cookie-settings.test.ts`.
  Extended: `throttle.test.ts` (`decideWindowLimit`, longest wait), `coupon-rules.test.ts` (device
  limit, wait), `messages-parity`, `message-formatting`.
- **Playwright** (new): `admin-actions-replay.spec.ts`, `ownership.spec.ts`, `rate-limits.spec.ts`,
  `tampering.spec.ts`, `http-security.spec.ts`, `auth-no-js.spec.ts`. Existing auth, coupon and
  admin specs adjusted only where the auth form markup (hidden `locale`) or the coupon message
  changes.

**Target Platform**: Vercel (Node runtime), modern browsers, phones first.

**Project Type**: Web application (single Next.js project).

**Performance Goals**: Each limit check adds at most two indexed reads per request on forms that are
already database-bound; the proxy size check reads only a header. No change to static pages.

**Constraints**:
- Every form keeps working without JavaScript; no `loading.tsx` added.
- Limit records hold only HMAC keys and are deleted within 24 hours (FR-021).
- No page reveals whether an email has an account beyond the existing sign-up message (002 FR-035).
- Refusal messages translated in both files, Arabic with all six plural forms and `latn` digits.
- Logs carry ids, device keys and reason keys only.
- Pages or actions that read customers' orders keep calling `sweepOverduePayments` first.

**Scale/Scope**: 1 migration; ~12 source files changed (5 auth actions, 5 auth forms + hook,
`throttle.ts`/`throttle-store.ts`, coupon rules/store, `env.ts`, `auth.ts`, `guest-token.ts`,
`proxy.ts`, `next.config.ts`, `/media/reviews` route); 3 new unit tests, 6 new e2e specs; 2–4
message keys per language; fixes from the audit as found.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, RTL | New and changed refusal messages in `en` and `ar` (six Arabic plural forms, `{minutes, number, latn}`); no new UI beyond existing error slots. | Pass |
| II. Type safety, server validation | This feature audits it: every action, route and search param listed with its Zod schema; server-owned values never read from requests; tampering tests on money and role paths. | Pass |
| III. Mobile-first, clear UX | Refusals reuse each form's translated error area with the wait in minutes; auth forms keep working without JavaScript and no longer hang the server. | Pass |
| IV. Tested commerce logic | Limit decisions are pure (`decideWindowLimit`, coupon device rule) with unit tests; coupon and checkout tampering covered by e2e. | Pass |
| V. Built only when needed | No new roles, 2FA, role page, or script policy (spec out of scope, clarification); no new tables. | Pass |
| VI. Secure by default | The feature's subject: server-side authorization on every admin and customer entry point, Better Auth cookies made explicit, parameterized Prisma only, secrets unchanged. | Pass |
| VII. Garden design, content rules | No visual changes or imagery. | Pass |
| VIII. Single currency, integers | No money logic changed; tampering tests confirm prices come only from the server. | Pass |

**Post-design re-check (after Phase 1)**: Pass. Notes, not violations: the admin and bound-action
rules are enforced by source-scanning unit tests (like the existing `no-direct-formatting` and
`no-physical-direction-classes` tests); the request-size check lives in `proxy.ts`, which already
wraps every page request. No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/020-roles-security-hardening/
├── spec.md
├── plan.md                      # this file
├── research.md                  # current state, R1–R12
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── admin-entries.md         # 18 pages, 11 actions, replay test
│   ├── rate-limits.md           # order of checks, actions, messages, tests
│   ├── http-security.md         # cookies, sessions, headers, request size, auth forms
│   └── input-entry-points.md    # the review table (FR-028)
├── checklists/
│   └── requirements.md
└── tasks.md                     # /speckit-tasks (not created here)
```

### Source Code (repository root)

```text
prisma/schema.prisma                         # AuthThrottleKind + 3 values; CouponAttemptFailure.deviceKey
prisma/migrations/<timestamp>_security_limits/

src/lib/env.ts                               # SECURE_COOKIES; production BETTER_AUTH_URL must be https
src/lib/auth/auth.ts                         # advanced.useSecureCookies
src/lib/auth/throttle.ts                     # decideWindowLimit, limits for sign-up/reset/resend
src/lib/auth/throttle-store.ts               # checkSignUp/checkResetRequest/checkResendRequest + record*
src/lib/auth/log.ts                          # reason keys
src/lib/cart/guest-token.ts                  # secure: SECURE_COOKIES
src/lib/coupons/coupon-rules.ts              # device limit, wait in seconds
src/lib/coupons/coupon-store.ts              # deviceKey on failures, device count, age prune
src/lib/admin/log.ts                         # admin refusal reason keys

src/app/[locale]/(auth)/login/actions.ts, signup/actions.ts, forgot-password/actions.ts,
  reset-password/[token]/actions.ts, resend-verification-actions.ts   # (previous, formData); limits
src/components/auth/use-auth-action.ts       # no bind
src/components/auth/{login,sign-up,forgot-password,reset-password,resend-verification}-form.tsx
                                             # hidden locale field
src/app/[locale]/checkout/actions.ts         # applyCouponAction passes device key, returns wait
src/components/checkout/…coupon form         # minutes in the message
src/app/media/reviews/[file]/route.ts        # adminAccess for hidden photos
src/proxy.ts                                 # POST Content-Length limits per path
next.config.ts                               # headers(), poweredByHeader: false
(+ any fixes the input/ownership audit finds)

messages/en.json, messages/ar.json           # checkout.coupon.errors.tooManyAttempts (minutes)

tests/unit/admin-entries.test.ts, no-bound-actions.test.ts, cookie-settings.test.ts      # new
tests/unit/throttle.test.ts, coupon-rules.test.ts                                        # extended
tests/e2e/admin-actions-replay.spec.ts, ownership.spec.ts, rate-limits.spec.ts,
  tampering.spec.ts, http-security.spec.ts, auth-no-js.spec.ts                           # new
tests/e2e/helpers/                           # form-capture-and-replay helper
```

**Structure Decision**: One Next.js project; changes stay in the feature folders that own them
(`src/lib/auth`, `src/lib/coupons`, `src/lib/admin`, `src/lib/cart`), with cross-cutting request
rules in `proxy.ts` and `next.config.ts`. When implemented, CLAUDE.md gets: spec 020 in the
overview table; under Architecture, the device limits next to Auth, `SECURE_COOKIES` and the
headers, the request-size rule in the proxy bullet, and the auth forms removed from the `.bind()`
warning; and the two new scan tests under Don't.

## Complexity Tracking

No constitution violations to justify.

---

description: "Task list for 020 Roles and Security Hardening"
---

# Tasks: Roles and Security Hardening

**Input**: Design documents from `specs/020-roles-security-hardening/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included. The spec requires automated tests (FR-008, SC-001–SC-009), and constitution IV
requires them for limit logic.

**Organization**: Tasks are grouped by user story so each story can be built and checked on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US5)
- Paths are from the repository root

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm a green baseline and add the one test helper three stories share.

- [X] T001 Run `npm run typecheck`, `npm run lint` and `npm run test` on the branch and note any failure that already exists on `main` at the top of `specs/020-roles-security-hardening/tasks.md` (Notes section), so later failures can be told apart
- [X] T002 [P] Create the form capture-and-replay helper in `tests/e2e/helpers/replay.ts`: `captureForm(page, form: Locator)` returns `{ url, fields: [name, value][] }` read from the rendered form (hidden fields such as Next's `$ACTION_ID_…` and `locale` included; open the page in a context with `javaScriptEnabled: false`); `replayForm(request: APIRequestContext, captured, { overrides?, extra?, headers? })` sends the same multipart POST to `captured.url` with fields replaced or added, and returns the response without following redirects. Document both in a header comment citing research R1

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Remove `.bind()` from the auth forms (FR-036, research R10). It comes first because
US3 changes the same five action files; doing it once here avoids editing them twice.
ko
**⚠️ CRITICAL**: Finish before US3. US1, US2, US4 and US5 don't depend on it.

- [X] T003 Change the five auth actions to the signature `(previous: ActionState, formData: FormData)` and read the locale with `parseActionLocale(formData.get("locale"))`, keeping `withNonce` and all other behaviour, in `src/app/[locale]/(auth)/login/actions.ts`, `src/app/[locale]/(auth)/signup/actions.ts`, `src/app/[locale]/(auth)/forgot-password/actions.ts`, `src/app/[locale]/(auth)/reset-password/[token]/actions.ts` and `src/app/[locale]/(auth)/resend-verification-actions.ts`; update each doc comment to say the locale comes in a hidden field, never through `.bind()`
- [X] T004 Update `src/components/auth/use-auth-action.ts` to pass the action straight to `useActionState` (no `useMemo`/`bind`, new `AuthAction` type `(previous, formData)`), returning the locale as well; render `<input type="hidden" name="locale" value={locale} />` in `src/components/auth/login-form.tsx`, `sign-up-form.tsx`, `forgot-password-form.tsx`, `reset-password-form.tsx` and `resend-verification-form.tsx` (depends on T003)
- [X] T005 [P] Create `tests/unit/no-bound-actions.test.ts`: scan every `.ts`/`.tsx` file under `src/` and fail on any `.bind(` call whose receiver is imported from a file that starts with `"use server"` (resolve `@/` imports to `src/`); report file and line. Cite FR-036 and research R10
- [X] T006 Create `tests/e2e/auth-no-js.spec.ts` (SC-009): in a context with `javaScriptEnabled: false` and its own `X-Forwarded-For`, submit each of the login (wrong password), sign-up, forgot-password, reset-password (invalid token page form or a real token from the outbox) and resend-verification forms 20 times; each response must arrive within the default timeout and show either the form's normal result or its translated "try again" message (a limit answer is a normal answer) (depends on T004)
- [X] T007 Run `npx playwright test tests/e2e/login.spec.ts tests/e2e/password-reset.spec.ts tests/e2e/resend-verification.spec.ts tests/e2e/auth-i18n.spec.ts tests/e2e/logout.spec.ts` and fix any selector or flow broken by the hidden `locale` field (depends on T004)

**Checkpoint**: Auth forms work without JavaScript without leaving the server busy; no bound Server Actions remain.

---

## Phase 3: User Story 1 - Only admins can use the admin panel (Priority: P1) 🎯 MVP

**Goal**: Every admin page and action refuses guests, customers and admins with a login older than
12 hours, on the server, and a test fails when a new admin entry forgets the check.

**Independent Test**: `npx vitest run tests/unit/admin-entries.test.ts` and
`npx playwright test tests/e2e/admin-actions-replay.spec.ts tests/e2e/admin-access.spec.ts` pass; adding an admin page without `requireAdmin` makes the unit test fail.

### Tests for User Story 1

- [X] T008 [P] [US1] Create `tests/unit/admin-entries.test.ts` per `contracts/admin-entries.md`: hold `ADMIN_ENTRIES` (the 18 page files and the 11 actions by file and export name); walk `src/app/[locale]/admin/`; assert the found pages and `"use server"` exports equal the list; assert each page's default export has `requireAdmin(` as its first `await`, and each exported action has `authorizeAdminAction(` as its first `await` (simple text scan of the function body is enough). Cite FR-008, SC-001
- [X] T009 [P] [US1] Create `tests/e2e/admin-actions-replay.spec.ts` using `tests/e2e/helpers/replay.ts`: for each of the 11 admin actions, capture its form as an admin with JavaScript off, then replay it (a) with no session and (b) with a fresh customer's session; expect a redirect to `/login` or the forbidden response, and assert the target row is unchanged through the database helper in `tests/e2e/helpers/admin.ts`. Run in the `catalog-mutating` project where the action edits products or delivery settings (US1-3)
- [X] T010 [P] [US1] Extend `tests/e2e/admin-access.spec.ts` with: an admin whose session `createdAt` is set 13 hours back is sent to log in again from a page and from an admin action replay (US1-4); a customer granted admin in the database mid-session reaches the panel on the next page without logging out, and loses it on the next page after revoking (US1-5, FR-003)

### Implementation for User Story 1

- [X] T011 [US1] In `src/app/media/reviews/[file]/route.ts`, serve a hidden review photo to an admin only when `adminAccess({ session, now: new Date() }) === "ok"` from `src/lib/admin/access-rules.ts` (the author rule is unchanged); add a case to `tests/e2e/admin-actions-replay.spec.ts` or the reviews e2e spec showing a 13-hour-old admin login gets 404 for a hidden photo (FR-007, research R2)
- [X] T012 [US1] Log admin refusals with reason keys `admin.refused.login`, `admin.refused.home`, `admin.refused.reauth` (ids and paths only, no emails or names) in `src/lib/admin/access.ts` through `src/lib/admin/log.ts` (FR-035, research R11)
- [X] T013 [US1] Fix any admin page or action that T008–T010 show failing, in the file the test names

**Checkpoint**: Admin protection is complete and guarded by tests.

---

## Phase 4: User Story 2 - Customers see and change only their own data (Priority: P1)

**Goal**: No page, action or data route shows or changes another customer's orders, addresses,
wishlist, reviews or cart; "someone else's" looks exactly like "missing".

**Independent Test**: `npx playwright test tests/e2e/ownership.spec.ts` passes, and every
customer row in `contracts/input-entry-points.md` has its Owner check verified.

### Tests for User Story 2

- [X] T014 [P] [US2] Create `tests/e2e/ownership.spec.ts` (SC-002): set up customers A and B (helpers in `tests/e2e/helpers/users.ts`, `orders.ts`, `account.ts`, `reviews.ts`, `wishlist.ts`), each with an order, a saved address, a wishlist item and a review; as A: open `/en/orders/{B's number}` and compare with a made-up number (same status and heading); replay A's cancel, retry-payment and switch-to-cash forms with B's order number; open and replay edit/delete/set-default with B's address id; replay review delete with B's review id; call `GET /api/reviews/status` for B's product; check `/api/wishlist` returns only A's items; as a guest, open each customer page (redirect to login) and call each customer data route (no customer data); with two guest contexts, confirm one guest's `cart_token` value can't read or change the other's cart. After each step assert B's rows are unchanged (US2-1…US2-7)
- [X] T015 [P] [US2] In `tests/e2e/ownership.spec.ts`, add a check that a product page with B's approved review shows only the display name the reviews feature already shows, never B's email or order details, including in the JSON-LD (FR-012)

### Implementation for User Story 2

- [X] T016 [US2] Verify the **Who** and **Owner** columns for every customer row (account, cart, checkout, orders, reviews, wishlist actions; `/api/cart`, `/api/wishlist`, `/api/reviews/status`, `/media/reviews`; the customer pages) in `specs/020-roles-security-hardening/contracts/input-entry-points.md` by reading each handler and its store; the user must come only from the session and stores must query with the user id so "missing" and "someone else's" return the same `null`. Write `✓` or the gap in **Verified**
- [X] T017 [US2] Fix every ownership gap T016 or T014 finds, in the action, route or `*-store.ts` file concerned, keeping the same response for "missing" and "someone else's" (FR-010)
- [X] T018 [US2] Log refused ownership lookups in actions as `owner.notFound` with the record kind and the session user id (no other details) in `src/lib/checkout/log.ts` (orders), the account log module and `src/lib/reviews/log.ts` (FR-035)

**Checkpoint**: Customer data is private on every entry point, proven by the two-customer test.

---

## Phase 5: User Story 3 - Repeated attempts are slowed down (Priority: P2)

**Goal**: Device limits on sign-up, reset and resend requests and coupon codes, on top of the
existing login and coupon limits, with translated "try again in N minutes" messages that never reveal an account.

**Independent Test**: `npx vitest run tests/unit/throttle.test.ts tests/unit/coupon-rules.test.ts` and `npx playwright test tests/e2e/rate-limits.spec.ts tests/e2e/coupons-limits.spec.ts` pass.

**Depends on**: Phase 2 (same action files).

### Tests for User Story 3

- [X] T019 [P] [US3] Extend `tests/unit/throttle.test.ts` for `decideWindowLimit`: allowed at `limit − 1` events; refused at `limit` with `retryAfterSeconds` = seconds until the oldest of the newest `limit` events leaves the window (minimum 1); allowed again just after; events outside the window ignored; plus a `longestWait` helper picking the larger of two refusals (contracts/rate-limits.md)
- [X] T020 [P] [US3] Extend `tests/unit/coupon-rules.test.ts`: customer limit `10` and device limit `30` in `15` minutes, each refusing at the limit with a wait in seconds; the longer wait wins when both refuse
- [X] T021 [P] [US3] Create `tests/e2e/rate-limits.spec.ts` (each test its own `X-Forwarded-For`): 5 sign-ups then the 6th refused with the minutes message and no new email in the outbox (`tests/e2e/helpers/outbox.ts`); 5 reset requests for 5 different addresses (some with no account) then the 6th refused, with text identical for an address with and without an account; the same for resend verification; 30 failed coupon codes spread over 3 customers on one device, then the next refused for any of them; repeat one refusal on `/ar/…` and check the Arabic text with Western digits (US3-2…US3-7)

### Implementation for User Story 3

- [X] T022 [US3] In `prisma/schema.prisma`, add `SIGN_UP_REQUEST`, `RESET_REQUEST` and `VERIFICATION_REQUEST` to `enum AuthThrottleKind` (with `///` comments citing FR-015–FR-017), and to `model CouponAttemptFailure` add `deviceKey String? @map("device_key")` ("nullable; `NULL` for rows written before this feature") and `@@index([deviceKey, createdAt])`; run `npx prisma migrate dev --name security_limits` and commit the generated `prisma/migrations/<timestamp>_security_limits/` (data-model.md)
- [X] T023 [P] [US3] In `src/lib/auth/throttle.ts`, add `SIGN_UP_DEVICE_LIMIT = 5` / `SIGN_UP_WINDOW_MS = 60 min`, `RESET_REQUEST_DEVICE_LIMIT = 5` / `RESET_REQUEST_WINDOW_MS = 15 min`, `RESEND_REQUEST_DEVICE_LIMIT = 5` / `RESEND_REQUEST_WINDOW_MS = 15 min`, the pure `decideWindowLimit({ recent, limit, windowMs, now })` (recent = newest `limit` event times inside the window, newest first) and `longestWait(...decisions)` (research R3)
- [X] T024 [P] [US3] In `src/lib/coupons/coupon-rules.ts`, add `MAX_COUPON_DEVICE_FAILURES = 30` and change `decideCouponAttempt` to take the customer's and the device's recent failure times and return `{ ok: true } | { ok: false; error: "tooManyAttempts"; retryAfterSeconds }` using `decideWindowLimit` (depends on T023)
- [X] T025 [US3] In `src/lib/auth/throttle-store.ts`, add `checkDeviceRequests(kind, ip)` for the three new kinds (reads the newest `limit` rows by `(kind, deviceKey)` inside the window and calls `decideWindowLimit`) and `recordDeviceRequest(kind, email, ip)` (stores `emailKey` and `deviceKey`, then `deleteExpiredEvents`) (depends on T022, T023)
- [X] T026 [US3] In `src/app/[locale]/(auth)/signup/actions.ts`, after Zod parsing: check `checkDeviceRequests("SIGN_UP_REQUEST", ip)` and refuse with `formError: "tooManyAttempts"` + `retryAfterSeconds` (no account, no email); otherwise `recordDeviceRequest` **before** the existing email lookup, per the order in `contracts/rate-limits.md` (depends on T025)
- [X] T027 [US3] In `src/app/[locale]/(auth)/forgot-password/actions.ts` and `src/app/[locale]/(auth)/resend-verification-actions.ts`, check both the device limit and the existing per-address limit, combine with `longestWait`, and refuse with `"resendTooSoon"` when the wait is ≤ 60 s or `"tooManyAttempts"` when longer (both with `retryAfterSeconds`); record the device request before calling Better Auth, for every address (FR-019) (depends on T025)
- [X] T028 [US3] In `src/lib/coupons/coupon-store.ts`, store `deviceKey` in `recordCouponFailure(userId, deviceKey, now)`, add the newest-failure-times reads by user and by device for the 15-minute window, and prune rows older than `COUPON_FAILURE_RETENTION_HOURS` by age as well as per customer; in `applyCouponAction` in `src/app/[locale]/checkout/actions.ts`, pass `deviceKey(getClientIp(await headers()))`, use the new `decideCouponAttempt`, and return `retryAfterSeconds` in the coupon state (`src/lib/coupons/action-state.ts`) (depends on T022, T024)
- [X] T029 [US3] Change `checkout.coupon.errors.tooManyAttempts` in `messages/en.json` to "Too many codes tried. Try again in {minutes, plural, one {{minutes, number, latn} minute} other {{minutes, number, latn} minutes}}." and in `messages/ar.json` to the Arabic equivalent with all six plural forms (`zero`, `one`, `two`, `few`, `many`, `other`) and `{minutes, number, latn}`; pass `minutes` (`Math.ceil(retryAfterSeconds / 60)`) in `src/components/checkout/coupon-form.tsx` (depends on T028)
- [X] T030 [US3] Log reached limits as `throttle.signUp`, `throttle.reset`, `throttle.resend` (with `deviceKey`) in `src/lib/auth/log.ts` callers, and `throttle.couponDevice` in the coupons log, never the email (FR-035)
- [X] T031 [US3] Update `tests/e2e/coupons-limits.spec.ts` for the new coupon message text and run it with `tests/e2e/coupons-failures.spec.ts` and `tests/e2e/coupons-no-js.spec.ts`

**Checkpoint**: All five limits work, are tested, and say how long to wait in both languages.

---

## Phase 6: User Story 4 - Every form and action checks its input on the server (Priority: P2)

**Goal**: Every input entry point is listed, checked on the server, and size-limited; tampered
input never changes data.

**Independent Test**: Every row in `contracts/input-entry-points.md` has **Verified** filled;
`npx vitest run tests/unit/request-size.test.ts` and `npx playwright test tests/e2e/tampering.spec.ts tests/e2e/input-checks.spec.ts` pass.

### Tests for User Story 4

- [X] T032 [P] [US4] Create `tests/e2e/tampering.spec.ts` with `tests/e2e/helpers/replay.ts`: replay checkout and cart forms with extra `priceMinor`, `totalMinor`, `deliveryFeeMinor`, `discountMinor`; address, review and cancel forms with `userId` set to another user; sign-up and profile forms with `isAdmin=true`, `role=admin`, `emailVerified=true`; the cancel form with `status`/`paymentStatus`. Expect the same result as without the field and no changed rows (the new account is not admin; order totals match `orderTotals`) (FR-023, US4-2, US1-6)
- [X] T033 [P] [US4] Create `tests/e2e/input-checks.spec.ts`: shop, category, occasion and product-reviews pages with malformed `sort`, `page`, price range, filters and a 1,000-character `q` load with status 200 and default options (FR-025); a checkout or address form with an over-long field returns the translated field error and keeps other values (US4-1); a 2 MB POST to `/en/cart` returns 413, and a 2 MB POST to `/en/admin/products/new` does not get 413 from the size check (FR-026)
- [X] T034 [P] [US4] Create `tests/unit/request-size.test.ts` for `maxBodyBytes(pathname)`: `/en/admin/products`, `/ar/admin/products/abc` and `/en/reviews/rose-bouquet` → 11 MB; `/en/cart`, `/ar/checkout`, `/en/admin/orders` → 1 MB; paths without a locale → 1 MB

### Implementation for User Story 4

- [X] T035 [US4] Create the pure `src/lib/request-size.ts` exporting `UPLOAD_BODY_LIMIT = 11 * 1024 * 1024`, `DEFAULT_BODY_LIMIT = 1024 * 1024` and `maxBodyBytes(pathname)` (uploads for `/{locale}/admin/products` and `/{locale}/reviews` and below); in `src/proxy.ts`, before the next-intl middleware, answer a `POST` whose `Content-Length` exceeds `maxBodyBytes(pathname)` with an empty `413` response; leave `serverActions.bodySizeLimit: "11mb"` in `next.config.ts` as the ceiling (research R6, contracts/http-security.md)
- [X] T036 [US4] Verify the **Schema / check** column and rules 1, 2 and 5 for every row (all 39 Server Actions, 8 route handlers and the page params) in `specs/020-roles-security-hardening/contracts/input-entry-points.md`: Zod (or a strict check) before use, string maximum lengths, unknown fields ignored, server-owned values never read from the request, translated errors. Write `✓` or the gap in **Verified**
- [X] T037 [US4] Fix every validation gap T036, T032 or T033 finds, in the action, route, page or schema file concerned, with translated messages added to both `messages/en.json` and `messages/ar.json`
- [X] T038 [US4] Confirm `/api/payments/webhook` refuses unsigned, wrongly signed and malformed bodies and ignores repeated event ids (existing tests in `tests/e2e/card-payments.spec.ts` or `tests/unit/payment-signal.test.ts`); add the missing case to the matching test if one isn't covered (FR-027, US4-5)

**Checkpoint**: The input review is complete, gaps are fixed, and request sizes are bounded per entry point.

---

## Phase 7: User Story 5 - Sessions and cookies are safe by default (Priority: P3)

**Goal**: One secure-cookie rule for the session and cart cookies, explicit Better Auth settings,
basic browser-protection headers, and tests for logout and cross-site posts.

**Independent Test**: `npx vitest run tests/unit/cookie-settings.test.ts` and `npx playwright test tests/e2e/http-security.spec.ts` pass on a production build.

### Tests for User Story 5

- [X] T039 [P] [US5] Create `tests/unit/cookie-settings.test.ts`: `isSecureOrigin` is true only for `https://` URLs; `productionUrlIssues` refuses an `http://` URL when `VERCEL_ENV=production` and accepts it otherwise; `guestCookieOptions()` has `httpOnly: true`, `sameSite: "lax"`, `path: "/"` and `secure` equal to `SECURE_COOKIES`; a source scan of `src/lib/auth/auth.ts` finds `useSecureCookies: SECURE_COOKIES` and no `cookieCache` (FR-003, FR-029, FR-033)
- [X] T040 [P] [US5] Create `tests/e2e/http-security.spec.ts`: the headers in `contracts/http-security.md` on `/en`, an unknown path and `/api/cart`, and no `X-Powered-By`; after login, the session cookie is `HttpOnly` and `SameSite=Lax`; after add-to-cart as a guest, `cart_token` is `HttpOnly` and `SameSite=Lax`; after logout, a request carrying the old session cookie value reads as a guest (`/api/auth/get-session` returns no user); replaying a captured add-to-cart form and `POST /api/auth/sign-out` with `Origin: https://evil.example` changes nothing and the session still works (US5-1, US5-2, US5-5, US5-6)

### Implementation for User Story 5

- [X] T041 [US5] Create the pure `src/lib/auth/cookie-policy.ts` with `isSecureOrigin(url)` and `productionUrlIssues({ url, vercelEnv })`; in `src/lib/env.ts`, add the issue "must start with https:// in production" for `BETTER_AUTH_URL` and export `SECURE_COOKIES = isSecureOrigin(env.BETTER_AUTH_URL)` (research R8)
- [X] T042 [US5] Set `advanced: { useSecureCookies: SECURE_COOKIES }` in `src/lib/auth/auth.ts`, and `secure: SECURE_COOKIES` instead of `NODE_ENV` in `guestCookieOptions()` in `src/lib/cart/guest-token.ts` (depends on T041)
- [X] T043 [US5] In `next.config.ts`, add `poweredByHeader: false` and an async `headers()` returning, for `source: "/:path*"`: `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `Referrer-Policy: strict-origin-when-cross-origin`, with a comment citing FR-034 and the clarification that no script policy is added (research R7)
- [X] T044 [P] [US5] Note in `.env.example` next to `BETTER_AUTH_URL` that production must use an `https://` address and that it decides the secure-cookie setting

**Checkpoint**: Cookie, session and header rules are explicit and tested.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T045 Check that no row in `specs/020-roles-security-hardening/contracts/input-entry-points.md` has an empty **Verified** cell and that `contracts/admin-entries.md` matches `ADMIN_ENTRIES` in `tests/unit/admin-entries.test.ts`
- [X] T046 [P] Update `CLAUDE.md`: add `020 roles-security-hardening` to the Project Overview table; under Architecture, add the device limits to Auth, `SECURE_COOKIES` and the response headers, the request-size check to the `src/proxy.ts` bullet, and remove "The auth forms still do this in `use-auth-action.ts`" from the `.bind()` warning; under Don't, mention the `admin-entries` and `no-bound-actions` tests
- [ ] T047 Run `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e`; fix failures that are not listed in T001's notes; stop any server left on port 3000
- [ ] T048 Walk through `specs/020-roles-security-hardening/quickstart.md` manual checks 1–7 in English and Arabic, including the no-JavaScript CPU check

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none.
- **Foundational (Phase 2)**: after Setup. Blocks **US3 only** (shared auth action files).
- **US1, US2, US4, US5**: after Setup (they use `replay.ts` from T002). Independent of each other.
- **US3**: after Phase 2.
- **Polish (Phase 8)**: after the stories you ship.

### User Story Dependencies

- **US1 (P1)**: none.
- **US2 (P1)**: none. Shares `input-entry-points.md` with US4 (different columns: Who/Owner vs Schema).
- **US3 (P2)**: Phase 2.
- **US4 (P2)**: none. T033's 413 case needs T035.
- **US5 (P3)**: none.

### Within Each Story

- Write the tests first and see them fail where a gap exists (e.g. T034 before T035, T019 before T023).
- Schema (T022) before stores (T025, T028); rules (T023, T024) before stores; stores before actions.

### Parallel Opportunities

- T002 alongside T001.
- T005 alongside T003–T004.
- US1, US2, US4 and US5 can run side by side after Phase 1.
- Inside stories: T008/T009/T010; T014/T015; T019/T020/T021 and T023 (then T024); T032/T033/T034; T039/T040 and T044.

---

## Parallel Example: User Story 3

```bash
# Tests together:
Task: "Extend tests/unit/throttle.test.ts for decideWindowLimit and longestWait"
Task: "Extend tests/unit/coupon-rules.test.ts for the device limit"
Task: "Create tests/e2e/rate-limits.spec.ts"

# Pure rules together (after the schema change T022 is underway):
Task: "decideWindowLimit and limits in src/lib/auth/throttle.ts"
Task: "Coupon device limit in src/lib/coupons/coupon-rules.ts"   # after T023
```

## Parallel Example: User Story 1

```bash
Task: "Create tests/unit/admin-entries.test.ts"
Task: "Create tests/e2e/admin-actions-replay.spec.ts"
Task: "Extend tests/e2e/admin-access.spec.ts for old logins and role changes"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 (T001–T002).
2. Phase 3 (US1): admin entry test, replay test, hidden-photo fix.
3. **Stop and check**: `admin-entries` and `admin-actions-replay` pass. Commit.

### Incremental Delivery

1. Setup → US1 (admin) → commit.
2. US2 (ownership) → commit.
3. Phase 2 (auth forms without `.bind()`) → commit; this fixes a real server-hang risk, so it is worth doing early even though it is listed as foundational for US3.
4. US3 (limits, one migration) → commit.
5. US4 (input review, request size) → commit.
6. US5 (cookies, headers) → commit.
7. Polish → full test run → merge.

Each step leaves the store working; stop at any checkpoint to check the story on its own.

---

## Notes
- 2026-11-26 implementation run: the new e2e files pass except `admin-actions-replay.spec.ts`,
  which has not run yet (the machine ran out of memory first). A near-full run passed 441 tests;
  its 10 failures were memory crashes (timeouts, "Target crashed", worker exit 0xC0000142), not
  assertions. T013, T017 and T037 found no code gaps beyond the fixes recorded in
  `contracts/input-entry-points.md`. A guest gets 404 on `/orders/{number}` (007 research), which
  the ownership test now expects. `admin-actions-replay.spec.ts` then passed (4/4) after fixing
  its form lookup and counting `photo_files` for the no-JavaScript upload. A second full run on
  2026-11-26 also ran out of memory: 177 failures, all worker exits 0xC0000142, timeouts or
  "Target crashed". Still open: T047 (a full run on a machine with enough free memory) and T048.


- T001 baseline (2026-11-26): typecheck and unit tests (1,094) pass. `npm run lint` had 15 errors, all in the vendored design-skill files under `.agents/skills/`; `.agents/**` and `.taste-skill/**` were added to the ESLint ignores, and lint is clean.
- [P] = different files and no dependency on an unfinished task.
- Run e2e specs that change products or delivery settings in the `catalog-mutating` project.
- Every e2e test uses fresh accounts and its own `X-Forwarded-For` (rate limits would otherwise collide).
- Commit after each phase with Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`).

---

description: "Task list for 023 offline form handling"
---

# Tasks: Offline Form Handling

**Input**: Design documents from `specs/023-offline-forms/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/ui.md, quickstart.md

**Tests**: Included. The spec's success criteria are checked by tests (SC-001, SC-004) and constitution
IV requires tested commerce logic (no double order or charge).

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)

---

## Phase 1: Setup

**Purpose**: confirm the one assumption the design rests on, and add the text.

- [X] T001 Confirm research R1/R3 in Chromium with a throwaway Playwright script in the session scratchpad (not in the repo): go offline on a product page, press Add to cart, and log the error `src/app/[locale]/error.tsx` receives (`instanceof TypeError`, `digest`, `message`); also drop the answer of an online action with `page.route` + `route.abort()` and log the same. If the shape differs from R3 ("a `TypeError` without a server `digest`"), update `specs/023-offline-forms/research.md` R3 and `data-model.md` before T003
- [X] T002 [P] Add the five keys from contracts/ui.md §5 to `messages/en.json` and `messages/ar.json` (`connection.formOffline`, `connection.notice`, `errorPage.connectionTitle`, `errorPage.connectionBody`, `errorPage.myOrders`), Arabic written in the site's Arabic voice, not word for word

---

## Phase 2: Foundational (blocking)

**Purpose**: the pure rules and the connection hook every story uses.

- [X] T003 [P] Create `src/lib/connection/connection-rules.ts` with `shouldHoldSubmit(online: boolean): boolean` (true exactly when `online` is false) and `isConnectionError(error: unknown, online: boolean): boolean` (true for a `TypeError` with no `digest` property, or for any error while `online` is false; false for any error with a `digest`), narrowing `unknown` without `any` (data-model.md "Pure rules")
- [X] T004 [P] Unit tests in `tests/unit/connection-rules.test.ts`: held only when offline; `TypeError` without digest → true; `TypeError` with digest → false; `Error` with digest while online → false; any error while offline → true; non-error values (`null`, a string) while online → false
- [X] T005 [P] Create `src/components/connection/use-online.ts`: `useOnline()` with `useSyncExternalStore`, subscribing to `window` `online`/`offline`, client snapshot `navigator.onLine`, server snapshot `true` (data-model.md "Browser-side state")

**Checkpoint**: rules tested; hook ready.

---

## Phase 3: User Story 1 - A form sent without a connection keeps the page and what was typed (P1) 🎯 MVP

**Goal**: while the device is offline no form sends; the page and every value stay; a message by the
button says why and goes away on the next real send.

**Independent Test**: fill a form, go offline, press its button → page and values kept, message shown;
back online, press again → sent, message gone (quickstart scenarios 1–4).

### Tests for User Story 1

- [X] T006 [P] [US1] Coverage guard `tests/unit/form-connection-message.test.ts`, modelled on `tests/unit/no-bound-actions.test.ts`: every `src/**/*.tsx` file containing `<form` must also contain `<FormConnectionMessage`; `src/components/style-guide/` is excepted. It fails until T011–T016 are done
- [X] T007 [P] [US1] E2E `tests/e2e/offline-forms.spec.ts`, US1 block (Chromium, `context.setOffline`): (a) product page, offline Add to cart → product heading still visible, `[data-slot="form-connection-message"]` shows `connection.formOffline`, header cart count unchanged; online, press again → added, message hidden; (b) checkout details with every field filled → offline Continue keeps every value and shows the message; online → `/checkout/review`; (c) admin product edit: offline Save keeps the values and chosen photo files; (d) `/ar` product page: Arabic message inside the form in its live region; (e) a review form keeps its chosen photo files after an offline press (built as `tests/e2e/offline-review-photos.spec.ts` in the `catalog-mutating` project, since it needs a fresh product; admin product photos upload on their own as they're chosen, so (c) checks typed values only). Each test uses fresh accounts and its own `X-Forwarded-For`, as the other specs do

### Implementation for User Story 1

- [X] T008 [US1] Create `src/components/connection/offline-submit-guard.tsx` (client, renders `null`): on mount, one `submit` listener on `window` with `{ capture: true }`; when `shouldHoldSubmit(navigator.onLine)`: `event.preventDefault()`, `event.stopPropagation()`, then `event.target.dispatchEvent(new CustomEvent("zahra:offline-submit"))`; removed on unmount (contracts/ui.md §1, research R2)
- [X] T009 [US1] Mount `<OfflineSubmitGuard />` once in `src/app/[locale]/layout.tsx` inside the providers
- [X] T010 [US1] Create `src/components/connection/form-connection-message.tsx` per contracts/ui.md §2: `data-slot="form-connection-message"`, a hidden `aria-live="polite"` region plus the visible `<p>` (see contracts/ui.md §2), `WifiOffIcon` at `strokeWidth={1.25}`, text `connection.formOffline`, destructive text colour, small, start-aligned, `hidden` and empty while not shown; finds its form with `closest("form")`, shows on `zahra:offline-submit`, hides on the form's next `submit`; optional `className`. Add a sample to `src/app/[locale]/style-guide/page.tsx` (shown state) and check `/en/style-guide` and `/ar/style-guide`
- [X] T011 [P] [US1] Add `<FormConnectionMessage />` right after the main button or button row in the cart and wishlist forms: `src/components/cart/add-to-cart-form.tsx`, `src/components/cart/cart-line-shell.tsx`, `src/components/cart/cart-notices.tsx`, `src/components/wishlist/wishlist-heart-form.tsx`, `src/components/wishlist/wishlist-item-actions.tsx`
- [X] T012 [P] [US1] Same for the checkout and payment forms: `src/components/checkout/checkout-details-form.tsx`, `src/components/checkout/coupon-form.tsx`, `src/components/checkout/place-order-form.tsx`, `src/components/checkout/saved-address-picker.tsx`, `src/components/orders/payment-forms.tsx`, `src/components/payments/fake-gateway-form.tsx`
- [X] T013 [P] [US1] Same for the account, order and review forms: `src/components/account/change-password-form.tsx`, `src/components/account/delete-address-form.tsx`, `src/components/account/saved-address-form.tsx`, `src/components/account/set-default-form.tsx`, `src/components/account/set-password-link-form.tsx`, `src/components/account/profile-form.tsx`, `src/components/orders/cancel-order-form.tsx`, `src/components/reviews/review-form.tsx`, `src/components/reviews/delete-review-form.tsx`
- [X] T014 [P] [US1] Same for the auth forms: `src/components/auth/login-form.tsx`, `src/components/auth/sign-up-form.tsx`, `src/components/auth/forgot-password-form.tsx`, `src/components/auth/reset-password-form.tsx`, `src/components/auth/resend-verification-form.tsx`, `src/components/auth/google-login-button.tsx`
- [X] T015 [P] [US1] Same for the admin forms: `src/components/admin/catalog-text-form.tsx`, `src/components/admin/coupon-enabled-form.tsx`, `src/components/admin/coupon-form.tsx`, `src/components/admin/delete-product-form.tsx`, `src/components/admin/delivery-settings-form.tsx`, `src/components/admin/mark-refunded-form.tsx`, `src/components/admin/moderation-form.tsx`, `src/components/admin/order-status-form.tsx`, `src/components/admin/product-form.tsx`, `src/components/admin/admin-product-table.tsx`
- [X] T016 [P] [US1] Same for the browsing forms: `src/components/layout/search-box.tsx`, `src/components/catalog/listing-sort.tsx`, `src/components/catalog/shop-filters.tsx` (research R7: their auto-applied changes stay like links)
- [X] T017 [US1] Run T006 and T007 until green; run `no-physical-direction-classes`, `no-bound-actions` and `messages-parity`

**Checkpoint**: US1 works on its own: every form held offline, values kept, message shown.

---

## Phase 4: User Story 2 - A lost answer never leads to a double order or charge (P1)

**Goal**: a connection that drops after sending shows "couldn't confirm, check My orders"; pressing
again never makes a second order or payment.

**Independent Test**: drop the answer of Place order, see the connection page, press Place order again,
one order exists (quickstart scenarios 5–6).

### Tests for User Story 2

- [X] T018 [P] [US2] E2E in `tests/e2e/offline-forms.spec.ts`, US2 block: (a) on `/checkout/review`, `page.route` the action `POST` (request header `next-action`) with `route.fetch()` then `route.abort("internetdisconnected")` → page shows `errorPage.connectionTitle` and a My orders link; go back to `/checkout/review`, press Place order → the existing order's page opens; the database has exactly one order for the account; (b) for a card order, drop the answer of the pay action → one open payment attempt; pay through the fake gateway → the order is paid once (`payment_attempts` and the order's payment status checked with the existing DB helpers)
- [X] T019 [P] [US2] E2E in the same file: a server error (not a connection failure) still shows today's `errorPage.title` (FR-012), e.g. by answering the action route with status 500

### Implementation for User Story 2

- [X] T020 [US2] In `src/app/[locale]/error.tsx`, when `isConnectionError(error, navigator.onLine)`: show `errorPage.connectionTitle` and `errorPage.connectionBody`, a "Try again" button calling `retry()` and a `Link` to `/orders` labelled `errorPage.myOrders`; add `kind: "connection"` to the existing log line (digest only, no personal data, FR-013); every other error keeps today's page
- [X] T021 [US2] Run T018 and T019 until green; run `tests/e2e/checkout.spec.ts` and `tests/e2e/card-payments.spec.ts --no-deps` to confirm nothing else changed

**Checkpoint**: US1 and US2 both work independently.

---

## Phase 5: User Story 3 - A slim notice while the device is offline (P2)

**Goal**: a translated notice at the top of every page while offline, gone when the connection
returns.

**Independent Test**: go offline on any page → notice; come back → gone, no reload (quickstart 7).

### Tests for User Story 3

- [X] T022 [P] [US3] E2E in `tests/e2e/offline-forms.spec.ts`, US3 block: on `/en` and `/ar`, `setOffline(true)` → `[data-slot="offline-notice"]` visible with `connection.notice`, read by its live region, and the header's bounding box starts below it (covers nothing); `setOffline(false)` → hidden without a reload

### Implementation for User Story 3

- [X] T023 [US3] Load the animate skill, then create `src/components/connection/offline-notice.tsx` per contracts/ui.md §4: `useOnline()`, renders nothing while online (and on the server), `data-slot="offline-notice"`, a hidden live region, `WifiOffIcon` at stroke 1.25, `connection.notice`, centred, `label-text`, muted surface with destructive text; entrance and exit in `src/app/globals.css` (150–200 ms fade and small drop, reduced motion keeps only the fade, per the motion rules in CLAUDE.md)
- [X] T024 [US3] Mount `<OfflineNotice />` in `src/app/[locale]/layout.tsx` above the site header, in the page flow
- [X] T025 [US3] Add a static notice sample to `src/app/[locale]/style-guide/page.tsx`; check `/en/style-guide` and `/ar/style-guide`
- [X] T026 [US3] Run T022 until green

**Checkpoint**: all three stories work.

---

## Phase 6: Polish & Cross-Cutting

- [X] T027 [P] `CLAUDE.md`: add `| 023 offline-forms | offline form guard, connection message, connection error page, offline notice |` to the spec table, and under Architecture → Forms and Server Actions a line: "While offline, `OfflineSubmitGuard` holds every submit; each form renders `FormConnectionMessage` (the coverage test enforces it)."
- [X] T028 Run `npm run typecheck`, `npm run lint`, and the unit tests `connection-rules`, `form-connection-message`, `messages-parity`, `no-physical-direction-classes`, `no-bound-actions`, `no-direct-formatting`, `admin-entries`
- [X] T029 Run the related E2E specs with `--no-deps`: `offline-forms`, `cart`, `checkout`, `wishlist`, `account-profile`, `login`, `admin-products`, `reviews`, and every `*-no-js.spec.ts` (no-JS forms must be unchanged)
- [ ] T030 Walk through quickstart.md "By hand" in `/en` and `/ar`, then ask the user to check in Zen before committing

---

## Changes after the user's review (2026-12-09)

- [X] T031 Offline notice: the space opens and closes smoothly (grid row 0fr → 1fr with the bar sliding in step, 200 ms `--ease-out`; `visibility` instead of `display`, which Zen couldn't delay); motion test in `tests/e2e/offline-forms.spec.ts`
- [X] T032 Offline notice moved into the sticky header (`src/components/layout/site-header.tsx`) so it stays in view; `--offline-notice-height` offsets the mobile menu, sticky columns, About note and scroll margin; phone menu test
- [X] T033 Per-form message replaced by one amber toast (`src/components/connection/offline-submit-toast.tsx`, `warning` variant in `src/components/ui/toast.tsx`), closing when the connection returns; `FormConnectionMessage` and its coverage test removed (T006, T010–T016 superseded); the notice uses the same amber

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none. T001 must finish before T003 (it may change the error rule).
- **Foundational (Phase 2)**: after Setup; blocks all stories.
- **US1 (Phase 3)**: after Phase 2. T008 → T009; T010 before T011–T016; T017 last.
- **US2 (Phase 4)**: after Phase 2; independent of US1 (the error page works without the guard).
- **US3 (Phase 5)**: after Phase 2 (uses `useOnline`); independent of US1 and US2.
- **Polish (Phase 6)**: after the stories you ship.

### Within Each Story

- Tests are written first and fail before the implementation (T006 fails until T011–T016).
- One commit per story once its checkpoint passes (Conventional Commits, `feat:`).

### Parallel Opportunities

- T002, T003, T004, T005 in parallel.
- T011–T016 in parallel (different files), after T010.
- US2 and US3 can run alongside US1 after Phase 2.

---

## Parallel Example: User Story 1

```text
After T010:
Task: "T011 FormConnectionMessage in the cart and wishlist forms"
Task: "T012 FormConnectionMessage in the checkout and payment forms"
Task: "T013 FormConnectionMessage in the account, order and review forms"
Task: "T014 FormConnectionMessage in the auth forms"
Task: "T015 FormConnectionMessage in the admin forms"
Task: "T016 FormConnectionMessage in the browsing forms"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 and 2.
2. Phase 3 (US1): the harm found today is gone.
3. Stop and check: quickstart 1–4, then the user checks in Zen.

### Incremental Delivery

1. US1 → commit.
2. US2 → commit (the connection page and the double-order proofs).
3. US3 → commit (the notice, after a look on `/style-guide`).
4. Polish → full unit and E2E suites before merging to main (CLAUDE.md).

---

## Notes

- 39 forms in 6 groups (T011–T016); the coverage test keeps future forms covered.
- No Server Action is wrapped or bound; no-JS forms are untouched (T029 proves it).
- Avoid: a timer on requests (Clarifications Q2), storing form values, offline caching.

# Tasks: Online Card Payments (Test Mode)

**Input**: Design documents from `specs/015-card-payments/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/payments.md](./contracts/payments.md), [contracts/ui.md](./contracts/ui.md), [quickstart.md](./quickstart.md)

**Tests**: included. Constitution IV requires automated tests for checkout, order creation and payment logic, and the plan lists unit and e2e suites.

**Organization**: tasks are grouped by user story (spec.md: US1 and US2 are P1, US3 and US4 are P2), so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on unfinished tasks)
- **[Story]**: the user story the task belongs to (US1–US4)

## Path Conventions

A single Next.js project: `src/`, `prisma/`, `messages/`, `tests/unit/`, `tests/e2e/` at the repository root.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: the dependency, environment and schedule every story needs.

- [ ] T001 Add the `stripe` Node SDK as an exact-pinned runtime dependency (`npm install --save-exact stripe`) and check that `package.json` lists it without `^` or `~` (research R1).
- [ ] T002 Extend `src/lib/env.ts` (contracts/payments.md "Environment"):
  - **Variables**: `PAYMENT_PROVIDER` (`stripe` | `fake`, required), `STRIPE_SECRET_KEY` (required with `stripe`; must start with `sk_test_` or `rk_test_`, message "must be a Stripe test key; live keys are not allowed"), `STRIPE_WEBHOOK_SECRET` (required with `stripe`, starts with `whsec_`), `PAYMENT_WEBHOOK_SECRET` (required with `fake`, at least 32 characters), `CRON_SECRET` (required when `VERCEL_ENV` is set, at least 32 characters).
  - **Refusals**: `fake` when `VERCEL_ENV=production`, and a three-decimal `STORE_CURRENCY` (BHD, JOD, KWD, OMR, TND) with `stripe` (R15).
  - **Exports**: `PaymentProvider` type.
- [ ] T003 [P] Add unit tests in `tests/unit/env-payments.test.ts` for every rule in T002: live key refused, test key accepted, missing secrets per provider, fake refused in production, three-decimal currency refused with stripe, cron secret required on Vercel. Follow the existing env test's pattern, which parses an object rather than `process.env`.
- [ ] T004 [P] Document the new variables in `.env.example` (offline `fake` values and the `stripe listen` hint from quickstart.md).
- [ ] T005 [P] Pass `PAYMENT_PROVIDER: "fake"`, a fixed 32+ character `PAYMENT_WEBHOOK_SECRET` and `CRON_SECRET` to the e2e web server's `env` in `playwright.config.ts`, and export the same constants from `tests/e2e/helpers/payments.ts` (new file) for the tests.
- [ ] T006 [P] Create `vercel.json` with `{ "crons": [{ "path": "/api/payments/expire", "schedule": "*/5 * * * *" }] }` (research R9). Note in `.env.example` that this schedule needs Vercel Pro; on Hobby the cron runs daily and the sweeps cover SC-005's weaker form.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: schema, pure rules, gateways and the webhook. Every story depends on these.

**⚠️ CRITICAL**: no user story work can begin until this phase is complete.

- [ ] T007 Update `prisma/schema.prisma` (data-model.md):
  - **Enums**: add `CARD` to `PaymentMethod` and `SYSTEM` to `StatusChangeActor`. Add the new enums `PaymentStatus` (`UNPAID`, `PAID`, `FAILED` → `payment_status`), `RefundState` (`NONE`, `NEEDED`, `REFUNDED` → `refund_state`), `PaymentAttemptStatus` (`OPEN`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `EXPIRED` → `payment_attempt_status`) and `PaymentProvider` (`STRIPE`, `FAKE` → `payment_provider`).
  - **`Order` fields**:
    - `paymentStatus PaymentStatus @default(UNPAID) @map("payment_status")`
    - `paidAt DateTime? @map("paid_at")`
    - `paymentReference String? @map("payment_reference")`
    - `paymentDeadline DateTime? @map("payment_deadline")`
    - `refundState RefundState @default(NONE) @map("refund_state")`
    - `refundedAt DateTime? @map("refunded_at")`
    - the relation `paymentAttempts PaymentAttempt[]`
    - `@@index([paymentStatus, placedAt(sort: Desc)])`
  - **`PaymentAttempt`** (`payment_attempts`): `id` cuid, `orderId` FK with `onDelete: Cascade`, `provider`, `sessionId String? @unique`, `sessionUrl String?`, `status @default(OPEN)`, `amountMinor Int`, `currency String`, `paymentIntentId String?`, `failureCode String?`, `createdAt`, `updatedAt`, `@@index([orderId, createdAt(sort: Desc)])`.
  - **`PaymentEvent`** (`payment_events`): `id String @id` (the provider event id), `provider`, `type`, `orderId String?` (no FK), `receivedAt @default(now())`.
  - Doc comments cite the research ids.
- [ ] T008 Create the migration `prisma/migrations/2026112313xxxx_card_payments/migration.sql` with `npx prisma migrate dev --create-only --name card_payments`, then append by hand:
  - **CHECKs**:
    - `orders_paid_at_matches`: `(payment_status = 'PAID') = (paid_at IS NOT NULL)`
    - `orders_deadline_card_only`: `payment_deadline IS NULL OR payment_method = 'CARD'`
    - `orders_refund_needs_payment`: `refund_state = 'NONE' OR payment_method = 'CARD'`
    - `orders_refunded_at_matches`: `(refund_state = 'REFUNDED') = (refunded_at IS NOT NULL)`
    - `payment_attempts_amount_positive`: `amount_minor > 0`
  - **Partial unique indexes**:
    - `payment_attempts_one_open` on `(order_id) WHERE status = 'OPEN'`
    - `payment_attempts_one_success` on `(order_id) WHERE status = 'SUCCEEDED'`
  - **Partial index**: `orders_payment_due` on `(payment_deadline) WHERE status = 'PENDING' AND payment_method = 'CARD' AND payment_status <> 'PAID'`.
  - **Backfill, before the CHECK**: cash orders that are `DELIVERED` get `payment_status = 'PAID'` and `paid_at` = their latest `order_status_changes.changed_at` to `DELIVERED`, or `orders.updated_at` if there is none.
  - **Apply**: run `npm run db:migrate`.
- [ ] T009 [P] Create `src/lib/payments/payment-rules.ts` (pure, no imports from Prisma or env):
  - **Constants**: `PAYMENT_WINDOW_MINUTES = 30`, `EXPIRY_BATCH_SIZE = 50`, `PAYMENT_EVENT_RETENTION_DAYS = 90`.
  - **Types**: `PaymentStatusValue`, `RefundStateValue`, `PaymentSignal` (`succeeded | failed | expired | cancelled`).
  - **Functions** (data-model.md "State rules"):
    - `paymentDeadline(placedAt)`
    - `isPaymentOverdue({ paymentStatus, paymentDeadline }, now)`
    - `nextPaymentState(current, signal)`: `PAID` is final; `failed` gives `UNPAID → FAILED`; `succeeded` gives `UNPAID | FAILED → PAID`; `expired` and `cancelled` leave the order unchanged.
    - `nextAttemptStatus(current, signal)`: `SUCCEEDED` is final; `FAILED` may become `SUCCEEDED`.
    - `cashPaymentStatusAfter(from, to)`: to `DELIVERED` gives `PAID`; out of `DELIVERED` gives `UNPAID`; otherwise unchanged.
    - `refundStateAfter({ paymentStatus, refundState, from, to })`: `PAID` order to `CANCELLED` gives `NEEDED`; restore with `NEEDED` gives `NONE` (still paid).
    - `restoreAsCash({ paymentMethod, paymentStatus, refundState, from, to })`: `true` when a `CARD` order leaves `CANCELLED` and is not `PAID`, or its refund state is `REFUNDED` (FR-017a).
    - `refundStateOnLatePayment(orderStatus)`: `CANCELLED` gives `NEEDED`.
    - `canRetryPayment` and `canSwitchToCash`: card order, `PENDING`, status `UNPAID | FAILED`, not overdue.
    - `paymentSessionExpiry(deadline, now)` = `max(deadline, now + 30 min)` (R10).
- [ ] T010 [P] Write `tests/unit/payment-rules.test.ts` covering every transition in T009 as tables: `PAID` never moves on any signal (FR-026); late success on `CANCELLED` gives `NEEDED`; the cash rule on all 25 status pairs; `restoreAsCash` for expired, failed, refunded and paid orders; deadline and overdue at the exact boundary; retry and switch eligibility for each status, method and payment status; session expiry before and after `deadline - 30 min`.
- [ ] T011 [P] Create `src/lib/payments/payment-signal.ts` (pure):
  - the `ProviderEvent` type (contracts/payments.md);
  - `toPaymentSignal(event)` → `{ signal: "succeeded", paymentIntentId, amountMinor, currency } | { signal: "failed", failureCode } | { signal: "expired" } | { signal: "ignored" }`:
    - `checkout.session.completed` with `paid` gives `succeeded`; without `paid` it is `ignored`;
    - `payment_intent.payment_failed` gives `failed`;
    - `checkout.session.expired` gives `expired`;
    - anything else is `ignored`;
  - `amountMatches(signal, order)`;
  - `DECLINE_REASON_KEYS`, mapping `card_declined`, `insufficient_funds`, `expired_card`, `incorrect_cvc` and `processing_error` to message keys, with `generic` as the fallback.
- [ ] T012 [P] Write `tests/unit/payment-signal.test.ts`: each event type, unpaid completed sessions ignored, missing metadata ignored, an amount or currency mismatch detected, and an unknown decline code mapped to `generic`.
- [ ] T013 Create `src/lib/payments/gateway.ts` (server-only): the `PaymentGateway` interface, `CreateSessionInput`, `SessionInfo`, `SessionState`, `InvalidSignatureError`, and `getGateway()`, which picks `stripe-gateway` or `fake-gateway` from `env.PAYMENT_PROVIDER` once per process.
- [ ] T014 [P] Create `src/lib/payments/stripe-gateway.ts` (server-only), implementing the interface with the `stripe` SDK:
  - **`createSession`**:
    - `mode: "payment"`, `client_reference_id: orderId`;
    - `metadata` and `payment_intent_data.metadata` = `{ orderId, attemptId, orderNumber }`;
    - one `line_items` entry with `price_data` = `{ currency: currency.toLowerCase(), unit_amount: amountMinor, product_data: { name } }`, where `name` is built from the order number;
    - `expires_at` in seconds, `customer_email`, `success_url`, `cancel_url`, and `locale` (`en`, or `ar` when Stripe accepts it, otherwise `auto`: check the current Stripe API's `locale` enum and record the result in research R15);
    - `idempotencyKey: attemptId`.
  - **`retrieveSession`** and **`expireSession`**: when expiring a session that is already complete, catch the error and return `retrieveSession`.
  - **`parseWebhook`**: `stripe.webhooks.constructEvent(rawBody, header, STRIPE_WEBHOOK_SECRET, 300)`, mapped to `ProviderEvent` with metadata read from the session or the PaymentIntent.
- [ ] T015 [P] Create `src/lib/payments/fake-gateway.ts` (server-only):
  - Sessions are the `payment_attempts` rows themselves: id `fake_cs_<attemptId>`, URL `{BETTER_AUTH_URL}/{locale}/payments/test-gateway/{sessionId}`. State is derived from the attempt status plus an `expiresAt` check.
  - `signFakeEvent(payload, timestamp)` and `parseWebhook` use HMAC-SHA256 with `PAYMENT_WEBHOOK_SECRET` over `${timestamp}.${body}` in the `x-fake-signature: t=…,v1=…` header, with a 300-second tolerance and `timingSafeEqual`.
  - `sendFakeEvent(event)` POSTs to `{BETTER_AUTH_URL}/api/payments/webhook` and returns the status.
- [ ] T016 [P] Write `tests/unit/fake-gateway-signature.test.ts` for the pure sign and verify helpers (export them from a small `src/lib/payments/fake-signature.ts` with no server-only imports): valid, tampered body, wrong secret, a timestamp older than 300 s, malformed header.
- [ ] T017 [P] Create `src/lib/payments/log.ts`: `logPaymentEvent(event, { orderId?, orderNumber?, attemptId?, sessionId?, paymentIntentId?, signal?, status?, reason? })` with events `payment attempt started`, `payment succeeded`, `payment failed`, `payment attempt expired`, `payment event ignored`, `payment webhook rejected`, `payment amount mismatch`, `payment order expired`, `payment switched to cash`, `payment refund recorded` and `payment provider unavailable`. It must never take names, emails, addresses or card data (FR-025).
- [ ] T018 Create `src/lib/payments/payment-store.ts` (server-only) with `applyProviderEvent(event)`:
  - **Transaction**: one transaction that inserts `payment_events` (a unique conflict returns `{ duplicate: true }`), finds the attempt by `attemptId` (metadata) or `sessionId`, and locks the order row with `SELECT … FOR UPDATE` (parameterized raw SQL, like `order-store.ts`).
  - **Rules**: applies `toPaymentSignal`, `nextAttemptStatus`, `nextPaymentState`, the amount check and `refundStateOnLatePayment`.
  - **Writes on success**: `paid_at`, `payment_reference = paymentIntentId`, `payment_deadline = NULL`.
  - **Returns** `{ becamePaid, orderId }`.
  - **Also**: `reconcileOpenAttempt(orderId)`, which calls `retrieveSession` for the open attempt and runs the same path with a synthetic `ProviderEvent` whose id is `reconcile:<sessionId>`, so a later webhook for the same success is harmless. Everything is logged through T017.
- [ ] T019 Create `src/app/api/payments/webhook/route.ts`:
  - `export const runtime = "nodejs"` and `dynamic = "force-dynamic"`; `POST` only.
  - Reads `await request.text()` and calls `getGateway().parseWebhook`. `InvalidSignatureError` gives `400` and logs `payment webhook rejected`.
  - Calls `applyProviderEvent`, and if `becamePaid`, schedules `after(() => sendOrderConfirmationEmail(orderId))`.
  - Returns `200` with `{ received: true }` for handled, duplicate and ignored events.
  - Other errors return `500` so the provider retries (contracts/payments.md table).
- [ ] T020 [P] Add the shared message keys to both `messages/en.json` and `messages/ar.json`:
  - **`orders.payment`**: `title`, `method.card`, `method.cashOnDelivery`, `status.unpaid` ("Waiting for payment"), `status.paid`, `status.failed` ("Payment failed"), `declineReason.{cardDeclined,insufficientFunds,expiredCard,incorrectCvc,processingError,generic}`.
  - **`checkout.payment.testModeNotice`**: "Test mode: no real money is taken. Use a test card."
  - Run `npx vitest run tests/unit/messages-parity.test.ts`.
- [ ] T021 [P] Create `src/components/orders/payment-status-badge.tsx` (Server Component, `Badge` from `src/components/ui/badge.tsx`: `muted` for unpaid, `success`-style default for paid, `destructive-outline` for failed). Labels come in as props from translations; no literal text.

**Checkpoint**: schema migrated, rules unit-tested, gateways and webhook in place. Run `npm run typecheck && npm run lint && npm run test`.

---

## Phase 3: User Story 1 - Pay for an order by card (Priority: P1) 🎯 MVP

**Goal**: the customer chooses card on the review page, pays on the provider's page, and returns to an order marked Paid. Exactly one confirmation email says it is paid, and the recipient is never asked to pay.

**Independent Test**: with the fake gateway, choose card, press "Pay (test success)", and check the order page shows Paid with "Nothing to pay on delivery" and one confirmation email says paid (quickstart scenarios 1–3).

### Tests for User Story 1

- [ ] T022 [P] [US1] Add helpers to `tests/e2e/helpers/payments.ts`:
  - `chooseCard(page)` and `placeCardOrder(page)`: choose the card radio and submit "Place order and pay"; return the fake gateway page and the order number parsed from it.
  - `payOnFakeGateway(page, "pay" | "decline" | "cancel")`.
  - `postFakeWebhook(request, event, { secret?, timestamp? })`, which signs with the shared secret or a wrong one.
  - `findPayment(orderNumber)` (SQL): `payment_method`, `payment_status`, `paid_at`, `payment_deadline`, `refund_state` and the attempts.
- [ ] T023 [US1] Create `tests/e2e/card-payments.spec.ts` with US1 tests (fresh accounts and `X-Forwarded-For` per test, like `checkout.spec.ts`):
  - **Review page**: cash is checked by default, and choosing card shows the card note and the test-mode notice, hides the cash confirmation box and switches the button label. Repeat with `javaScriptEnabled: false`.
  - **Successful payment**: placing with card lands on the fake gateway showing the order total; "Pay" returns to `/en/orders/{n}?payment=returned` showing "Paid" and the paid-online text; `findPayment` shows `PAID`, `paid_at` set, deadline null and one `SUCCEEDED` attempt; exactly one `orderConfirmation` email whose text contains the paid-online sentence and not "cash".
  - **Gift recipient**: with "I'm the recipient" unticked, the order page never shows `recipientPays`.
  - **Repeated submit**: pressing "Place order and pay" twice gives one order and one open attempt.
  - **Arabic**: the same flow on `/ar` gives an Arabic email and an RTL order page.

### Implementation for User Story 1

- [ ] T024 [US1] Update `placeOrder` in `src/lib/checkout/order-store.ts`:
  - It accepts `paymentMethod: "CASH_ON_DELIVERY" | "CARD"` in `PlaceOrderInput`.
  - For `CARD` it writes `paymentMethod: "CARD"`, `paymentStatus: "UNPAID"` and `paymentDeadline: paymentDeadline(placedAt)`. Use the transaction's `now` for `placedAt`.
  - All other checks stay unchanged.
  - The `repeated` result also returns the order's `paymentMethod`, `paymentStatus` and `orderNumber`.
  - Extend `ORDER_SELECT` with the payment fields.
- [ ] T025 [US1] Add `startPaymentAttempt({ orderId, locale, now })` to `src/lib/payments/payment-store.ts` (research R10):
  1. Load the order with its user's email. Refuse with `alreadyPaid`, `expired` or `notCard` per `canRetryPayment`.
  2. Expire each `OPEN` attempt through the gateway. A `complete` state that is paid runs the `succeeded` path and returns `alreadyPaid`.
  3. Mark the expired attempts `EXPIRED`.
  4. Insert the new `OPEN` attempt. On a `payment_attempts_one_open` conflict, reuse the existing attempt's `sessionUrl`.
  5. Call `createSession` with `paymentSessionExpiry`, store `sessionId` and `sessionUrl`, and return `{ url }`.
  6. If the gateway throws, mark the attempt `FAILED` with `failure_code = "provider_unavailable"` (the order is left untouched) and return `unavailable`.

  For a repeated `checkoutKey` with an `OPEN` attempt whose session is still open, return its URL without creating a new one.
- [ ] T026 [US1] Update `placeOrderAction` in `src/app/[locale]/checkout/actions.ts`:
  - Parse `paymentMethod` with Zod (default `CASH_ON_DELIVERY`). Require `codConfirmed` only for cash.
  - Pass `paymentMethod` to `placeOrder`.
  - **Cash**: the current flow is unchanged, including the confirmation email in `after()`.
  - **Card**: send no confirmation email; call `startPaymentAttempt`. On `{ url }`, redirect externally with `redirect` from `next/navigation` (the one allowed use; comment why). On `unavailable` or `alreadyPaid`, redirect to `/orders/{n}?payment=unavailable|alreadyPaid` through `@/i18n/navigation`.
- [ ] T027 [US1] Update `src/components/checkout/place-order-form.tsx` (contracts/ui.md "Review page", research R14):
  - A native radio group `paymentMethod` styled like `delivery-slot-field.tsx`, with cash checked.
  - A card panel containing `checkout.payment.cardNote` with `{total}` through `Price`, `recipientPaysNothing` when the recipient isn't the buyer, and `testModeNotice` in an `Alert`.
  - The existing cash panel with the `codConfirmed` checkbox. Its `required` attribute is on that checkbox; the server enforces it only for cash.
  - Visibility uses Tailwind `group-has-[…:checked]` variants on a wrapper with `group`. Both button labels sit inside the submit button, and the hidden one uses `hidden`, so the accessible name follows the choice.
  - Add the keys `checkout.payment.methodLegend`, `card`, `cardNote`, `recipientPaysNothing` and `checkout.placeOrderAndPay` to both message files.
- [ ] T028 [P] [US1] Create the fake gateway page `src/app/[locale]/payments/test-gateway/[sessionId]/page.tsx`, plus `actions.ts` and messages `payments.testGateway.*` (contracts/payments.md "Fake gateway page"):
  - **Page**: `notFound()` unless `PAYMENT_PROVIDER=fake`. Dynamic, `noindex`. Reads the attempt by `sessionId` and shows the order number, the `Price` total and the test-mode banner. An ended session shows "This payment session has ended" with a link to the order.
  - **`fakeGatewayAction`** (intent `pay | decline | cancel`, hidden `sessionId` and `locale`, no `.bind()`):
    - `pay`: `sendFakeEvent(checkout.session.completed)` with the attempt's amount and currency, then redirect to the success URL.
    - `decline`: `sendFakeEvent(payment_intent.payment_failed, card_declined)`, then return a `declined` state shown as an `Alert`.
    - `cancel`: redirect to the cancel URL.
  - Event ids are random (`fake_evt_…`).
- [ ] T029 [US1] Extend the email view and templates (research R13):
  - `src/lib/checkout/order-email-view.ts`: `OrderEmailRow` and `OrderEmailView` gain `payment: { method, status }`, read in `src/lib/checkout/order-email-store.ts`.
  - `src/lib/email/templates/order-confirmation.ts`: a paid card order's payment note is `emails.orderConfirmation.paidOnline` ("Paid online by card. Nothing to pay on delivery."). Cash keeps the buyer or recipient wording.
  - Add the key to both message files, and update `SAMPLE_ROW` and the tests in `tests/unit/order-email-view.test.ts` and `tests/unit/order-email-templates.test.ts` (paid card says paid and has no `buyerPays`/`recipientPays` text; cash unchanged).
- [ ] T030 [US1] Create `src/components/orders/order-payment.tsx` (Server Component) and render it from `src/app/[locale]/orders/[orderNumber]/page.tsx` (contracts/ui.md "Customer order page"):
  - It shows the method, `PaymentStatusBadge` and the line for the method and status (paid-online with the date in `STORE_TIME_ZONE`, or the existing cash sentence).
  - The page reads `searchParams.payment`. For `returned` it calls `reconcileOpenAttempt` before reading the order and shows the paid notice, or "We're confirming your payment" with a "Check again" link to the same URL.
  - Add `orders.payment.paidOnline`, `confirming`, `checkAgain` and `notice.returnedPaid` to both message files.
  - Change `src/components/orders/order-confirmation.tsx` so the existing cash sentence appears only for cash orders.
- [ ] T031 [US1] Run `npx playwright test tests/e2e/card-payments.spec.ts --project=chromium -g "US1"` and the existing `checkout.spec.ts` and `order-emails.spec.ts`. Cash checkout must be unchanged. Then stop any server left on port 3000.

**Checkpoint**: card payments work end to end with the fake gateway; cash checkout is unchanged.

---

## Phase 4: User Story 2 - Try again after a failed or cancelled payment (Priority: P1)

**Goal**: declined or abandoned payments can be retried or switched to cash; unpaid card orders end after 30 minutes and free their stock and slot.

**Independent Test**: decline on the fake gateway, then retry and pay; separately cancel and switch to cash; separately push a deadline into the past and run the cron route (quickstart scenarios 4–7).

### Tests for User Story 2

- [ ] T032 [US2] Add US2 tests to `tests/e2e/card-payments.spec.ts`:
  - **Decline**: the order page shows "Payment failed" with the declined reason; "Try paying again" opens a new fake session; paying makes it `PAID`; the attempts are one `FAILED` or `EXPIRED` and one `SUCCEEDED`.
  - **Cancel**: `?payment=cancelled` shows "Payment not completed"; the payment is still `UNPAID` and the order still Pending.
  - **Switch to cash**: confirming gives `payment_method = CASH_ON_DELIVERY` and a null deadline; the cash sentence shows; the cash confirmation email arrives; retry is no longer offered. Repeat without JavaScript.
  - **Expiry**: set `payment_deadline = now() - interval '1 minute'` by SQL, then call `GET /api/payments/expire` with the bearer secret. The order is `CANCELLED` by `SYSTEM`, stock is restored (compare `products.stock`) and the slot is freed; there is one `orderStatus` email with `meta.status === "CANCELLED"`; the order page shows the "not paid in time" reason. The route without the secret returns `401`.
  - **Opportunistic sweep**: an overdue order is cancelled by opening the customer's order page, with no cron call. Separately, when an overdue order holds the last unit of a product, another customer adding that product to the cart succeeds (the add action sweeps first).
  - **My orders**: an unpaid card order shows "Waiting for payment" and "Pay now".
  - **Double webhook**: delivering the same signed success event twice gives one `orderConfirmation` email. A wrong signature gives `400` (SC-003).

### Implementation for User Story 2

- [ ] T033 [US2] Add `retryPaymentAction` and `switchToCashAction` to `src/app/[locale]/orders/[orderNumber]/actions.ts` (contracts/payments.md "Server Actions"):
  - Both check the session and ownership (unknown or foreign order: `notFound` semantics, as in `cancelOrderAction`) and validate with Zod.
  - **`retryPaymentAction`**: calls `startPaymentAttempt` and redirects to the provider URL, or to `?payment=alreadyPaid|expired|unavailable`.
  - **`switchToCashAction`**: `intent=review` returns `confirm` (with the total and `recipientIsBuyer` for the wording); `keep` returns idle; `confirm` calls `switchToCash` (T034) and redirects to `?payment=switchedToCash|alreadyPaid|expired`. On success, schedule `after(() => sendOrderConfirmationEmail(orderId))` (research R11).
- [ ] T034 [US2] Add `switchToCash({ orderId, userId, now })` to `src/lib/payments/payment-store.ts`. In one transaction it:
  - locks the order and checks `canSwitchToCash`;
  - expires the open attempts through the gateway (a paid session runs the success path and returns `alreadyPaid`) and marks them `EXPIRED`;
  - sets `paymentMethod: CASH_ON_DELIVERY`, `paymentStatus: UNPAID` and `paymentDeadline: null`;
  - logs `payment switched to cash`.
- [ ] T035 [US2] Add the `SYSTEM` actor to status changes:
  - `src/lib/checkout/order-status.ts`: `StatusChangeActorValue` adds `"SYSTEM"`, and `statusEmailKind` maps `SYSTEM` to `cancelledByStore` for `to: CANCELLED`.
  - `src/lib/checkout/order-status-store.ts`: `applyStatusChange` accepts `actor: "SYSTEM"` with no `actorUserId` and no user guard.
  - `src/lib/checkout/order-email.ts`: `StatusEmailInput.actor` accepts `SYSTEM`.
  - Extend `tests/unit/order-status.test.ts` (SYSTEM → cancelledByStore).
  - `buildOrderTimeline` and the customer timeline label `SYSTEM` cancellations "Cancelled because the payment wasn't completed in time" (`orders.timeline.cancelledUnpaid`, in both files).
- [ ] T036 [US2] Create `src/lib/payments/payment-expiry.ts` (server-only), with `expireOverduePayments(now, { orderId?, userId? } = {})`:
  1. Select at most `EXPIRY_BATCH_SIZE` orders matching the `orders_payment_due` condition with `payment_deadline <= now`, optionally limited to one order or user.
  2. For each, expire the open attempts through the gateway. A paid session runs the success path, and the order is kept.
  3. Otherwise call `applyStatusChange({ from: "PENDING", to: "CANCELLED", actor: "SYSTEM" })` and schedule the status email with `after()`. A `stale` result is ignored, because another path won.
  4. When any expiry returned stock to a sold-out product (`availabilityChanged`/`restocked` from `applyStatusChange`), expire the `catalog` tag: `revalidateTag` from route handlers and page renders, `updateTag` inside Server Actions (return a flag so callers choose). Always expire `popularity`.
  5. Return `{ expired, paid }`.

  Also add `purgeOldPaymentEvents(now)`, which deletes events older than `PAYMENT_EVENT_RETENTION_DAYS`. Gateway errors are logged, and that order is skipped until the next run.
- [ ] T037 [US2] Create `src/app/api/payments/expire/route.ts`:
  - `GET`, Node runtime, `dynamic = "force-dynamic"`.
  - Compares `Authorization: Bearer ${CRON_SECRET}` with `timingSafeEqual`; a mismatch gives `401`. When `CRON_SECRET` is unset (local development), also `401`.
  - Runs `expireOverduePayments` and `purgeOldPaymentEvents`, and returns the counts as JSON.
- [ ] T038 [US2] Call the opportunistic sweeps (research R9):
  - `expireOverduePayments(now, { userId })` at the start of `placeOrderAction` and of the checkout details page `src/app/[locale]/checkout/page.tsx`, before the availability map is read;
  - `{ orderId }` on `src/app/[locale]/orders/[orderNumber]/page.tsx`, before reading the order;
  - `{ userId }` on `src/app/[locale]/orders/page.tsx`;
  - with no filter on `src/app/[locale]/cart/page.tsx` and at the start of the add-to-cart, quantity and fit actions in `src/app/[locale]/cart/actions.ts`, so a unit held by an overdue order is released before the stock check (research R9);
  - with no filter on `src/app/[locale]/admin/orders/page.tsx` and `src/app/[locale]/admin/page.tsx`.

  Each call is wrapped so that a failure is logged and never breaks the page.
- [ ] T039 [US2] Extend `src/components/orders/order-payment.tsx` for unpaid and failed card orders (contracts/ui.md):
  - the deadline line "Pay within {minutes} minutes (by {time})", computed on the server;
  - the failure reason through `DECLINE_REASON_KEYS`, read from the latest `FAILED` attempt (extend `ORDER_SELECT` with the latest attempt);
  - a "Try paying again" POST form (`retryPaymentAction`, hidden `orderNumber` and `locale`);
  - a two-step "Pay cash on delivery instead" form (new client component `src/components/orders/switch-to-cash-form.tsx`, modelled on `cancel-order-form.tsx`, passing the action straight to `useActionState`);
  - the `?payment=` notices `cancelled`, `unavailable`, `alreadyPaid`, `expired` and `switchedToCash`.

  Add every key to both message files.
- [ ] T040 [P] [US2] Update `src/components/orders/order-list.tsx` and the `listOrders` select in `src/lib/checkout/order-store.ts`: every row shows the payment method and `PaymentStatusBadge` (FR-019), and unpaid or failed card orders that are still Pending also show a "Pay now" `Link` to the order page with `PendingLinkIndicator` (FR-015, `orders.payment.payNow`).
- [ ] T041 [US2] Run the US2 tests and the existing `order-tracking.spec.ts` (customer cancel and the stock and slot rules must be unchanged), then stop the port-3000 server.

**Checkpoint**: US1 and US2 together give a usable card checkout with retry, switch and expiry.

---

## Phase 5: User Story 3 - Staff see how and whether each order was paid (Priority: P2)

**Goal**: method and status on the admin list and page, a payment filter, the unpaid warning, cash Paid on Delivered, and refund records.

**Independent Test**: with a paid card order, a failed card order and a cash order, check the admin list, the filter, the order panel and the warnings; cancel the paid one and mark it refunded (quickstart scenarios 9–11).

### Tests for User Story 3

- [ ] T042 [US3] Create `tests/e2e/admin-payments.spec.ts` (admin in a separate context via `signUpAdminAndLogIn`; orders created through `createOrdersFor` plus SQL updates for payment fields, or through the fake gateway for one paid order):
  - **List and filter**: every list row shows method and status; `?payment=paid|unpaid|failed` narrows the list, also through the filter form without JavaScript.
  - **Order panel**: shows the reference, paid time and attempts.
  - **Warnings**: moving an unpaid card order to Preparing shows `unpaidCardWarning`; a cash order to Delivered becomes `PAID`, and back to Out for delivery becomes `UNPAID`.
  - **Refunds**: cancelling a paid card order shows "refund needed" on the page and in the list, and the overview count; "Mark as refunded" (two steps) shows "Refunded by hand on …"; restoring a refunded order, and restoring an order expired by `SYSTEM`, each show `restoreAsCashWarning` and leave a Pending cash-on-delivery order, `UNPAID`, with a null deadline; calling the expiry route afterwards leaves it alone (FR-017a).
  - **Customer cancel**: the confirm step and email of a paid order mention the refund (FR-018).

### Implementation for User Story 3

- [ ] T043 [US3] Extend `applyStatusChange` in `src/lib/checkout/order-status-store.ts`, inside its existing transaction:
  - **Cash orders**: apply `cashPaymentStatusAfter`, setting `paid_at` to the change time or null.
  - **Card orders**: apply `refundStateAfter`. When `restoreAsCash` is true, set `paymentMethod: CASH_ON_DELIVERY`, `paymentStatus: UNPAID`, `paymentDeadline: null`, clear `paid_at`, `payment_reference` and `refunded_at`, and set `refundState: NONE` in the same update, so `orders_refund_needs_payment` and `orders_deadline_card_only` hold (FR-017a, research R12).
  - **Result**: return the new payment and refund state in `AppliedStatusChange`.
  - **Tests**: if no unit test covers this path, add a pure unit test for the rule combination in `payment-rules.test.ts`. The e2e test T042 covers the database path.
- [ ] T044 [US3] Extend the admin order store and query:
  - `src/lib/admin/order-status-rules.ts`: `orderListQuerySchema` gets `payment: z.enum(["paid","unpaid","failed"]).optional()`.
  - `src/lib/admin/order-admin-store.ts`:
    - `listAdminOrders` filters on `paymentStatus` and selects `paymentMethod`, `paymentStatus` and `refundState`;
    - `readAdminOrder` selects the payment fields plus `paymentAttempts`, newest first (`createdAt`, `status`, `failureCode`, `amountMinor`, `currency`), and an `amountMismatch` flag: a `SUCCEEDED` attempt while the order isn't `PAID`;
    - new `countRefundsNeeded()`.
- [ ] T045 [P] [US3] Update `src/components/admin/admin-order-table.tsx` (a Payment column with the method and `PaymentStatusBadge`, plus a "Refund needed" badge) and `src/components/admin/order-list-filters.tsx` (a "Payment" select with Any, Paid, Unpaid and Failed in the GET form, kept by pagination links). Add the `admin.orders.payment.*` keys to both files.
- [ ] T046 [US3] Create `src/components/admin/admin-order-payment.tsx` and render it in `src/components/admin/admin-order-detail.tsx`:
  - method, status, paid time and reference (`<bdi dir="ltr">`);
  - the deadline while unpaid;
  - an attempts table;
  - an amount-mismatch `Alert`;
  - the "Paid but cancelled: refund needed" `Alert`;
  - the two-step "Mark as refunded" form (new client component `src/components/admin/mark-refunded-form.tsx`, modelled on `delete-product-form.tsx`);
  - "Refunded by hand on {date}".

  In the history, `SYSTEM` rows read "Cancelled automatically: not paid in time".
- [ ] T047 [US3] Add `markRefundedAction` to `src/app/[locale]/admin/orders/actions.ts`:
  - `authorizeAdminAction` runs first; Zod validates `orderId`, `intent` and `locale`.
  - `review` returns `confirm`. `confirm` runs a guarded `updateMany` where `refundState: "NEEDED"`, setting `REFUNDED` and `refundedAt: now`; 0 rows gives `stale`.
  - Logs `payment refund recorded` through `src/lib/admin/log.ts`, ids only.
  - Calls `revalidatePath` for the order page.
- [ ] T048 [US3] Update `changeOrderStatusAction` and `src/components/admin/order-status-form.tsx`. The `confirm` state carries:
  - `unpaidCardWarning`: a card order, payment `UNPAID | FAILED`, and `to` is Preparing, Out for delivery or Delivered (FR-024);
  - `restoreAsCashWarning`: leaving `CANCELLED` for a card order where `restoreAsCash` is true (FR-017a), with the total in the text.

  Both render as warning `Alert`s above the notify checkbox. Add the keys to both files.
- [ ] T049 [P] [US3] Add a "Refunds needed: N" line linking to `/admin/orders?status=CANCELLED&payment=paid` to the admin overview `src/app/[locale]/admin/page.tsx` (with `countRefundsNeeded`), next to the stock panel.
- [ ] T050 [US3] Customer side of refunds (FR-018):
  - `src/components/orders/cancel-order-form.tsx` (the confirm step) and the order page show "We'll refund your card payment…" when the order is paid. Pass `paid` from the page.
  - `src/lib/email/templates/order-status.ts` adds `emails.orderStatus.refundNote` for a cancelled order whose `payment.status` is `PAID`.
  - Add keys to both files and a template unit test.
- [ ] T051 [US3] Run `tests/e2e/admin-payments.spec.ts` and the existing `admin-orders.spec.ts`, then stop the port-3000 server.

**Checkpoint**: staff can see and act on payment state.

---

## Phase 6: User Story 4 - Checkout text matches how the order is paid (Priority: P2)

**Goal**: every page and email uses the wording for the order's method; paid card orders never mention cash (SC-006).

**Independent Test**: one order of each method, with "I'm the recipient" on and off, in both languages. Read every page and email (quickstart scenario 12).

### Tests for User Story 4

- [ ] T052 [US4] Add a wording matrix test to `tests/e2e/card-payments.spec.ts` (`US4`):
  - **Orders**: in `en` and `ar`, a paid card order and a cash order, each with "I'm the recipient" on and off.
  - **Pages checked**: the review page panel, the order page, My orders, the confirmation email and a Preparing status email.
  - **Assertions**: card pages and emails contain the paid-online text and none of the cash keys' rendered text; cash pages keep the buyer or recipient sentence unchanged.

### Implementation for User Story 4

- [ ] T053 [US4] Add the payment line to status emails in `src/lib/email/templates/order-status.ts` for card orders only: `emails.orderStatus.paymentLabel` with "Paid online" or "Not received yet". Cash orders keep their current content. Add keys to both files and template unit tests (card paid, card unpaid, cash unchanged).
- [ ] T054 [US4] Audit every remaining place that prints the cash sentence and make it depend on `paymentMethod`, so paid card orders say nothing is due:
  - `grep -rn "buyerPays\|recipientPays\|cashOnDelivery" src`;
  - places include `order-confirmation.tsx`, `order-summary.tsx`, `order-list.tsx`, the admin order detail and the emails.
- [ ] T055 [US4] Run the US4 tests and `tests/e2e/order-emails.spec.ts`, then stop the port-3000 server.

**Checkpoint**: all four stories work together.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T056 [P] Verify Stripe Checkout's Arabic support against the installed `stripe` package's `Checkout.SessionCreateParams.Locale` type, and record the result in research R15 and the T014 locale mapping.
- [ ] T057 [P] Add an axe check (`tests/e2e/helpers/axe.ts`) for the review page with card chosen, the order page payment section, and the admin order payment panel, in both languages.
- [ ] T058 [P] Update `CLAUDE.md`:
  - **Project overview**: a "Card payments" bullet (`specs/015-card-payments/`).
  - **Architecture**: a **Payments** entry covering the gateway seam, the fake gateway, the webhook and cron routes, the state rules, the expiry, the `SYSTEM` actor and refunds.
  - **Elsewhere**: the new environment variables in **Environment**, the `stripe` package in **Tech Stack**, the folder list, and the e2e note that `PAYMENT_PROVIDER=fake` is required for a reused dev server.
  - **Exception**: `placeOrderAction` and `retryPaymentAction` redirect to the provider with `redirect` from `next/navigation`, because `@/i18n/navigation` can't point at an outside address.
  - **Hosting**: the 5-minute expiry cron needs Vercel Pro.
  - **Removals**: drop "There is no online payment yet" and "payments" from the future-phase list in **Don't**.
- [ ] T059 [P] Update `.specify/memory/constitution.md` principle V via `/speckit-constitution`, only if the user agrees: online payments are no longer a future phase (PATCH bump). Otherwise note it in the final report.
- [ ] T060 Run `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e`; all must pass. Afterwards stop any server left on port 3000.
- [ ] T061 Walk through quickstart.md scenarios 1–13 with real Stripe test mode and the Stripe CLI (`stripe listen`). Fix issues found and record any Stripe-specific findings in research.md.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none. T002 blocks T003.
- **Foundational (Phase 2)**: needs Setup.
  - T007 → T008 → T018 → T019.
  - T009, T011 and T013 come before the gateways and the store.
  - T014 and T015 need T013.
- **US1 (Phase 3)**: needs Phase 2.
- **US2 (Phase 4)**: needs US1's T024–T026 (card orders exist) and T030 (the order payment section).
- **US3 (Phase 5)**: needs Phase 2. It can start after US1 (it needs card orders for its e2e), in parallel with US2. T043 changes `order-status-store.ts`, which T035 also touches, so do T035 first or coordinate.
- **US4 (Phase 6)**: needs US1, US2 and US3, because it audits their texts.
- **Polish (Phase 7)**: needs all stories.

### Within Each User Story

- E2e tests are written first and fail until the story's implementation lands.
- Store and rules come before actions, then components, then the run task.

### Parallel Opportunities

- Setup: T003–T006.
- Foundational: T009/T010, T011/T012, T016, T017, T020 and T021 alongside the schema work; T014 and T015 once T013 exists.
- US1: T022 and T028 next to T024–T027.
- US3: T045 and T049 next to T046–T048.
- Polish: T056–T059.

## Parallel Example: Foundational

```text
T009 payment-rules.ts        T011 payment-signal.ts       T017 payments/log.ts
T010 payment-rules.test.ts   T012 payment-signal.test.ts  T020 shared messages
                    (then) T014 stripe-gateway.ts  ‖  T015 fake-gateway.ts
```

## Implementation Strategy

### MVP First (User Story 1 Only)

Phases 1–3 give a working card checkout in test mode with the fake gateway and Stripe. Stop and validate with quickstart scenarios 1–3. Without US2, an abandoned card order would hold stock until staff cancel it, so ship US1 and US2 together.

### Incremental Delivery

1. Setup + Foundational.
2. US1 + US2 (both P1): the first release.
3. US3: staff visibility and refunds.
4. US4: wording audit.
5. Polish and the full test run.

## Notes

- Every new string goes in both `messages/en.json` and `messages/ar.json` (`messages-parity.test.ts`).
- Don't use `.bind()` on Server Actions. Send `locale` as a hidden field.
- Don't add `loading.tsx` to any new route.
- Stop the port-3000 server after every e2e run (memory: a leftover server breaks later runs).
- Commit after each phase with Conventional Commits (`feat:`, `test:`, `docs:`).

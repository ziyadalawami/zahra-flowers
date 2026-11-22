# Research: Online Card Payments (Test Mode)

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-22

Each decision lists what was chosen, why, and what else was considered. Spec references: FR-xxx,
SC-xxx, clarifications Q1–Q4 (Session 2026-11-22).

## R1. Payment provider: Stripe Checkout, test mode only

- **Decision**: Stripe Checkout (the hosted payment page) through the official `stripe` Node SDK,
  pinned exactly. `src/lib/env.ts` accepts only test keys: `STRIPE_SECRET_KEY` must start with
  `sk_test_` or `rk_test_`, and a live key fails at server start (FR-008, SC-008).
- **Rationale**: a hosted page keeps card data off the store entirely (FR-005), Stripe's test mode
  has documented test cards for success, decline and 3-D Secure, webhooks are signed, and Checkout
  Sessions can be expired on demand (R9, R10). The SDK verifies webhook signatures, types every
  object and sends idempotency keys; writing those by hand would be more code to get wrong.
- **Alternatives**: Stripe Payment Element embedded in the review page (needs JavaScript and
  client-side card UI, against the no-JavaScript rule for forms); PayPal or a regional gateway
  (weaker test tooling); calling the Stripe REST API with `fetch` and verifying HMAC signatures by
  hand (no dependency, but re-implements signature tolerance, retries and types). A live-mode
  switch is out of scope.
- **Dependency justification** (constitution "Technology Stack"): `stripe` is the only new runtime
  dependency. It is server-only (imported from `server-only` modules) and never reaches the client
  bundle.

## R2. A provider seam with a fake gateway for tests and offline development

- **Decision**: `PAYMENT_PROVIDER = stripe | fake`, like `EMAIL_TRANSPORT`. Both implement one
  small interface in `src/lib/payments/gateway.ts`: `createSession`, `retrieveSession`,
  `expireSession` and `parseWebhook(rawBody, headers)`. The fake gateway stores sessions in the
  `payment_attempts` row itself and serves its own payment page at
  `/{locale}/payments/test-gateway/{sessionId}` with three buttons: "Pay (success)",
  "Decline" and "Cancel". Each button posts to a Server Action that delivers a signed event to the
  store's real webhook route over HTTP (HMAC-SHA256 with `PAYMENT_WEBHOOK_SECRET`), so tests run
  the same verification and handling path as Stripe events. `fake` is refused when
  `VERCEL_ENV=production`; the fake page returns 404 when the provider is `stripe`.
- **Rationale**: e2e tests can't depend on the network, Stripe accounts or the Stripe CLI, and
  `npm run test:e2e` must stay self-contained. Keeping the seam small (four methods) avoids a
  speculative "payments framework".
- **Alternatives**: Stripe's mock server `stripe-mock` (a Docker service, no hosted page, no
  webhooks); mocking `fetch` inside the Next server (not possible from Playwright).

## R3. Order first, then payment (clarification Q1)

- **Decision**: `placeOrder` is unchanged in its checks and locks. It writes
  `payment_method = CARD`, `payment_status = UNPAID` and `payment_deadline = placedAt + 30 min`
  for card orders. After the transaction commits, the action creates a payment attempt and
  redirects to the provider's page. A repeated `checkoutKey` (two tabs, double submit) returns the
  same order. If it is still unpaid, the action reuses its open attempt (R10) instead of making a
  second order or a second open session.
- **Rationale**: every rule about stock, slots, limits and review snapshots stays in one
  transaction (007, 011, 012). The customer can't lose the slot while typing card details.
- **Alternatives**: pay first and create the order from the webhook (stock or slot may be gone by
  then, which would need automatic refunds, out of scope); reserve without an order row (a second
  reservation model).

## R4. Payment status lives on the order; attempts and events get their own tables

- **Decision**:
  - `orders` gains `payment_status`, `paid_at`, `payment_reference`, `payment_deadline`,
    `refund_state` and `refunded_at`.
  - `payment_attempts` holds one row per provider session: provider, session id, outcome,
    amount, currency, failure code.
  - `payment_events` records each processed provider event id, so a repeated delivery is ignored.
  - Partial unique indexes allow one `OPEN` attempt and one `SUCCEEDED` attempt per order.
  - Details are in [data-model.md](./data-model.md).
- **Rationale**: the order holds the answer staff and customers need (FR-009, FR-011, FR-022).
  Attempts give retries a history, and the indexes enforce "at most one success" (FR-007, SC-003)
  in the database, not only in code.
- **Alternatives**: a single `payments` row per order (loses retry history and makes "one open
  session" harder to enforce); reading status live from Stripe (slow, and unavailable offline).

## R5. Which events change the payment status (FR-006, FR-009, FR-026)

- **Decision**: only verified provider data changes `payment_status`. Verified data is a webhook
  whose signature checks out, or a server-side `retrieveSession` call (R6). The provider data is
  mapped to one of four *signals* by a pure function (`toPaymentSignal`):

  | Provider data | Signal |
  |---|---|
  | `checkout.session.completed` with `payment_status: paid` | `succeeded` (reference = PaymentIntent id, amount, currency) |
  | `payment_intent.payment_failed` (metadata carries the order and attempt ids) | `failed` (decline code) |
  | `checkout.session.expired` | `expired` |
  | customer returned through `cancel_url` (the session is then expired by the store) | `cancelled` |

  The pure rule `nextPaymentState(current, signal)` decides the result:
  - `PAID` never moves back (FR-026).
  - `failed` moves `UNPAID` to `FAILED`.
  - `expired` and `cancelled` change only the attempt, never the order.
  - `succeeded` always ends in `PAID`, also from `FAILED` (Stripe lets the customer try another
    card on the same page).
  - A `succeeded` whose amount or currency differs from the order's is not applied; it is logged
    as `payment amount mismatch` and staff see a warning.
- **Rationale**: card declines in Checkout don't end the session, so "Failed" has to come from the
  PaymentIntent event, not a redirect. A pure mapping makes the whole matrix unit-testable
  (constitution IV).
- **Alternatives**: trusting `success_url` (forbidden by FR-006); polling Stripe (needless when
  webhooks exist).

## R6. Returning to the store

- **Decision**:
  - `success_url` is `/{locale}/orders/{n}?payment=returned` and `cancel_url` is
    `/{locale}/orders/{n}?payment=cancelled`; both are built from `BETTER_AUTH_URL`.
  - **`returned`**: the order page calls `reconcileOpenAttempt(order)`. That is a server-side
    `retrieveSession` whose result goes through the same signal rules as a webhook, so the page
    usually shows "Paid" at once. If the session isn't paid yet, the page shows "We're confirming
    your payment" with a plain "Check again" link (no JavaScript needed).
  - **`cancelled`**: the store expires the open session (R10), marks the attempt `CANCELLED` and
    shows "Payment not completed" with "Try paying again" and "Pay cash on delivery instead".
- **Rationale**: SC-001 (paid in under 2 minutes) shouldn't depend on webhook latency, and SC-002
  (paid even if the customer never returns) is covered by the webhook. The query parameter only
  picks a notice; it never changes data on its own.
- **Alternatives**: a separate `/payments/return` route (one more page to localize and test).

## R7. Webhook route

- **Decision**:
  - The route is `src/app/api/payments/webhook/route.ts`, `POST` only, Node runtime. The proxy
    already skips `/api`.
  - It reads the raw body with `request.text()` and verifies it with the gateway's `parseWebhook`
    (Stripe's signature and a 5-minute tolerance, or the fake HMAC). It answers `400` on a bad
    signature, which is logged with no body.
  - In one transaction it inserts the event id into `payment_events` (a conflict means a
    duplicate, answered `200` with no change), locks the order row `FOR UPDATE`, applies
    `nextPaymentState` and the refund rule (R12), and updates the attempt.
  - After the commit, `after()` sends the confirmation email when the order just became `PAID`
    (R13).
  - It answers `200` for unknown event types, so Stripe doesn't retry them.
- **Rationale**: the event-id table plus guarded state rules make duplicates, late events and
  out-of-order events harmless (FR-026). Locking the order row serializes the webhook against
  staff status changes, customer cancels, the expiry sweep and the switch to cash, which lock the
  same row.
- **Alternatives**: rely on the state rules alone (works, but double emails become possible on a
  race); a queue (out of scope).

## R8. Cash on delivery payment status (clarification Q2)

- **Decision**: `applyStatusChange` (013) also sets the payment status of cash orders:
  - to `DELIVERED`: `PAID`, with `paid_at` set to the change time;
  - out of `DELIVERED`: `UNPAID`, with `paid_at` cleared.

  The pure rule `cashPaymentStatusAfter(from, to)` sits next to `stockEffect`. The migration
  backfills existing orders: cash orders that are `DELIVERED` become `PAID`, and all others
  `UNPAID`.
- **Rationale**: one write path for status changes already exists. Putting the payment side
  effect there keeps it in the same transaction as the status.
- **Alternatives**: deriving cash payment status at read time (filters and sorting would need
  SQL `CASE` everywhere).

## R9. Ending unpaid card orders after 30 minutes (FR-014, SC-005)

- **Decision**:
  - `expireOverduePayments(now)` finds `PENDING` card orders that are `UNPAID` or `FAILED` with
    `payment_deadline < now`, at most 50 per run.
  - For each order it first expires every `OPEN` attempt at the provider. If the provider answers
    that the session is already complete, the payment is recorded as `PAID` and the order is kept.
  - Otherwise it calls `applyStatusChange(PENDING → CANCELLED, actor SYSTEM)`, which returns stock
    and frees the slot, and schedules the usual store-cancellation email.
  - Three things run it:
    1. Vercel Cron once a day (`0 3 * * *`), through `GET /api/payments/expire`, which needs
       `Authorization: Bearer ${CRON_SECRET}` and is listed in `vercel.json`. A backstop only.
    2. Opportunistic calls at the start of `placeOrderAction`, the checkout details page (before
       the slot availability map is read), the customer's order page and "My orders" for that
       customer, the cart page and the add-to-cart and quantity actions, and the admin order
       list and overview. Shop and product pages are cached, so they are not swept; a product
       that comes back in stock is shown again once the `catalog` tag is expired (below).
    3. The order page also treats a past deadline as expired when it renders.
- **Catalog**: when an expiry returns units that bring a sold-out product back, the sweep expires
  the `catalog` tag like the admin status action. Route handlers use `revalidateTag`;
  Server Actions use `updateTag`.
- **Hosting** (revised 2026-11-22): on Vercel Hobby, a cron job that runs more than once a day
  makes the deployment fail, so the cron runs daily and the opportunistic calls (2) are the main
  expiry path. SC-005 is met on the next visit to checkout, the cart, an order page or the admin
  pages. A 5-minute schedule is possible only after moving to Vercel Pro.
- **Rationale**: the cron meets SC-005. The opportunistic calls make the result correct even where
  cron runs less often (Vercel Hobby allows daily cron only), and they keep e2e tests independent
  of a scheduler.
- **New actor**: `status_change_actor` gains `SYSTEM`.
  - The admin history shows "Cancelled automatically: not paid in time".
  - The customer sees "Cancelled because the payment wasn't completed in time".
  - `statusEmailKind` treats `SYSTEM` like the store, so the email is the existing "cancelled by
    the store" wording (FR-014 "usual cancellation email"). The order page adds the reason.
- **Alternatives**:
  - Stripe `expires_at` alone: sessions must last at least 30 minutes from creation, so a retry at
    minute 20 would outlive the order's deadline.
  - A database job (`pg_cron`): not available on all hosted PostgreSQL plans, and outside Prisma.

## R10. Retrying, and at most one success (FR-007, FR-012)

- **Decision**:
  - `startPaymentAttempt(order)` runs only for a `PENDING` card order that isn't `PAID` and is
    before its deadline. It:
    1. expires every `OPEN` attempt at the provider; if one turns out complete, records `PAID` and
       stops;
    2. inserts a new `OPEN` attempt (the partial unique index refuses a second concurrent one,
       which is then reused);
    3. creates the provider session with the attempt id as idempotency key and as metadata on both
       the session and its PaymentIntent;
    4. redirects to the session URL.
  - Stripe sessions expire at `max(deadline, now + 30 min)`, the shortest Stripe allows. The sweep
    (R9) expires them sooner when the order's deadline passes.
  - "Try paying again" is a POST form (`retryPaymentAction`), so it works without JavaScript.
- **Rationale**: expiring an open Stripe session is atomic; after it succeeds, the session can't
  take a payment. With only one open session at a time, two successful charges for one order
  can't happen (SC-003).
- **Alternatives**: reuse the same session for every retry (it can expire before the customer
  returns, and its URL can't be refreshed).

## R11. Switching an unpaid card order to cash on delivery (FR-013)

- **Decision**:
  - `switchToCashAction` takes two steps: `intent=review` returns `confirm` with the cash amount
    and wording, then `intent=confirm` acts.
  - The confirm step locks the order row and expires the open attempts (if one is complete, it
    records `PAID` and refuses the switch with `alreadyPaid`). It then sets `payment_method = CASH_ON_DELIVERY`,
    `payment_status = UNPAID` and `payment_deadline = NULL`, and sends the normal cash
    confirmation email, which the card order never received.
  - Staff can't switch methods; only the customer can.
- **Rationale**: the customer gets exactly one confirmation email per order: on payment for card,
  or at placement or switch for cash (clarification Q3).

## R12. Refund records (clarification Q4, FR-016–FR-018)

- **Decision**: `refund_state` is one of `NONE`, `NEEDED` or `REFUNDED`. The pure rule
  `refundStateAfter` gives:
  - an order that is `PAID` and becomes `CANCELLED` (any actor) gets `NEEDED`;
  - a `succeeded` signal on an order that is already `CANCELLED` gives `PAID` and `NEEDED`;
  - restoring a cancelled order with `NEEDED` gives `NONE` (the order is still paid);
  - restoring a cancelled card order that is not `PAID` (expired by `SYSTEM`, failed, or `REFUNDED`)
    converts it to cash on delivery: `payment_method = CASH_ON_DELIVERY`, `payment_status = UNPAID`,
    `payment_deadline = NULL`, `paid_at`, `payment_reference` and `refunded_at` cleared,
    `refund_state = NONE` (FR-017a). Without this, the expiry sweep would cancel a restored expired
    order again within minutes. Staff are warned on the confirmation step
    (`restoreAsCashWarning`).

  `markRefundedAction` (admin, two steps) moves `NEEDED` to `REFUNDED` and sets `refunded_at`.
  Nothing calls the provider's refund API.
- **Rationale**: no paid cancellation is forgotten, and the records never claim money moved when
  it didn't.

## R13. Emails (clarification Q3, FR-019, FR-020)

- **Decision**:
  - The confirmation email for a card order is sent once, when the order first becomes `PAID`
    (webhook or reconcile, guarded by the `payment_events` insert and the `UNPAID/FAILED → PAID`
    transition). A cash order still gets it at placement, or at the switch (R11).
  - `buildOrderEmailView` gains `payment: { method, status }`. The payment note block reads
    `orders.payment.paidOnline` ("Paid online. Nothing to pay on delivery.") for a paid card
    order, and the existing cash wording otherwise.
  - Status emails add a payment line for card orders.
  - The customer-cancel email for a paid order adds "We'll refund your payment" (FR-018).
  - The status email kind for `SYSTEM` is `cancelledByStore`.
- **Rationale**: it reuses 014's single layout and `after()` sending, with no new email type.

## R14. Review page: choosing the method without JavaScript (FR-001–FR-003)

- **Decision**:
  - The place-order form gets a native radio group `paymentMethod` (`CASH_ON_DELIVERY` checked by
    default, `CARD`) styled like the slot radios.
  - Two text panels follow it. CSS `:has()` (`group-has-[[value=CARD]:checked]:…`) shows the
    matching one, so it works without JavaScript.
  - The cash confirmation box is `required` only inside the cash panel. The server checks
    `codConfirmed` only when the method is cash.
  - The submit button shows both labels, one hidden by the same CSS rule. Its accessible name
    follows the visible label, because the hidden one is `display: none`.
  - The card panel carries the test-mode notice.
- **Rationale**: it keeps 007's "works without JavaScript" rule, and browsers that support `:has`
  (all current ones) need no script.
- **Alternatives**: a separate step page for choosing the method (one more round trip); a client
  component (breaks without JavaScript).

## R15. Amount, currency and language sent to the provider

- **Decision**:
  - The session has one line item, "Zahra Flowers order K7MQ-4T9D", with `unit_amount` set to
    `orders.total_minor` and `currency` set to `orders.currency` in lower case. Items aren't
    listed, so the amount always equals the stored total (constitution VIII).
  - `env.ts` refuses a `STORE_CURRENCY` that Stripe treats as three-decimal (BHD, JOD, KWD, OMR,
    TND) while `PAYMENT_PROVIDER=stripe`, because Stripe requires those amounts to end in 0.
  - The page language is `locale: "en"` for English. For Arabic, `"ar"` is used if Stripe's
    current Checkout locale list includes it; this is to verify during implementation, because
    published lists disagree. Otherwise `"auto"` is used, and the store's Arabic test-mode notice
    and return pages carry the Arabic text.
  - **Verified (T056, 2026-11-22)**: the installed `stripe` 23.2.0 types list no `ar` in
    `Checkout.SessionCreateParams.Locale`, so Arabic customers get `"auto"`
    (`CHECKOUT_LOCALE` in `src/lib/payments/stripe-gateway.ts`).
- **Rationale**: one amount source and no float math. The Arabic gap is outside the store's
  control and is documented.

## R16. Staff view (FR-022–FR-024)

- **Decision**:
  - The admin order list gets a "Payment" column (method plus a status badge, and "Refund needed"
    when set) and a `payment=paid|unpaid|failed` filter in the existing GET form.
  - The admin order page gets a payment panel: method, status, paid time, provider reference,
    deadline while unpaid, attempts (time, outcome, decline code), the refund warning and the
    "Mark as refunded" form.
  - The status confirmation step warns (`unpaidCardWarning`) when moving an `UNPAID` or `FAILED`
    card order to Preparing, Out for delivery or Delivered.
  - The overview shows a count of orders needing a refund.
- **Rationale**: these use 008's patterns (GET filters, two-step forms, `PendingLinkIndicator`).

## R17. Security and logging (FR-005, FR-025)

- **Decision**:
  - New secrets live only in the environment: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
    (`whsec_…`), `PAYMENT_WEBHOOK_SECRET` (fake gateway, at least 32 characters) and
    `CRON_SECRET`.
  - Payment logs (`src/lib/payments/log.ts`) carry order id, order number, attempt id, provider
    references, signal and status only. They never contain names, emails, addresses or card data.
    The store never sees card data.
  - Customer actions check that the order belongs to the session's user (a 404 otherwise). Admin
    actions call `authorizeAdminAction`. The webhook trusts only signatures, and the cron route
    only its bearer secret.

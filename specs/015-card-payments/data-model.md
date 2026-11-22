# Data Model: Online Card Payments (Test Mode)

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

One migration, `prisma/migrations/2026112313xxxx_card_payments/`. The CHECKs and partial unique
indexes below are added by hand to its SQL, as in 010 and 012.

## Enums

| Enum (Prisma → SQL) | Values | Change |
|---|---|---|
| `PaymentMethod` → `payment_method` | `CASH_ON_DELIVERY`, **`CARD`** | add `CARD` |
| **`PaymentStatus`** → `payment_status` | `UNPAID`, `PAID`, `FAILED` | new |
| **`RefundState`** → `refund_state` | `NONE`, `NEEDED`, `REFUNDED` | new |
| `StatusChangeActor` → `status_change_actor` | `STAFF`, `CUSTOMER`, **`SYSTEM`** | add `SYSTEM` (the payment expiry, research R9) |
| **`PaymentAttemptStatus`** → `payment_attempt_status` | `OPEN`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `EXPIRED` | new |
| **`PaymentProvider`** → `payment_provider` | `STRIPE`, `FAKE` | new |

## Order (changed): `orders`

| Field | Column | Type | Rules |
|---|---|---|---|
| `paymentMethod` | `payment_method` | `PaymentMethod` | Existing; `CARD` now possible. Changes only by the customer's switch to cash (R11). |
| `paymentStatus` | `payment_status` | `PaymentStatus` NOT NULL default `UNPAID` | Card orders: from verified signals only (R5). Cash orders: `PAID` exactly while `status = DELIVERED` (R8). `PAID` never goes back for a card order except after a recorded refund and a restore (R12). |
| `paidAt` | `paid_at` | `timestamptz?` | Set together with `PAID`, cleared when leaving `PAID`. CHECK `orders_paid_at_matches`: `(payment_status = 'PAID') = (paid_at IS NOT NULL)`. |
| `paymentReference` | `payment_reference` | `text?` | The provider's PaymentIntent id (`pi_…`) of the successful attempt; card orders only. |
| `paymentDeadline` | `payment_deadline` | `timestamptz?` | `placed_at + 30 min` for card orders while not paid; `NULL` for cash orders. CHECK `orders_deadline_card_only`: `payment_deadline IS NULL OR payment_method = 'CARD'`. |
| `refundState` | `refund_state` | `RefundState` NOT NULL default `NONE` | CHECK `orders_refund_needs_payment`: `refund_state = 'NONE' OR payment_method = 'CARD'`. |
| `refundedAt` | `refunded_at` | `timestamptz?` | CHECK `orders_refunded_at_matches`: `(refund_state = 'REFUNDED') = (refunded_at IS NOT NULL)`. |

**New indexes**:
- `(payment_status, placed_at DESC)` for the admin filter.
- A partial index `orders_payment_due` on `(payment_deadline)` `WHERE status = 'PENDING' AND payment_method = 'CARD' AND payment_status <> 'PAID'`, for the expiry sweep.

**Backfill**: cash orders that are `DELIVERED` become `PAID` with `paid_at` set to the time of
their latest status change to `DELIVERED`, or `updated_at` if there is none. All other orders
become `UNPAID`.

## PaymentAttempt (new): `payment_attempts`

One provider session for one card order.

| Field | Column | Type | Rules |
|---|---|---|---|
| `id` | `id` | `text` (cuid) PK | Also the idempotency key and the metadata `attemptId`. |
| `orderId` | `order_id` | FK → `orders.id` ON DELETE CASCADE | |
| `provider` | `provider` | `PaymentProvider` | Provider used when the attempt was created. |
| `sessionId` | `session_id` | `text?` UNIQUE | Provider session id (`cs_test_…`, or the fake's id). NULL only between insert and session creation. |
| `sessionUrl` | `session_url` | `text?` | The hosted page URL, reused for a repeated "Place order" while `OPEN`. |
| `status` | `status` | `PaymentAttemptStatus` default `OPEN` | `OPEN → SUCCEEDED / FAILED / CANCELLED / EXPIRED`. `FAILED` may still become `SUCCEEDED` (another card on the same page). `SUCCEEDED` is final. |
| `amountMinor` | `amount_minor` | `int` | Copy of `orders.total_minor` at creation. CHECK > 0. |
| `currency` | `currency` | `text` | Copy of `orders.currency`. |
| `paymentIntentId` | `payment_intent_id` | `text?` | Set from events. |
| `failureCode` | `failure_code` | `text?` | Provider decline code, e.g. `card_declined`, `insufficient_funds`. Never a message with card details. |
| `expiresAt` | `expires_at` | `timestamptz` | When the provider session ends (`paymentSessionExpiry`: the order's deadline, but at least 30 minutes from creation). Lets a repeated "Place order" reuse a still-open session, and lets the fake gateway know a session has ended. Added during implementation. |
| `createdAt` / `updatedAt` | | `timestamptz` | |

**Indexes**:
- Partial unique `payment_attempts_one_open` on `(order_id)` `WHERE status = 'OPEN'` (R10).
- Partial unique `payment_attempts_one_success` on `(order_id)` `WHERE status = 'SUCCEEDED'` (FR-007).
- `(order_id, created_at DESC)`.

## PaymentEvent (new): `payment_events`

Records each processed provider event, so duplicates are ignored (FR-026).

| Field | Column | Type | Rules |
|---|---|---|---|
| `id` | `id` | `text` PK | The provider event id (`evt_…` or the fake's id). |
| `provider` | `provider` | `PaymentProvider` | |
| `type` | `type` | `text` | e.g. `checkout.session.completed`. |
| `orderId` | `order_id` | `text?` | From metadata; no FK, because events for unknown orders are recorded and ignored. |
| `receivedAt` | `received_at` | `timestamptz` default now | Rows older than 90 days are deleted by the expiry cron. |

## OrderStatusChange (changed)

`actor` may be `SYSTEM`; `actorUserId` is NULL for it. The existing check that STAFF rows have an
admin id stays.

## State rules (pure, `src/lib/payments/payment-rules.ts`)

```text
Card order payment status
  UNPAID ──failed──▶ FAILED
  UNPAID ──succeeded──▶ PAID
  FAILED ──succeeded──▶ PAID
  PAID   ──any signal──▶ PAID          (FR-026)
  expired / cancelled signals change the attempt only

Cash order payment status (on status change)
  any ──to DELIVERED──▶ PAID
  DELIVERED ──to other──▶ UNPAID

Refund state
  NONE ──order PAID & becomes CANCELLED──▶ NEEDED
  NONE ──succeeded while CANCELLED──▶ NEEDED (and PAID)
  NEEDED ──staff "Mark as refunded"──▶ REFUNDED
  NEEDED ──order restored──▶ NONE (still PAID)

Restoring a cancelled card order that is not PAID (FR-017a)
  CARD, UNPAID | FAILED, or REFUNDED ──restored──▶ CASH_ON_DELIVERY, UNPAID,
      deadline NULL, paid_at / payment_reference / refunded_at NULL, refund NONE

Customer actions on a card order (status PENDING, before the deadline)
  canRetryPayment:  payment_status ∈ {UNPAID, FAILED}
  canSwitchToCash:  payment_status ∈ {UNPAID, FAILED}
  isPaymentOverdue: payment_status ≠ PAID and now ≥ payment_deadline
```

Constants: `PAYMENT_WINDOW_MINUTES = 30`, `EXPIRY_BATCH_SIZE = 50`,
`PAYMENT_EVENT_RETENTION_DAYS = 90`.

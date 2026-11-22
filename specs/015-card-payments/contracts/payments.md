# Contract: Payment Routes, Gateway and Actions

**Feature**: [../spec.md](../spec.md) | **Research**: [../research.md](../research.md)

## Environment (`src/lib/env.ts`, `.env.example`)

| Variable | Rule |
|---|---|
| `PAYMENT_PROVIDER` | `stripe` or `fake`. Required. `fake` is refused when `VERCEL_ENV=production`. |
| `STRIPE_SECRET_KEY` | Required when `stripe`. Must start with `sk_test_` or `rk_test_`; a live key fails at start (FR-008). |
| `STRIPE_WEBHOOK_SECRET` | Required when `stripe`. Starts with `whsec_`. |
| `PAYMENT_WEBHOOK_SECRET` | Required when `fake`. At least 32 characters; signs the fake events. |
| `CRON_SECRET` | Required when `VERCEL_ENV` is set. At least 32 characters. |
| `STORE_CURRENCY` | With `stripe`, a three-decimal currency (BHD, JOD, KWD, OMR, TND) is refused (R15). |

The e2e web server runs with `PAYMENT_PROVIDER=fake` and fixed test secrets.

## Gateway interface (`src/lib/payments/gateway.ts`, server-only)

```ts
type CreateSessionInput = {
  attemptId: string; orderId: string; orderNumber: string;
  amountMinor: number; currency: string; locale: AppLocale;
  successUrl: string; cancelUrl: string; expiresAt: Date; customerEmail: string;
};
type SessionInfo = { sessionId: string; url: string };
type SessionState = { status: "open" | "complete" | "expired"; paid: boolean;
  paymentIntentId: string | null; amountMinor: number; currency: string };

interface PaymentGateway {
  createSession(input: CreateSessionInput): Promise<SessionInfo>;
  retrieveSession(sessionId: string): Promise<SessionState>;
  /** Returns the session's state after trying to expire it ("complete" when it was already paid). */
  expireSession(sessionId: string): Promise<SessionState>;
  /** Throws InvalidSignatureError on a bad or stale signature. */
  parseWebhook(rawBody: string, headers: Headers): ProviderEvent;
}
```

`ProviderEvent` is `{ id, type, attemptId | null, orderId | null, sessionId | null, paymentIntentId | null, amountMinor | null, currency | null, failureCode | null, paid: boolean }`. The pure function `toPaymentSignal(event)` turns it into `succeeded | failed | expired | ignored` (research R5).

Stripe session parameters:
- `mode: "payment"`, `client_reference_id: orderId`;
- `metadata` and `payment_intent_data.metadata` both carry `{ orderId, attemptId, orderNumber }`;
- `expires_at` (R10), `locale` (R15), `customer_email`, and the idempotency key `attemptId`;
- one `line_items` entry with `price_data` set to `{ currency, unit_amount: amountMinor, product_data: { name } }`.

## `POST /api/payments/webhook`

| Case | Response | Effect |
|---|---|---|
| Bad or missing signature, or a timestamp older than 5 min | `400` | Logged `payment webhook rejected` (no body). |
| Event id already in `payment_events` | `200` | None (duplicate). |
| Unknown type, or no matching attempt | `200` | Event recorded, logged `payment event ignored`. |
| `succeeded`, amount and currency match | `200` | Attempt `SUCCEEDED`. Order `PAID` with `paid_at` and `payment_reference`, deadline cleared. Refund `NEEDED` if the order is `CANCELLED`. The confirmation email is scheduled if the order was not `PAID` before. |
| `succeeded`, amount or currency differs | `200` | Attempt `SUCCEEDED`, order unchanged. Logged `payment amount mismatch`; the admin order page shows it. |
| `failed` | `200` | Attempt `FAILED` with `failure_code`. Order `FAILED` unless already `PAID`. |
| `expired` | `200` | Attempt `EXPIRED` if it was `OPEN`. |

Everything except the email runs in one transaction that locks the order row.

## `GET /api/payments/expire` (cron)

- Needs `Authorization: Bearer ${CRON_SECRET}`; anything else gets `401`.
- Runs `expireOverduePayments(now)` (R9) and deletes `payment_events` older than 90 days.
- Returns `200 { expired: n, paid: m }` (counts only).
- `vercel.json` schedules it with `{ "path": "/api/payments/expire", "schedule": "*/5 * * * *" }`.

## Fake gateway page: `/{locale}/payments/test-gateway/{sessionId}`

- Returns 404 unless `PAYMENT_PROVIDER=fake`. Dynamic and `noindex`.
- Shows the order number, the amount through `Price`, and a "Test mode: no real money is taken"
  banner.
- Three buttons, "Pay (test success)", "Decline (test)" and "Cancel", in a form posting to
  `fakeGatewayAction` with `intent=pay|decline|cancel`.
- `pay`: sends a signed `checkout.session.completed` event to the webhook URL, then redirects to
  `success_url`.
- `decline`: sends `payment_intent.payment_failed` (`card_declined`) and stays on the page with a
  "Card declined" notice, like Stripe.
- `cancel`: redirects to `cancel_url` without an event.
- A session that is expired or complete shows "This payment session has ended".
- Tests can call `sendFakeEvent` twice to check duplicate handling.

## Server Actions

All of these validate with Zod, send a hidden `locale`, use no `.bind()`, and return an
`ActionState` stamped with `withNonce` (or redirect).

| Action | File | Input | Result |
|---|---|---|---|
| `placeOrderAction` (changed) | `checkout/actions.ts` | adds `paymentMethod: "CASH_ON_DELIVERY" \| "CARD"`. `codConfirmed` is required only for cash. | Cash: unchanged. Card: the order is placed (or the repeated one found), then `startPaymentAttempt` redirects to the provider. If the provider can't be reached, it redirects to `/orders/{n}?payment=unavailable`. |
| `retryPaymentAction` | `orders/[orderNumber]/actions.ts` | `orderNumber`, `locale` | Owner check, then `canRetryPayment` and the deadline. Starts an attempt and redirects to the provider. Otherwise it redirects to `/orders/{n}?payment=alreadyPaid\|expired\|unavailable`. |
| `switchToCashAction` | same | `orderNumber`, `locale`, `intent=review\|confirm\|keep` | `review` returns `confirm`. `confirm` switches (R11) and redirects to `/orders/{n}?payment=switchedToCash`, or `?payment=alreadyPaid\|expired`. |
| `markRefundedAction` | `admin/orders/actions.ts` | `orderId`, `intent=review\|confirm` | `authorizeAdminAction` runs first. A guarded update `NEEDED → REFUNDED` returns `success`, or `stale` when the state was already changed. |
| `changeOrderStatusAction` (changed) | `admin/orders/actions.ts` | unchanged | The `confirm` state adds `unpaidCardWarning` and `restoreAsCashWarning` flags (R12, R16). |

## Order page query notices (`/{locale}/orders/{n}?payment=…`)

| Value | Notice |
|---|---|
| `returned` | Paid ("Thank you, your payment was received"), or "We're confirming your payment" with a "Check again" link. |
| `cancelled` | "Payment not completed", with retry and switch. |
| `unavailable` | "Online payment isn't available right now", with retry and switch. |
| `alreadyPaid` | "This order is already paid". |
| `expired` | "The time to pay has ended and the order was cancelled". |
| `switchedToCash` | "You'll pay {total} in cash on delivery". |

Unknown values are ignored. No notice changes data; only the actions and verified signals do.

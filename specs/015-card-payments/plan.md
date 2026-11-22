# Implementation Plan: Online Card Payments (Test Mode)

**Branch**: `015-card-payments` | **Date**: 2026-11-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/015-card-payments/spec.md`

## Summary

On the review page, customers choose between paying online by card and cash on delivery. A card
order is placed exactly like a cash order (same checks, stock, slot and limits) as Pending and
Unpaid with a 30-minute payment deadline. The customer is then sent to Stripe Checkout in test
mode. Only verified provider data (signed webhooks, or a server-side session lookup on return)
changes the payment status, and a paid order never moves back. A declined or abandoned payment
can be retried from the order page, or the order can switch to cash. Card orders still unpaid at
the deadline are cancelled automatically by a 5-minute cron plus opportunistic sweeps, which
returns their stock and slot. Cash orders become Paid when they are marked Delivered. Paid orders
that are cancelled get a "refund needed" record until staff mark them refunded by hand. Staff see
the method, status, reference and attempts, and can filter by payment status.

Approach:
- The `stripe` SDK sits behind a four-method gateway interface, with a `fake` gateway for
  offline development and e2e tests. The fake sends real signed events to the store's own webhook.
- Data: new columns on `orders`, plus `payment_attempts` and `payment_events` tables. Partial
  unique indexes allow one open attempt and one successful attempt per order.
- All state rules are pure functions in `src/lib/payments/payment-rules.ts`, unit-tested.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Next.js 16.4.6 (Server Actions, a route handler reading the raw body,
`after()`), next-intl ^4.15.1, Prisma 7.10, Zod 4. **New: `stripe` (official Node SDK, pinned
exactly, server-only)**, justified in research R1.

**Storage**: PostgreSQL 17. `orders` gains six columns. New tables `payment_attempts` and
`payment_events`. New enums `payment_status`, `refund_state`, `payment_attempt_status` and
`payment_provider`; `CARD` is added to `payment_method` and `SYSTEM` to `status_change_actor`.
Hand-written CHECKs and partial unique indexes ([data-model.md](./data-model.md)).

**Testing**: Vitest for the payment rules, signal mapping, deadline and refund rules, env
validation and email payment notes. Playwright e2e against the fake gateway: success, decline then
retry, cancel, switch to cash, expiry, duplicate and forged webhooks, refunds, admin filter and
no-JavaScript review. A manual Stripe test-mode run with the Stripe CLI.

**Target Platform**: Vercel (Node runtime; Vercel Cron for `/api/payments/expire`). Stripe
Checkout hosted pages.

**Project Type**: Web application (single Next.js project).

**Performance Goals**:
- Paid within 2 minutes of the review page (SC-001).
- Webhook-confirmed within 1 minute without a return (SC-002).
- Overdue orders cancelled on the next visit to a sweeping page, and within a day at most (SC-005).
- The webhook answers in under 1 s.

**Constraints**:
- Test mode only: live keys are refused at start.
- No card data ever reaches the store.
- At most one successful payment per order.
- Every form works without JavaScript.
- Logs carry ids only.
- All texts in both languages.
- Amounts are integer minor units from `orders.total_minor`.

**Scale/Scope**: at most 10 orders per store day (007's limit), 1–3 payment attempts per card order,
a few webhook events per attempt.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, RTL | Every new string (method choice, notices, badges, decline reasons, admin labels, emails) is in both message files. Radios and panels use logical utilities. The Stripe page's Arabic support is outside the store's control: the locale is passed when supported, otherwise `auto`, and the store's own pages carry the Arabic text (R15). | Pass |
| II. Type safety, server validation | Zod for every action input (`paymentMethod`, `intent`), the env and the webhook metadata. Provider objects are narrowed into a typed `ProviderEvent`. No `any`. | Pass |
| III. Mobile-first, clear UX | Native radios, two-step confirmations for switching to cash and marking refunded, `PendingLinkIndicator` on links, translated actionable errors (provider unavailable leads to retry or cash). No `loading.tsx`. Works without JavaScript (R14). | Pass |
| IV. Tested commerce logic | Payment state, the cash rule, refund rules, deadline, retry and switch eligibility, and signal mapping are pure functions with unit tests. The webhook and sweep paths are covered by e2e. | Pass |
| V. Built only when needed | Online payments is a listed future phase, and this is its spec. No saved cards, wallets, live mode, automatic refunds or multi-provider routing. The gateway seam has two implementations that are both used (Stripe in deployment, fake in tests), so it isn't speculative. | Pass |
| VI. Secure by default | Secrets only in env. Live keys refused. Signatures verified on the raw body with a timestamp tolerance. The cron route checks a bearer secret. Ownership checks on customer actions, and `authorizeAdminAction` first on admin actions. Card data never touches the store (hosted page). Prisma only, and the hand-written SQL lives only in the migration. | Pass |
| VII. Garden design, content rules | Badges, alerts and buttons come from `src/components/ui/` with theme tokens. The fake gateway page uses the store layout. No new imagery. The card/cash choice uses native radio inputs (like the existing delivery slot radios) styled with theme tokens, which deviates from "UI components MUST use shadcn/ui" and is justified under Complexity Tracking. | Pass (justified deviation) |
| VIII. Single currency, integer prices | The amount sent is `orders.total_minor` in `orders.currency`, with no recomputation. A three-decimal currency is refused with Stripe (R15). Amounts are shown through `Price` and `formatStorePrice`. | Pass |
| Stack & workflow | One new runtime dependency (`stripe`), justified in R1. A Prisma migration, Conventional Commits and the Spec Kit flow. | Pass |

**Post-design re-check** (after Phase 1): the gates still hold. The only cross-feature changes are:
- `applyStatusChange` gains the cash payment status and refund side effects, and a `SYSTEM` actor;
- `statusEmailKind` maps `SYSTEM` to the store wording;
- 014's email view gains a payment field;
- `placeOrder` writes the payment fields.

Each one gets unit tests next to the existing ones.

## Project Structure

### Documentation (this feature)

```text
specs/015-card-payments/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── payments.md      # env, gateway interface, webhook, cron, fake page, actions, notices
│   └── ui.md            # review page, order page, My orders, emails, admin
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                  # enums, Order fields, PaymentAttempt, PaymentEvent
└── migrations/2026112313xxxx_card_payments/       # + CHECKs, partial unique indexes, backfill

src/lib/payments/                                  # new
├── payment-rules.ts          # pure: nextPaymentState, cashPaymentStatusAfter, refundStateAfter,
│                             #   paymentDeadline, isPaymentOverdue, canRetryPayment, canSwitchToCash
├── payment-signal.ts         # pure: toPaymentSignal(ProviderEvent)
├── gateway.ts                # interface + getGateway() by PAYMENT_PROVIDER (server-only)
├── stripe-gateway.ts         # stripe SDK implementation (server-only)
├── fake-gateway.ts           # fake sessions, signing and verification (server-only)
├── payment-store.ts          # startPaymentAttempt, applyProviderEvent, reconcileOpenAttempt,
│                             #   switchToCash, markRefunded (server-only, transactions)
├── payment-expiry.ts         # expireOverduePayments (server-only)
└── log.ts                    # ids-only payment logs

src/lib/env.ts                                     # PAYMENT_PROVIDER, STRIPE_*, PAYMENT_WEBHOOK_SECRET, CRON_SECRET
src/lib/checkout/order-store.ts                    # placeOrder writes method, status, deadline
src/lib/checkout/order-status-store.ts             # cash payment status, refund state, SYSTEM actor
src/lib/checkout/order-status.ts                   # statusEmailKind: SYSTEM → cancelledByStore
src/lib/checkout/order-email-view.ts               # payment in the view
src/lib/email/templates/order-*.ts                 # paid-online note, payment line, refund note
src/lib/admin/order-admin-store.ts                 # payment filter, attempts read, refund counts
src/lib/admin/order-status-rules.ts                # payment filter in orderListQuerySchema

src/app/api/payments/webhook/route.ts              # POST, signed events
src/app/api/payments/expire/route.ts               # GET, cron
src/app/[locale]/payments/test-gateway/[sessionId]/page.tsx + actions.ts   # fake page
src/app/[locale]/checkout/actions.ts               # paymentMethod, card redirect
src/app/[locale]/orders/[orderNumber]/actions.ts   # retryPaymentAction, switchToCashAction
src/app/[locale]/orders/[orderNumber]/page.tsx     # payment section, notices, reconcile on return
src/app/[locale]/admin/orders/actions.ts           # markRefundedAction, status warnings

src/components/checkout/place-order-form.tsx       # method radios and panels
src/components/orders/order-payment.tsx            # new: payment section, retry and switch forms
src/components/orders/payment-status-badge.tsx     # new
src/components/orders/order-list.tsx              # "Waiting for payment" and "Pay now"
src/components/admin/admin-order-payment.tsx       # new: panel, attempts, refund form
src/components/admin/admin-order-table.tsx, order-list-filters.tsx, order-status-form.tsx, admin-stock-panel area (overview)

messages/en.json, messages/ar.json                 # checkout.payment.*, orders.payment.*, admin.orders.payment.*, emails.*
vercel.json                                        # cron
.env.example                                       # new variables

tests/unit/payment-rules.test.ts, payment-signal.test.ts, env-payments.test.ts,
           order-status.test.ts (SYSTEM), order-email-templates.test.ts (payment notes)
tests/e2e/card-payments.spec.ts, admin-payments.spec.ts, helpers/payments.ts
```

**Structure Decision**: a new `src/lib/payments/` module next to `checkout/`, because payments
have their own provider, store and rules. The order-facing pieces (placing, status changes,
emails) keep living in `checkout/` and call into it.

## Complexity Tracking

| Item | Why needed | Simpler alternative rejected because |
|------|-----------|--------------------------------------|
| New runtime dependency `stripe` | Signature verification, typed objects, idempotency (R1). | Raw `fetch` plus hand-made HMAC re-implements security-sensitive code. |
| Fake gateway and its test page | Self-contained e2e and offline development (R2). | Real Stripe in tests needs network, accounts and the CLI. |
| Cron route plus opportunistic sweeps | SC-005 needs a timer; Vercel Hobby cron is daily, so the 5-minute target needs a plan with frequent cron (Pro), and the sweeps (including the cart) cover the rest (R9). | Stripe's `expires_at` alone can't fall below 30 minutes from creation, so a retry would outlive the deadline. |
| Native radios for the payment method instead of the shadcn `RadioGroup` (constitution VII) | The choice must work without JavaScript and switch its text panels and button label with CSS `:has()` on a checked input (R14); the existing delivery slot radios already do this. | shadcn `RadioGroup` renders Radix buttons that need hydration, so without JavaScript nothing can be chosen and no panel can switch. |
| `payment_events` table | Ignores duplicate webhooks without double emails (R7, FR-026). | State rules alone allow a race that sends the email twice. |

# Implementation Plan: Checkout with Cash on Delivery

**Branch**: `007-checkout` | **Date**: 2026-11-16 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/007-checkout/spec.md`

## Summary

Logged-in customers turn their cart into an order. On `/checkout` they enter the recipient,
address, a delivery date and an optional gift message. On `/checkout/review` they check the
summary, tick that the recipient pays cash on delivery, and place the order. The order is saved
as `PENDING` with copied names and prices, the cart is emptied, and the customer lands on the
order's page. A read-only "My orders" page lists their orders.

Technical approach:
- **Steps**: a details form that saves a server-side **checkout draft**, then a review page. Both
  are plain form posts with redirects, so everything works without JavaScript (R1).
- **Dates**: one pure `deliveryWindow(now, STORE_TIME_ZONE)` function decides today, the 14:00
  same-day cut-off and the 60-day limit. It runs on save and again on placement (R2). The picker
  is react-day-picker behind a shadcn-style `Calendar`, with a native date input before
  hydration (R3).
- **Placing**: one transaction that locks the user row, checks the date, the limits (5 pending,
  10 per store day) and the reviewed cart snapshot, then creates the order and items and deletes
  the cart items and draft (R5, R6). A `checkoutKey` makes repeats return the same order.
- **Orders**: random 8-character Crockford order numbers (R4). Lines copy names and price
  (R9). The order page and "My orders" are visible to their owner only.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**:
- Existing: Next.js 16.4.6 (App Router, Server Actions, `redirect`, `refresh`), React 19.3.0
  (`useActionState`, `useFormStatus`), next-intl 4, Prisma 7.10, Better Auth 1.7.23, Zod 4,
  Tailwind CSS 4.3.3, shadcn/ui on `radix-ui` (Popover, new to the project), lucide-react.
- **New runtime dependency**: `react-day-picker` **10.0.2**, pinned exactly, which brings
  `date-fns` ^4.1.0 and `@date-fns/tz` ^1.4.1. Justified in research R3: an accessible, localized,
  RTL-capable calendar that is the base of shadcn/ui's Calendar.

**Storage**: PostgreSQL 17 through Prisma. One new migration, `checkout`, with enums
`order_status` and `payment_method`, tables `checkout_drafts`, `orders` and `order_items`, and
hand-written CHECK constraints ([data-model.md](./data-model.md)).

**Testing**:
- Vitest: `delivery-date.test.ts`, `checkout-schema.test.ts`, `order-rules.test.ts`.
- Playwright: `checkout.spec.ts`, `checkout-access.spec.ts`, `checkout-no-js.spec.ts`,
  `checkout-guards.spec.ts`, `checkout-limits.spec.ts` and `orders.spec.ts`, with axe checks in
  both locales (research R13).

**Target Platform**: Modern evergreen browsers (e2e on Chromium), phones from 360 px up, a Node
server (Vercel).

**Project Type**: Web application (one Next.js app).

**Performance Goals**:
- The confirmation appears within 2 seconds of "Place order" (SC-007): one transaction of about
  10 small statements on at most 50 lines.
- The whole checkout takes under 3 minutes on a phone (SC-001), with two forms and no extra
  pages.

**Constraints**:
- Every step works without JavaScript (FR-030).
- No `loading.tsx` on the new routes (R11).
- Prices only from the database, as integer minor units (Principles II, VIII).
- Dates are the store's calendar dates in `STORE_TIME_ZONE`.
- Recipient data never appears in logs.
- Arabic is right to left, with no letter-spacing.

**Scale/Scope**:
- At most 50 lines per order, 5 pending orders and 10 orders per customer per day.
- New pages: 4 (`/checkout`, `/checkout/review`, `/orders`, `/orders/[orderNumber]`).
- Changed pages and components: 3 (cart summary, login note, account menus).
- 2 Server Actions, about 16 new components, 7 new modules in `src/lib/checkout/`.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | All text is in both message files (contracts/ui-checkout.md), with ICU plurals for the gift-message counter. Order lines copy both `nameEn` and `nameAr`, so an order displays in either language; `localize-order.ts` is the only reader. The calendar gets the locale and `dir`; directional chevrons flip. Dates and times go through next-intl formatters; the order number and phone are `dir="ltr"`. The gift message and notes use `dir="auto"`. Reviewed in both locales (quickstart 10) | ✅ |
| II. Type safety & validation | No `any`. Both actions validate every field with Zod (`checkout-schema.ts`). The client never sends a price or total that is trusted: `reviewedLines` is only compared (R6), and the order total is computed in the transaction from `products.price_minor` | ✅ |
| III. Mobile-first UX | Single-column phone layout first; the summary stacks. Pending states on both submit buttons and on the Checkout and My orders links (no `loading.tsx`, R11). Field-level translated errors with focus on the first invalid field; translated, actionable form errors (limits link to My orders and Contact, a stale date links to Edit). The calendar, checkbox and links are keyboard-usable with translated labels | ✅ |
| IV. Tested commerce logic | Checkout and order creation, totals, delivery date validation and the limits are pure functions in `src/lib/checkout/` (plus 006's `cartTotalMinor`) with unit tests. The transaction is covered end to end, including concurrency (R13) | ✅ |
| V. Built only when needed | No online payment, time slots, fees, coupons, saved addresses, emails, cancellation or admin screens. Seams kept: `OrderStatus` (`PENDING`, plus `DELIVERED`/`CANCELLED` for staff, research R9) and `PaymentMethod` are enums that later features extend; delivery is a date column a time slot can sit beside; the total comes from the one cart total function a discount can plug into. No columns are stored for later features (no order locale, no line slug, R9); the only enum values are the ones code or staff use now | ✅ |
| VI. Secure by default | One new env var, no secrets. Every page and action checks the session on the server; order pages check the owner and return not found otherwise (FR-024). The user-row lock enforces the limits under concurrency. Prisma throughout; the one raw statement is a parameterized `$queryRaw` (`SELECT … FOR UPDATE`). Logs carry ids only (R12). Drafts with personal data expire after 24 hours | ✅ |
| VII. Garden design & content | Product photos in summaries are the existing real photos. New pieces use shadcn/ui (Popover, Calendar, Button, Input, Alert, Card) and theme tokens, with no new colors. No illustrations of people | ✅ |
| VIII. Single currency & integer prices | All amounts are integer minor units. The order stores the configured `STORE_CURRENCY` at placement. Every amount is shown through `Price` (which gains an optional `currency` prop for stored orders) | ✅ |
| Tech stack | Existing stack, plus one justified dependency (react-day-picker with its date-fns peers, R3). Schema change is a committed migration. Configuration stays in environment variables (`STORE_TIME_ZONE`) | ✅ |

**Post-design re-check (after Phase 1)**: ✅ No violations.
- `STORE_TIME_ZONE` is required with no default (R2). Existing `.env.local` files and the Vercel
  project must add it, or the server refuses to start. Quickstart and CLAUDE.md say so.
- Spec 006's "the cart page offers no checkout button" is replaced by 007 FR-003. This is an
  intended change of the earlier spec, not a constitution matter; CLAUDE.md is updated to match.
- `orders.user_id` is `ON DELETE RESTRICT` (R9). There is no account deletion today; the feature
  that adds it must decide how to handle orders.

## Project Structure

### Documentation (this feature)

```text
specs/007-checkout/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R13
├── data-model.md        # Phase 1: schema, constraints, pure functions, read models
├── quickstart.md        # Phase 1: validation guide
├── contracts/
│   ├── routes.md        # Pages, Server Actions, access rules, env, logging
│   └── ui-checkout.md   # Components, message keys, accessibility checks
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 (/speckit-tasks; not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                          # + OrderStatus, PaymentMethod, CheckoutDraft, Order, OrderItem
└── migrations/<timestamp>_checkout/       # new, + CHECK constraints

src/
├── app/[locale]/
│   ├── checkout/
│   │   ├── page.tsx                       # new: details step (dynamic, noindex)
│   │   ├── review/page.tsx                # new: summary + place order
│   │   └── actions.ts                     # new: saveCheckoutDetailsAction, placeOrderAction
│   ├── orders/
│   │   ├── page.tsx                       # new: My orders
│   │   └── [orderNumber]/page.tsx         # new: order confirmation (owner only)
│   └── (auth)/login/page.tsx              # + reason note
├── components/
│   ├── checkout/                          # new: steps, details form, date field, gift field,
│   │                                      #      cart list, summary, place-order form, empty, limit notice
│   ├── orders/                            # new: confirmation, list, empty, status badge, cart count reset
│   ├── cart/cart-summary.tsx              # + Checkout link
│   ├── catalog/price.tsx                  # + optional currency prop
│   ├── auth/login-form.tsx                # + optional reason note above the form
│   ├── layout/account-menu.tsx            # + My orders
│   ├── layout/header-account.tsx          # + My orders (phone menu)
│   ├── style-guide/                       # + checkout and order samples
│   └── ui/{calendar,popover}.tsx          # new shadcn-style wrappers
├── lib/
│   ├── checkout/                          # new
│   │   ├── delivery-date.ts               # pure: window, cut-off, range check
│   │   ├── checkout-schema.ts             # pure: Zod details schema, phone, code-point count
│   │   ├── order-rules.ts                 # pure: order numbers, diff, limits
│   │   ├── localize-order.ts              # one-language OrderView / OrderListItem
│   │   ├── order-store.ts                 # server-only: drafts, placement transaction, reads
│   │   ├── access.ts                      # server-only: requireCustomer
│   │   ├── action-state.ts                # CheckoutActionState and error keys
│   │   └── log.ts                         # ids-only logging
│   └── env.ts                             # + STORE_TIME_ZONE
messages/en.json, messages/ar.json         # checkout.*, orders.*, accountMenu.orders, auth.login.reasons.*, cart.summary.checkout
.env.example, playwright.config.ts         # + STORE_TIME_ZONE
CLAUDE.md                                  # + "Checkout and orders" architecture entry; overview updated

tests/
├── unit/{delivery-date,checkout-schema,order-rules}.test.ts
└── e2e/
    ├── checkout.spec.ts
    ├── checkout-access.spec.ts
    ├── checkout-no-js.spec.ts
    ├── checkout-guards.spec.ts
    ├── checkout-limits.spec.ts            # creates orders for its own users through the DB helper
    ├── orders.spec.ts
    └── helpers/checkout.ts                # fill form, expected dates, DB order helpers
```

**Structure Decision**: The existing single Next.js app. Checkout and order logic gets its own
`src/lib/checkout/`, `src/components/checkout/` and `src/components/orders/` folders, beside
`cart/` and `catalog/`. Routes follow the page pattern in CLAUDE.md.

## Complexity Tracking

No constitution violations to justify.

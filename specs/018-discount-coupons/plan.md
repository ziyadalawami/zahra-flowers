# Implementation Plan: Discount Coupons

**Branch**: `018-discount-coupons` | **Date**: 2026-11-23 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/018-discount-coupons/spec.md`

## Summary

Customers apply one coupon code on the checkout summary. A coupon takes a percentage (optionally
capped by a maximum discount) or a fixed amount off the products subtotal, never the delivery fee.
It has an expiry date, a total usage limit, a per-customer limit and an optional minimum order.
Each way a code can fail gives its own message. The order keeps the discount, and card payments
charge the discounted total. Staff create, edit, disable and enable coupons, and filter orders by
coupon. Cancelling an order gives its use back.

Approach:
- **Storage**: a `coupons` table whose status is derived, a `coupon_attempt_failures` table for
  the 10-in-15-minutes limit, `coupon_id` on the checkout draft, and coupon copies plus
  `discount_minor` on orders, with the total CHECKs changed to include the discount and allow 0
  (research R1, R4, R5, R7, R9).
- **Uses are counted from orders** (not cancelled), like slot bookings, so every cancellation path
  (customer, staff, the payment-expiry sweep) and every restore is handled without new code
  (R2, clarification Q1).
- **One price calculation**: `orderTotals` gains `discountMinor`; the pure `couponDiscountMinor`
  and `evaluateCoupon` in `src/lib/coupons/coupon-rules.ts` decide the amount and the refusal
  reason (R4).
- **Placing the order** locks the coupon row (user → settings → slot → coupon → products), so two
  customers can't take the last use. The discount the customer reviewed is compared with the live
  one and returns `cartChanged` when they differ (R3, R6).
- **Card payments**: the order total is already what the gateway charges; card isn't offered when
  the total is 0 or below the provider's minimum (R10).
- **Admin**: `/admin/coupons` pages with version-guarded writes, plus a `coupon` filter on the
  order list and a restore warning (R11, R12).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Next.js 16.4.6 (Server Actions, `refresh`, `redirect`), next-intl
^4.15.1, Prisma 7.10, Better Auth 1.7.23 (session reads only), Zod 4, shadcn/ui (existing
components only), lucide-react. **No new dependencies.**

**Storage**: PostgreSQL 17. One migration: 2 tables, 1 enum, 7 columns on `orders`, 1 on
`checkout_drafts`, 3 indexes, and hand-added CHECKs including replacing `orders_total_positive`
and `orders_total_parts` ([data-model.md](./data-model.md)).

**Testing**:
- **Vitest**: new `coupon-rules.test.ts`; additions to `order-pricing.test.ts`,
  `payment-rules.test.ts`, `order-status-rules.test.ts`, `messages-parity` (existing).
- **Playwright**: `coupons-checkout.spec.ts`, `coupons-failures.spec.ts`, `coupons-limits.spec.ts`,
  `coupons-admin.spec.ts`, `coupons-no-js.spec.ts`, and `coupons-fee.spec.ts` (changes the delivery
  fee, so it runs in the serial `catalog-mutating` project). Every test creates its own codes.

**Target Platform**: Vercel (Node runtime), modern browsers, phones first.

**Project Type**: Web application (single Next.js project).

**Performance Goals**:
- No change to static or cached pages: coupons only touch dynamic checkout, order and admin pages.
- The review page adds at most one coupon read and two indexed counts; `placeOrder` adds one row
  lock and two counts (`orders(coupon_id, status)` index).
- Applying a code takes one round trip (SC-001: under 15 seconds end to end).

**Constraints**:
- The discount is computed only on the server from database values; the reviewed snapshot is
  compared, never charged (constitution II, 007 R6).
- Integer minor units; percentage discounts floor (constitution VIII).
- Every form works without JavaScript; no `.bind()` on Server Actions in client components.
- The user id never comes from a form; staff writes go through `authorizeAdminAction`.
- Actions that read a customer's orders call `sweepOverduePayments` first (CLAUDE.md "Payments").
- Logs carry ids and coupon codes only (FR-026).

**Scale/Scope**:
- Expected tens of coupons, limits up to 1,000,000 uses.
- 3 new admin pages, 3 new Server Actions (`applyCouponAction`, `saveCouponAction`,
  `setCouponEnabledAction`), changes to `placeOrderAction` and the admin status action.
- About 6 new components; changes to `DeliveryCharges`, `PlaceOrderForm`, the order page and list,
  the admin order list, detail, filters and status form, the admin nav and the confirmation email.
- About 75 message keys per language.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, RTL | Every string in both message files ([contracts/ui-coupons.md](./contracts/ui-coupons.md)). Amounts through `Price`/`formatStorePrice`, codes in `<bdi dir="ltr">` (emails: `isolate()`), logical utilities only. Codes are Latin by design (R14); Arabic-Indic digits typed on an Arabic keyboard are accepted. Coupons are not product data, so there is no bilingual text to store. | Pass |
| II. Type safety, server validation | Zod for `applyCouponAction`, `couponInputSchema`, the admin list and order-list query params, and the extended `reviewedCartSchema`. The discount and total are recomputed on the server from the coupon and cart rows; the client snapshot is only compared. Typed action-state unions, no `any`. | Pass |
| III. Mobile-first, clear UX | Phone-first coupon field under the summary; pending states on Apply, Remove, Place order and admin saves; one translated message per failure with a next step (shortfall amount, "Continue shopping", "try again later"). No `loading.tsx` (links show `PendingLinkIndicator`). Everything works without JavaScript (R8, R11). | Pass |
| IV. Tested commerce logic | Discount maths, rounding, maximum discount, validity reasons, totals with a discount, card minimum, the attempt limit and the restore warning are pure functions with unit tests (FR-027). E2E covers the last-use race, cancellation giving the use back and payment amounts. | Pass |
| V. Built only when needed | Coupons are a listed future phase and now have their own spec. Automatic promotions, gift cards, free-delivery and product-limited coupons are not built. `orderTotals` was isolated by 012 for this plug-in. No unused columns or tables. | Pass |
| VI. Secure by default | Session checked in every action and page; staff pages use `requireAdmin` and `authorizeAdminAction`. The attempt limit stops code guessing; unknown and disabled codes give the same answer. Row locks stop over-use. Prisma only; the `FOR UPDATE` lock is parameterized raw SQL like the existing ones. Logs carry ids and codes only. | Pass |
| VII. Garden design, content rules | Coupons have no imagery and no occasion names; the UI uses shadcn `Input`, `Button`, `Alert`, `Badge`, `Card`, `Table` with theme tokens (success colour for the discount). Nothing religious is introduced. | Pass |
| VIII. Single currency, integers | Every amount (`amount_minor`, `max_discount_minor`, `min_order_minor`, `discount_minor`) is an integer in `STORE_CURRENCY` minor units; admin inputs go through `parseMoneyInput`; the card minimum is looked up by `STORE_CURRENCY`. Percentages use integer floor division. | Pass |

**Post-design re-check (after Phase 1)**: Pass. Two design points to note, neither a violation:
`orders_total_positive` is relaxed to `>= 0` because the spec allows free orders (clarification
Q4), and a restore may count a coupon use beyond its limit, which is what the spec asks for
(clarification Q1, R12). No Complexity Tracking entries.

## Project Structure

### Documentation (this feature)

```text
specs/018-discount-coupons/
├── spec.md
├── plan.md              # this file
├── research.md          # R1–R15
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── routes.md        # review page, actions, admin pages, order filter
│   └── ui-coupons.md    # components, message keys, accessibility
├── checklists/
│   └── requirements.md
└── tasks.md             # /speckit-tasks (not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                         # + Coupon, CouponAttemptFailure, CouponKind; Order and
│                                         #   CheckoutDraft coupon columns
└── migrations/<ts>_discount_coupons/     # generated + hand-added CHECKs (data-model.md)

src/lib/coupons/
├── coupon-rules.ts                       # normalizeCouponCode, couponDiscountMinor, evaluateCoupon,
│                                         #   couponStatus, decideCouponAttempt, limits (pure)
├── coupon-schemas.ts                     # Zod: applyCouponSchema, couponInputSchema, list query
├── coupon-store.ts                       # server-only: findCouponByCode, countCouponUses,
│                                         #   evaluateDraftCoupon, setDraftCoupon, recordFailure,
│                                         #   countRecentFailures
├── coupon-admin-store.ts                 # server-only: listCoupons, readCoupon, createCoupon,
│                                         #   updateCoupon, setCouponEnabled (version-guarded)
├── action-state.ts                       # CouponActionState, error keys
└── log.ts                                # ids and codes only

src/lib/checkout/order-pricing.ts         # + discountMinor
src/lib/checkout/order-rules.ts           # reviewedCartSchema + coupon; diffReviewedCoupon
src/lib/checkout/order-store.ts           # placeOrder step 6a (coupon lock), copies, cardNotAllowed;
│                                         #   readDraft returns couponId; ORDER_SELECT + coupon fields
src/lib/checkout/localize-order.ts        # + discount, couponCode
src/lib/checkout/order-email-view.ts      # + discount, couponCode
src/lib/email/templates/order-confirmation.ts   # + discount row
src/lib/payments/payment-rules.ts         # + CARD_MINIMUM_MINOR, cardPaymentAllowed
src/lib/admin/order-status-rules.ts       # + couponRestoreWarning; orderListQuerySchema + coupon
src/lib/admin/order-admin-store.ts        # + coupon filter, discount fields

src/app/[locale]/checkout/actions.ts      # + applyCouponAction; placeOrderAction coupon handling
src/app/[locale]/checkout/review/page.tsx # coupon evaluation, CouponForm, CouponNotice, cardAllowed
src/app/[locale]/orders/[orderNumber]/page.tsx, orders/page.tsx   # discount display
src/app/[locale]/admin/coupons/page.tsx
src/app/[locale]/admin/coupons/new/page.tsx
src/app/[locale]/admin/coupons/[id]/page.tsx
src/app/[locale]/admin/coupons/actions.ts # saveCouponAction, setCouponEnabledAction
src/app/[locale]/admin/orders/page.tsx, actions.ts   # coupon filter; restore warning

src/components/checkout/
├── coupon-form.tsx, coupon-notice.tsx    # new
├── delivery-charges.tsx                  # + discount row
└── place-order-form.tsx                  # + cardAllowed, nothing-due wording
src/components/orders/order-confirmation.tsx, order-list.tsx   # discount
src/components/admin/
├── admin-coupon-table.tsx, coupon-list-filters.tsx, coupon-form.tsx, coupon-enabled-form.tsx  # new
├── order-list-filters.tsx, admin-order-table.tsx, admin-order-detail.tsx, order-status-form.tsx
└── admin-nav.tsx                         # + Coupons

messages/en.json, messages/ar.json        # checkout.coupon.*, cart.summary.discount*, admin.coupons.*, …

tests/unit/coupon-rules.test.ts           # new; + order-pricing, payment-rules, order-status-rules
tests/e2e/coupons-checkout.spec.ts, coupons-failures.spec.ts, coupons-limits.spec.ts,
  coupons-admin.spec.ts, coupons-no-js.spec.ts, coupons-fee.spec.ts
tests/e2e/helpers/coupons.ts              # createCoupon, setCouponState (direct Prisma writes)
playwright.config.ts                      # coupons-fee in catalog-mutating
```

**Structure Decision**: The store is one Next.js project. Coupon rules and stores get their own
`src/lib/coupons/` folder because the checkout and the admin panel both use them; the customer
UI lives with the checkout components and the staff UI with the other admin components, following
the `lib/<feature>` + `components/<feature>` + `app/[locale]/<route>` layout. CLAUDE.md gets a
**Coupons** entry in Project Overview and Architecture (and loses "There are no coupons yet")
when the feature is implemented.

## Complexity Tracking

No constitution violations to justify.

# Quickstart: Discount Coupons

**Feature**: [spec.md](./spec.md) | **Contracts**: [contracts/](./contracts/) |
**Data model**: [data-model.md](./data-model.md)

## Setup

```bash
docker compose up -d db
npm run db:migrate        # adds coupons, coupon_attempt_failures, the order and draft coupon columns
npm run db:seed           # unchanged; no sample coupons are seeded
npm run dev               # PAYMENT_PROVIDER=fake is easiest for the card scenarios
```

You need two customers, **A** and **B**, and a staff account **S**
(`npm run admin:grant -- s@example.com`). In `/en/admin/delivery`, set a delivery fee of 5.00
so you can see that it's never discounted.

As S, create these coupons in `/en/admin/coupons/new`:

| Code | Type | Value | Other |
|---|---|---|---|
| `SPRING15` | Percentage | 15 | usage 100, per customer 1 |
| `HALF100` | Percentage | 50 | maximum discount 100.00 |
| `TWENTY` | Fixed amount | 20.00 | minimum order 100.00 |
| `LASTONE` | Fixed amount | 5.00 | usage limit 1 |
| `ALLFREE` | Percentage | 100 | — |

## Scenarios

1. **Apply (US1)**: as A, fill a cart with products worth 120.00, go through `/en/checkout` to the
   summary and apply `spring15` (lower case, with spaces around it). The summary shows
   "Discount (SPRING15) −18.00", the fee of 5.00 and a total of 107.00. Repeat on `/ar/...`: the
   code reads left to right inside the Arabic line.
2. **Replace and remove (FR-007)**: apply `HALF100`: it replaces SPRING15 with the "replaced" notice
   and a single discount row. Remove it: the total returns to 125.00.
3. **Maximum discount (clarification Q4)**: with a 300.00 cart, `HALF100` takes 100.00, not 150.00.
4. **Failures (US2)**: with a 60.00 cart, `TWENTY` says it needs 100.00 and 40.00 more; `NOPE`
   says "isn't valid"; a disabled coupon says the same. Set a coupon's expiry date to yesterday
   directly in the database: it says "expired". Each time, an applied coupon stays applied and the
   typed code stays in the field.
5. **Place the order (FR-015–FR-017)**: place A's order with SPRING15 by cash. The order page,
   "My orders" and the confirmation email (in `.outbox/` or the console) show the same discount
   and total. Then try SPRING15 again as A: "You've already used this code".
6. **Card (FR-017)**: as B, apply SPRING15 and pay by card on the test gateway: the amount shown
   there is the discounted total.
7. **Free order (clarification Q4)**: set the delivery fee to 0 and apply `ALLFREE`. The total is
   0.00, only cash on delivery is offered with the "nothing to pay" note, and the order is placed.
8. **Last use (FR-013)**: open the summary with `LASTONE` as A and B in two browsers. Place A's
   order, then B's: B's summary refreshes without the coupon and says it has just been used up.
9. **Cancel and restore (US4, clarification Q1)**: cancel A's `LASTONE` order from the order page;
   B can now apply it and place an order. As S, restore A's order from Cancelled to Pending: the
   confirmation warns that the coupon goes over its limit; confirm, and the coupon list shows
   "2 of 1".
10. **Changed before placing (FR-012)**: as A, apply SPRING15 (on a fresh account), then as S
    disable it, then press "Place order": the order isn't placed, the summary shows no discount
    and explains why.
11. **Admin (US3)**: try a duplicate code in another letter case, a percentage of 120, an expiry
    date in the past and a per-customer limit above the usage limit: each gets its own field error
    and the typed values stay. Edit a used coupon's code: refused. Open the same coupon in two
    tabs and save both: the second is refused as stale. Click a coupon's use count: the order list
    opens filtered by that code, cancelled orders included.
12. **Attempt limit (FR-010)**: try 10 wrong codes within 15 minutes; the 11th try says to try
    again later, even with a valid code.
13. **No JavaScript**: with scripts off, apply, replace and remove a code, place an order, and as
    staff create, edit and disable a coupon.
14. **As a customer**: `/en/admin/coupons` sends a customer home and a guest to log in.

## Automated checks

```bash
npm run typecheck && npm run lint
npx vitest run tests/unit/coupon-rules.test.ts tests/unit/order-pricing.test.ts tests/unit/payment-rules.test.ts
npm run test
npx playwright test tests/e2e/coupons-   # every coupons-*.spec.ts
npm run test:e2e
```

- **Unit**: `coupon-rules.test.ts` covers normalization (case, spaces, Arabic-Indic digits), the
  discount maths (rounding down, maximum discount, fixed cap, never the fee), `evaluateCoupon`'s
  reasons and their order, `couponStatus`, `decideCouponAttempt` and `couponRestoreWarning`.
  `order-pricing.test.ts` adds discounted totals and refuses a discount above the subtotal.
  `payment-rules.test.ts` adds `cardPaymentAllowed`.
- **E2E**: `coupons-checkout.spec.ts` (apply, replace, remove, each failure, place by cash and
  card, last-use race, cancel gives the use back, changed before placing, no JavaScript),
  `coupons-admin.spec.ts` (create, validation, edit, stale edit, lock when used, disable, order
  filter, restore warning, access). Specs that change the delivery fee run in the serial
  `catalog-mutating` project; every test creates its own codes, so the rest run in parallel.
- Placing the same last use from two requests at once is also covered by an e2e test that sends
  both "Place order" posts together and expects exactly one order with the coupon.

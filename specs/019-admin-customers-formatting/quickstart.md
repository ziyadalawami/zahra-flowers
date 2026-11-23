# Quickstart: Admin Customer List and Language Formatting Review

**Feature**: [spec.md](./spec.md) | **Contracts**: [routes](./contracts/routes.md),
[UI](./contracts/ui-customers.md), [formatting](./contracts/formatting.md)

## Prerequisites

```bash
docker compose up -d db
npm run db:migrate          # no new migration in this feature
npm run db:seed
```

`.env.local` with `EMAIL_TRANSPORT=file` and `PAYMENT_PROVIDER=fake` (see CLAUDE.md
"Environment"), then `npm run dev`. Make one verified account an admin:
`npm run admin:grant -- you@example.com`.

## Scenario 1: customer list figures (US1, SC-002)

1. Sign up three customers (A, B, C) and verify them; sign up D and leave it unverified.
2. As A: place a cash order, then as admin set it to Delivered. Place a card order and pay it on
   the test gateway. Place a third cash order and cancel it.
3. As B: place a card order and pay it; as admin cancel it, then "Mark as refunded".
4. Open `/en/admin/customers` as the admin.
   - A: 3 orders, total spent = cash total + card total.
   - B: 1 order, total spent 0.
   - C: 0 orders, 0. D: "Not verified". The admin: "Staff".
5. Choose "Highest spending": A first. "Most orders": A first. "Newest": the latest sign-up
   first. Each choice survives a page change (create 26+ accounts, or use the e2e helper).
6. Open `/ar/admin/customers`: same values, Western digits, Arabic month names in joined dates.

## Scenario 2: search (US2)

`?q=sara`, `?q=SARA`, `?q=سارة`, `?q=example.com`, `?q=%25` (a literal `%`, matches nothing
unless a name contains it), `?q=` + 101 characters (error, full list), `?q=zzzz` ("No customers
match"). Sorting and paging keep `q`. Repeat with JavaScript disabled.

## Scenario 3: customer page (US3)

Open A from the list: details, labels, the same two figures, all three orders newest first with
status and payment badges, each linking to `/admin/orders/{number}`. Open C: "No orders yet".
Open `/en/admin/customers/unknown`: 404. On A's admin order page, the customer name links back.
As a customer or logged out, both pages are refused (SC-006).

## Scenario 4: formatting review (US4)

```bash
npx vitest run tests/unit/message-formatting.test.ts tests/unit/locale-format.test.ts tests/unit/no-direct-formatting.test.ts
npx playwright test tests/e2e/formatting.spec.ts
```

Manual pass in Arabic, following the tables in [contracts/formatting.md](./contracts/formatting.md):
header badge, shop counts and pages, product page (price, lifespan, ratings), cart (stock notice,
totals), checkout (date picker, slots, gift counter, totals), order page (timeline, payment
deadline), My orders, admin overview, orders, products, delivery, coupons, reviews, customers,
and the emails in `.outbox/` (verification, order confirmation, a status email, password
changed). Expect Western digits, Arabic month names, one style per date kind, and amounts and
order numbers that keep their place in the sentence.

## Full gate

```bash
npm run typecheck && npm run lint && npm run test && npm run test:e2e
```

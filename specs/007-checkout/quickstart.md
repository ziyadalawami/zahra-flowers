# Quickstart: Validating Checkout with Cash on Delivery

How to prove the feature works end to end. Contracts: [routes.md](./contracts/routes.md),
[ui-checkout.md](./contracts/ui-checkout.md). Data: [data-model.md](./data-model.md).

## Prerequisites

```bash
docker compose up -d db
# .env.local: add the new required variable (research R2), e.g.
#   STORE_TIME_ZONE=Asia/Riyadh
npm install            # adds react-day-picker 10.0.2 (+ date-fns, @date-fns/tz)
npm run db:migrate     # applies the `checkout` migration
npm run db:seed
```

A missing or invalid `STORE_TIME_ZONE` must stop the server at start with a message naming the
variable.

## Automated checks

```bash
npm run typecheck
npm run lint
npm run test                      # includes delivery-date, checkout-schema, order-rules tests
npx playwright test tests/e2e/checkout*.spec.ts tests/e2e/orders.spec.ts
npm run test:e2e                  # everything, before merging
```

## Manual scenarios

Run `npm run dev` with `EMAIL_TRANSPORT=log` and check each scenario in `/en` and `/ar`.

1. **Guest to checkout** (US2): as a guest, add two products and press **Checkout** on the cart
   page. You should land on login with the checkout note. Log in to an account that already has a
   cart item. Expected: you land on `/checkout` in the same language with the merged cart.
2. **Happy path** (US1):
   - Fill in a recipient other than yourself, a phone with Arabic-Indic digits, an address, a
     date, and a gift message with a line break. Continue.
   - The summary shows everything, the phone in Western digits, and the payment as "Cash on
     delivery, the recipient pays".
   - Press **Place order** without ticking the box: the error appears and no order is created.
   - Tick the box and place the order.
   - Expected: the confirmation page shows an `XXXX-XXXX` number, status Pending and the total;
     the header badge disappears; `/cart` is empty.
3. **Edit details**: on the summary, press **Edit details**. Everything is still filled in. Change
   the city, continue, and the summary shows the new city.
4. **Date rules** (US3): in the picker, days before the earliest date and more than 60 days ahead
   are unavailable. The hint matches the store time: open before 14:00 in `STORE_TIME_ZONE`,
   closed from 14:00. Then, with JavaScript disabled, type a past date: you get a translated
   range error, and your other fields are kept.
5. **Cart changed**: open the summary in two tabs. In tab B, change a quantity on `/cart`. In tab
   A, tick the box and press **Place order**. Expected: no order, a notice naming the product,
   the updated summary, and the box unticked again.
6. **Double submit**: on a slow connection (DevTools throttling), press **Place order** twice
   quickly. Expected: exactly one order exists (check "My orders").
7. **Limits** (FR-020a): use the e2e helper or SQL to give the account 5 `PENDING` orders, then
   open `/checkout`. Expected: the limit notice appears instead of the form, with links to My
   orders and Contact.
8. **My orders** (US5): from the account menu (desktop) and the phone menu, open **My orders**.
   Orders appear newest first and link to their pages. Log in as another customer and open the
   first customer's order URL: you get not found. Do the same logged out: also not found.
9. **No JavaScript** (FR-030): repeat scenario 2 with JavaScript disabled. Every step works with
   form posts, and the date is a native date field.
10. **Arabic and right to left**: the form, calendar (month names, weekday order, chevrons),
    summary and confirmation all read right to left, and the gift message shows in its own
    direction.

## Data checks

```sql
SELECT order_number, status, payment_method, currency, total_minor, delivery_date,
       placed_on_store_date
FROM orders ORDER BY placed_at DESC LIMIT 5;
SELECT name_en, unit_price_minor, quantity FROM order_items WHERE order_id = '<id>';
SELECT count(*) FROM checkout_drafts WHERE user_id = '<user id>';  -- 0 after placing
```

Then change a product's price and delete another product. The order's page and its
`order_items` rows are unchanged; the deleted product's line shows its name without a photo
(FR-027).

## Deployment note

Set `STORE_TIME_ZONE` in the Vercel project settings before deploying. `vercel-build` runs the
migration. No re-seed is needed.

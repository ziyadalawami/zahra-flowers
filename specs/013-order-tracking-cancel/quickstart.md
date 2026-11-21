# Quickstart: Order Status Tracking and Cancellation

**Feature**: [spec.md](./spec.md) | **Contracts**: [contracts/](./contracts/) | **Data model**: [data-model.md](./data-model.md)

## Prerequisites

```bash
docker compose up -d db
npm run db:migrate          # applies order_tracking_cancel
npm run db:seed             # only if the catalog is empty
npm run dev                 # with EMAIL_TRANSPORT=log or file in .env.local
```

You need two verified accounts: a customer, and an admin (`npm run admin:grant -- <email>`).

Check the migration:

```sql
SELECT unnest(enum_range(NULL::order_status));   -- PENDING, PREPARING, OUT_FOR_DELIVERY, DELIVERED, CANCELLED
SELECT actor, count(*) FROM order_status_changes GROUP BY actor;   -- existing rows: STAFF
```

## Scenario 1: staff move an order through every status (US1, US2)

1. As the customer, place an order. Open `/en/orders/{n}`: the timeline shows **Placed** as the current step with its time; the other steps say "Not yet".
2. As the admin, open `/en/admin/orders/{n}` and change the status to **Preparing**, then confirm. Reload the customer page: Placed is done, Preparing is current, and the cancel button is replaced by the "already preparing" note.
3. Change it to **Out for delivery**, then **Delivered**, reloading the customer page each time. Each step shows its time.
4. Change it from Delivered back to **Preparing**. It's allowed, and on the customer page Out for delivery and Delivered show "Not yet" again.
5. On `/en/admin/orders`, filter by each of the five statuses.
6. Repeat steps 1–3 in `/ar/…`: the steps run right to left, and dates use Western digits.

## Scenario 2: customer cancels a Pending order (US3)

1. Set a product's stock to 5 in the admin panel. As the customer, order 2 of it (stock becomes 3) for tomorrow, Morning. Note `/en/admin/delivery`'s booking count for that slot.
2. Open the order and choose **Cancel order**. The confirmation shows the number, date and slot. Choose **Keep order**: nothing changes.
3. Choose **Cancel order**, then **Yes, cancel order**. You land on `?notice=cancelled`, the badge says Cancelled, and the timeline shows Placed done, then "Cancelled · {time} · Cancelled by you".
4. Check that the stock is 5 again, the slot's booking count dropped by 1, and the admin history shows "Customer".
5. Use the browser back button and resubmit: you see "This order is already cancelled", and the stock is still 5.
6. Turn JavaScript off and repeat steps 2–3 on a new order. Every step works through page posts.

## Scenario 3: refusals (US3, Edge Cases)

1. Open a Pending order in tab A. In tab B (admin), move it to Preparing. In tab A, choose Cancel order: you get "can no longer be cancelled online: it's now Preparing".
2. Do the same with the confirmation panel already open in tab A, then confirm: same message, and nothing changes.
3. As another customer, post `cancelOrderAction` with the first customer's order number (for example with a copied form). You land on the 404 page.
4. Log out in another tab and confirm a cancellation: you're sent to log in with `next=/orders/{n}`.

## Scenario 4: stock and limits (US4)

1. Product stock 10: order 3 (stock 7). As the admin, change it to Preparing, then Cancelled. The confirmation says the items will **not** go back to stock, and after confirming the stock is still 7.
2. Restore it to Pending: the stock is still 7 (nothing was returned).
3. Place 5 orders and move them to a mix of Pending, Preparing and Out for delivery. `/en/checkout` shows the limit notice. Mark one Delivered: the form is back.

## Automated checks

```bash
npm run typecheck && npm run lint
npx vitest run tests/unit/order-status.test.ts tests/unit/order-status-rules.test.ts tests/unit/order-rules.test.ts tests/unit/messages-parity.test.ts
npx playwright test tests/e2e/order-tracking.spec.ts tests/e2e/order-cancel.spec.ts tests/e2e/order-cancel-race.spec.ts tests/e2e/admin-orders.spec.ts tests/e2e/stock-orders.spec.ts
npm run test && npm run test:e2e     # full suites before merging
```

Expected: everything passes. `order-cancel-race.spec.ts` checks the concurrent customer-cancel/admin-change race: exactly one change is recorded, and the stock matches the rule in [data-model.md §4](./data-model.md#4-status-transitions-and-stock).

Stop any server you started on port 3000 when done.

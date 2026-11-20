# Quickstart: Validating Delivery Time Slots and Delivery Fee

**Feature**: `012-delivery-slots-fee` | Details: [data-model.md](./data-model.md),
[contracts/routes-and-actions.md](./contracts/routes-and-actions.md),
[contracts/ui-delivery.md](./contracts/ui-delivery.md)

## Setup

```bash
docker compose up -d db
npm run db:migrate        # applies <timestamp>_delivery_slots_fee (slots, settings, order columns)
npm run dev               # or: npm run build && npm run start
npm run admin:grant -- you@example.com
```

Check the migration in psql. Each query should return 0 rows:

```sql
SELECT id FROM orders WHERE subtotal_minor <> total_minor OR delivery_fee_minor <> 0;  -- backfill
SELECT id FROM orders WHERE delivery_slot IS NOT NULL;                                -- older orders
```

and these return the starting values (FR-002, FR-011):

```sql
SELECT key, start_minute, end_minute, capacity, enabled FROM delivery_slots ORDER BY position;
-- MORNING 540 720 10 t | AFTERNOON 720 960 10 t | EVENING 960 1200 10 t
SELECT fee_minor, version FROM delivery_settings;   -- 0 | 1
```

Each of these must fail with the named CHECK:

```sql
UPDATE delivery_slots SET capacity = 1000 WHERE key = 'MORNING';        -- delivery_slots_capacity_range
UPDATE delivery_slots SET start_minute = 725 WHERE key = 'MORNING';     -- delivery_slots_time_range
INSERT INTO delivery_settings (id, fee_minor, version) VALUES (2, 0, 1); -- delivery_settings_single_row
UPDATE orders SET delivery_fee_minor = 100 WHERE id = (SELECT id FROM orders LIMIT 1); -- orders_total_parts
```

## Scenarios

### US1: choose a slot (P1)

1. Log in as a customer with a non-empty cart, open `/en/checkout`.
2. Pick tomorrow; check the three slots show with times; choose Afternoon; continue.
3. The review page shows "Afternoon, 12:00 PM – 4:00 PM" under the date. Place the order; the
   order page and "My orders" show it.
4. Repeat in `/ar/…`: slot names in Arabic, Western digits, layout mirrored.
5. JavaScript off: the radios work, a full slot sent by hand returns the `slotFull` field error.
6. Send the form with no slot: "Choose a delivery time" next to the slot group, all else kept.

### US2: capacity (P1)

1. In `/en/admin/delivery`, set Morning's capacity to 1. Pick a date 55 days ahead.
2. Customer A orders that date, Morning. Customer B opens checkout: Morning on that date shows
   "Fully booked" and can't be chosen.
3. Set capacity 1 for all three slots and fill them; the calendar shows the date as "Fully booked".
4. Cancel A's order in the admin panel; Morning is open again for B on reload.
5. Race: with capacity 1, have two customers press Place order together (the e2e spec uses
   parallel browser contexts). Exactly one order exists:
   ```sql
   SELECT count(*) FROM orders WHERE delivery_date = '<date>' AND delivery_slot = 'MORNING' AND status <> 'CANCELLED';  -- 1
   ```
   The other customer lands on `/checkout?notice=slotFull` with the slot cleared and the rest kept.
6. Restore the cancelled order to Pending while the slot is full: the confirmation warns, the
   change succeeds, and the slot stays "Fully booked".

### US3: delivery fee (P1)

1. Set the fee to 5.00. The cart page shows Subtotal, Delivery fee 5.00 and Total +5.00.
2. The review page and the cash confirmation name the total with fee. Place the order.
3. Change the fee to 7.00: the placed order still shows 5.00.
4. Open the review page, change the fee in another tab, press Place order: no order; the summary
   refreshes with "The delivery fee is now 7.00".
5. Set the fee to 0: "Free delivery", total = subtotal.

### US4: admin Delivery page (P2)

1. Change Evening to 17:00–21:00, capacity 4, fee 7.50; save; the checkout shows them.
2. Switch Morning off: checkout shows it "Not available"; its existing orders still show it.
3. Refused with field errors, nothing saved: capacity −1, `abc`, Afternoon starting 11:00 (overlaps
   Morning), Evening ending before it starts, fee `2.555`, fee `1000.01`.
4. Open the page in two tabs, save in one, then save in the other: "This page is out of date".
5. As a customer, open `/en/admin/delivery`: sent home; posting the form returns `forbidden`.
6. The 7-day table shows "n / capacity" per slot and a "Full" label on full cells.

### US5: admin order filter (P3)

1. Place orders for tomorrow Morning and tomorrow Evening.
2. `/en/admin/orders?date=<tomorrow>&slot=morning` lists only the morning order; `slot=none`
   lists only older orders. Works without JavaScript.

### Same-day rule (unit-tested, FR-003a)

Not reliably testable end to end (it depends on the clock). Check by hand if convenient: in
`/admin/delivery`, set a slot to start less than 2 hours from the current store time; that slot
shows "Too late for today" for today, and the hint lists only the slots still open.

## Automated checks

```bash
npm run typecheck
npm run lint
npm run test       # delivery-slots, order-pricing, delivery-settings-input, extended order-rules,
                   # order-status-rules, checkout-schema, delivery-date, messages-parity
npm run test:e2e   # new: delivery-slots, slot-capacity, delivery-fee, admin-delivery,
                   # admin-order-slot-filter; existing checkout specs pick a slot via the helper
```

Stop any server left on port 3000 afterwards.

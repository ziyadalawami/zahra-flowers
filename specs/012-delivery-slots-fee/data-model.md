# Data Model: Delivery Time Slots and Delivery Fee

See [research.md](./research.md) for the reasons behind each choice. All money is in the store
currency's smallest unit (constitution VIII); all times are minutes after midnight in the
store's time zone.

## 1. Migration `delivery_slots_fee`

One Prisma migration, with the CHECKs, the backfill and the starting rows added by hand:

1. `CREATE TYPE "DeliverySlotKey" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING');`
2. Create `delivery_slots` and insert the three starting rows (FR-002):

   | key | position | start_minute | end_minute | capacity | enabled |
   |-----|----------|--------------|------------|----------|---------|
   | MORNING | 1 | 540 (09:00) | 720 (12:00) | 10 | true |
   | AFTERNOON | 2 | 720 (12:00) | 960 (16:00) | 10 | true |
   | EVENING | 3 | 960 (16:00) | 1200 (20:00) | 10 | true |

3. Create `delivery_settings` and insert `(id 1, fee_minor 0, version 1)` (FR-011).
4. `orders`: add `subtotal_minor INTEGER`, backfill `= total_minor`, then `SET NOT NULL`; add
   `delivery_fee_minor INTEGER NOT NULL DEFAULT 0`; add `delivery_slot "DeliverySlotKey"`,
   `slot_start_minute INTEGER`, `slot_end_minute INTEGER` (nullable; older orders keep null).
5. `checkout_drafts`: add `delivery_slot "DeliverySlotKey"` (nullable; older drafts must choose).
6. CHECKs and the index listed below.

## 2. `DeliverySlot` (new, table `delivery_slots`)

| Field | Type | Rules |
|-------|------|-------|
| `key` | `DeliverySlotKey` | Primary key. Exactly the three enum values; never inserted or deleted by the app. |
| `position` | `Int` | 1, 2, 3; display order. Fixed. |
| `startMinute` | `Int` (`start_minute`) | CHECK `delivery_slots_time_range`: `start_minute >= 0 AND end_minute <= 1410 AND start_minute < end_minute AND start_minute % 30 = 0 AND end_minute % 30 = 0`. |
| `endMinute` | `Int` (`end_minute`) | See above. |
| `capacity` | `Int` | CHECK `delivery_slots_capacity_range`: 0–999. Orders per day. |
| `enabled` | `Boolean` | Off = never available (FR-003). |
| `updatedAt` | `DateTime` | `@updatedAt`. |

Cross-slot rule (in order, no overlap, FR-018) is checked in `delivery-settings-input.ts`, not in
the database, because a CHECK can't see other rows.

## 3. `DeliverySettings` (new, table `delivery_settings`)

| Field | Type | Rules |
|-------|------|-------|
| `id` | `Int` | Primary key; CHECK `delivery_settings_single_row`: `id = 1`. |
| `feeMinor` | `Int` (`fee_minor`) | CHECK `delivery_settings_fee_range`: `fee_minor >= 0`. The upper limit (1,000.00 in the store currency) depends on `STORE_CURRENCY`, so it is checked in code. |
| `version` | `Int` | Starts at 1, `+ 1` on every save of the Delivery page (slots or fee). Stale-save guard (FR-020). |
| `updatedAt` | `DateTime` | `@updatedAt`. |

## 4. `Order` (extended)

| Field | Type | Rules |
|-------|------|-------|
| `subtotalMinor` | `Int` (`subtotal_minor`) | Sum of line totals. New orders: from `orderTotals`. Backfilled from `total_minor`. |
| `deliveryFeeMinor` | `Int` (`delivery_fee_minor`) | Copy of `delivery_settings.fee_minor` at placement. Default 0 (older orders, FR-015). CHECK `orders_delivery_fee_nonnegative`: `>= 0`. |
| `totalMinor` | `Int` | Unchanged column; now subtotal + fee. CHECK `orders_total_parts`: `total_minor = subtotal_minor + delivery_fee_minor`. `orders_total_positive` stays. |
| `deliverySlot` | `DeliverySlotKey?` (`delivery_slot`) | The booked slot; null for orders before this feature. |
| `slotStartMinute` | `Int?` (`slot_start_minute`) | Copy of the slot's start at placement (FR-021). |
| `slotEndMinute` | `Int?` (`slot_end_minute`) | Copy of the slot's end at placement. |

CHECK `orders_slot_complete`: `(delivery_slot IS NULL AND slot_start_minute IS NULL AND
slot_end_minute IS NULL) OR (delivery_slot IS NOT NULL AND slot_start_minute IS NOT NULL AND
slot_end_minute IS NOT NULL)`.

New index `@@index([deliveryDate, deliverySlot, status])` for booking counts (research R3) and the
admin date filter.

No relation from `Order.deliverySlot` to `DeliverySlot`: it is the enum value itself, and the
order keeps its own copy of the times.

## 5. `CheckoutDraft` (extended)

| Field | Type | Rules |
|-------|------|-------|
| `deliverySlot` | `DeliverySlotKey?` (`delivery_slot`) | Set by the details form; null for older drafts and after a "slot unavailable" refusal (research R5). The review page redirects to `/checkout` while it is null. |

## 6. Derived values (pure functions, never stored)

`src/lib/checkout/delivery-slots.ts`:

- `SAME_DAY_LEAD_MINUTES = 120`.
- `SlotStatus = "available" | "off" | "tooLate" | "full"`.
- `slotStatus({ date, slot, now, booked })`: precedence `off`, then `tooLate` (only for today,
  `now.minute > startMinute − 120`), then `full` (`booked >= capacity`), else `available`.
- `slotLastOrderMinute(slot)`: `startMinute − 120`, for the hint (FR-003b; may be negative, then
  the slot is never orderable on the same day and the hint omits it).
- `dayStatus(statuses)`: `available` when any slot is available; `full` when none is and at least
  one is `full`; `closed` otherwise.
- `bookingKey(date, slot)` and `bookingCounts(rows)`: the `groupBy` result as a lookup.

`src/lib/checkout/order-pricing.ts`:

- `orderTotals({ lines, deliveryFeeMinor })` → `{ subtotalMinor, deliveryFeeMinor, totalMinor }`.

`src/lib/admin/order-status-rules.ts`:

- `slotOverflowOnRestore({ from, to, hasSlot, booked, capacity })`: true when a Cancelled order
  moves to Pending or Delivered, has a slot, and `booked >= capacity` (FR-022 warning).

## 7. State and lifecycle

- **Slot booking** is a fact about orders, not a stored state: an order holds a place while its
  status is Pending or Delivered, and frees it when Cancelled. Restoring takes the place again,
  even above capacity (FR-022).
- **Draft slot**: null → chosen (details form) → cleared (slot unavailable at placement) → chosen
  again. Deleted with the draft when the order is placed.
- **Delivery settings**: every save bumps `version`; a save with an older version is refused.
- Placed orders never change their subtotal, fee, total, slot or slot times.

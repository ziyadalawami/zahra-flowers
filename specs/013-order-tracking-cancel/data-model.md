# Data Model: Order Status Tracking and Cancellation

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

## 1. Migration `order_tracking_cancel`

One Prisma migration, with hand-checked SQL:

| Change | SQL (outline) | Why |
|--------|---------------|-----|
| Two new statuses | `ALTER TYPE order_status ADD VALUE 'PREPARING' BEFORE 'DELIVERED';` `ALTER TYPE order_status ADD VALUE 'OUT_FOR_DELIVERY' BEFORE 'DELIVERED';` | FR-001, R1. Not used in the same transaction. |
| Actor enum | `CREATE TYPE status_change_actor AS ENUM ('STAFF', 'CUSTOMER');` | R2 |
| Actor column | `ALTER TABLE order_status_changes ADD COLUMN actor status_change_actor NOT NULL DEFAULT 'STAFF';` then `ALTER COLUMN actor DROP DEFAULT;` | Backfills every existing row as staff (all were made through 008), then forces new rows to say who made them. |

No index changes: the timeline reads one order's changes through the existing `(order_id, changed_at DESC)` index. No seed changes.

## 2. Prisma schema changes

```prisma
enum OrderStatus {
  PENDING
  PREPARING
  OUT_FOR_DELIVERY
  DELIVERED
  CANCELLED

  @@map("order_status")
}

enum StatusChangeActor {
  STAFF
  CUSTOMER

  @@map("status_change_actor")
}

model OrderStatusChange {
  // … existing fields …
  /// Who made the change (specs/013-order-tracking-cancel research R2). `changedById` is the admin
  /// for STAFF and the order's customer for CUSTOMER.
  actor StatusChangeActor
}
```

`Order` itself is unchanged. `stockHeld` keeps its 011 meaning: true while the order's units are out of stock.

## 3. Entities

### Order (exists)

| Field | Use in this feature |
|-------|---------------------|
| `status` | Five values. **Open** = Pending, Preparing, Out for delivery. |
| `placedAt` | The time shown on the timeline's Placed step. |
| `stockHeld` | Decides whether cancelling returns stock and whether restoring takes it again (§4). |
| `userId` | Scopes the customer's cancellation (`WHERE order_number = ? AND user_id = ? AND status = 'PENDING'`). |

### Order status change (exists, gains `actor`)

| Field | Notes |
|-------|-------|
| `fromStatus`, `toStatus` | As today; any of the five. |
| `actor` | `STAFF` or `CUSTOMER`, NOT NULL, no default. |
| `changedById` | Admin or customer user id; set to null if that account is deleted later. |
| `changedAt` | The time shown on the timeline step for `toStatus`. |

A customer can only create `PENDING → CANCELLED` rows with `actor = CUSTOMER`. Staff create rows for any pair with `actor = STAFF`. Placement creates no row: the Placed step uses `placedAt`.

## 4. Status transitions and stock

**Staff**: any status to any other (`canChangeStatus`: `from !== to`), after the two-step confirmation and the stale check. **Customer**: only `PENDING → CANCELLED`, for their own order (`canCustomerCancel`).

Stock effect (`stockEffect`, unchanged logic, now proven for all five statuses):

| From → To | `stockHeld` before | Effect | `stockHeld` after | Staff confirmation note |
|-----------|--------------------|--------|-------------------|-------------------------|
| Pending → Cancelled (staff or customer) | true | **release** | false | "Items will go back to stock" |
| Preparing / Out for delivery / Delivered → Cancelled | true | none | true | "Items will **not** go back to stock" (`stockNoRestock`) |
| Cancelled → any other | false | **take** (refused with `stockShort` when short) | true | "Items will be taken from stock again" |
| Cancelled → any other | true | none | true | none |
| Any of Pending, Preparing, Out for delivery, Delivered → another of them | true | none | true | none |

`stockHeld` is false only for orders cancelled from Pending, so the "any other → Cancelled" rows always start with `stockHeld` true.

**Restore into a full slot** (012) still warns on the confirm step when going from Cancelled to any of the four other statuses.

## 5. Counting rules

| Count | Statuses counted | Change |
|-------|------------------|--------|
| Open-orders limit (5 per customer) | Pending, Preparing, Out for delivery | **Was Pending only** (clarification). |
| Orders per store day (10) | Every order placed that day, any status | Unchanged. |
| Slot bookings | Every status except Cancelled | Unchanged; a customer cancellation frees the slot. |
| "Most popular" | Every status except Cancelled, last 90 days | Unchanged. |

## 6. Timeline view (derived, not stored)

`buildOrderTimeline({ placedAt, status, changes })` → `OrderTimeline` (R5):

```text
OrderTimeline = {
  steps: [{ status: PENDING | PREPARING | OUT_FOR_DELIVERY | DELIVERED,
            state: "done" | "current" | "upcoming",
            at: Date | null }],          // upcoming steps omitted when cancelled
  cancelled: null | { at: Date | null, by: "customer" | "store" | null }
}
```

- The reached step is `status`, or for Cancelled the `fromStatus` of the latest change into Cancelled (Pending if none).
- `at` is the latest `changedAt` into that status. For Pending it falls back to `placedAt`. A status with no recorded change into it has `at = null`.
- `by` is the actor of the latest change into Cancelled, or null when there is no record.

Worked examples:

| Recorded history | Current | Steps (P, Pr, O, D) | Cancelled |
|------------------|---------|---------------------|-----------|
| none | Pending | current@placed, up, up, up | null |
| P→Pr t1, Pr→O t2 | Out for delivery | done@placed, done@t1, current@t2, up | null |
| P→O t1 | Out for delivery | done@placed, done@null, current@t1, up | null |
| P→Pr t1, Pr→O t2, O→Pr t3 | Preparing | done@placed, current@t3, up, up | null |
| P→C t1 (customer) | Cancelled | done@placed | {t1, customer} |
| P→Pr t1, Pr→C t2 (staff) | Cancelled | done@placed, done@t1 | {t2, store} |
| none (changed outside the panel before 008) | Delivered | done@placed, done@null, done@null, done@null | null |
| none | Cancelled | done@placed | {null, null} |

## 7. Customer cancellation result

`cancelOrderByCustomer({ userId, orderNumber })` → one of:

| Result | When | Writes |
|--------|------|--------|
| `cancelled` (+ `restocked` product ids, `productIds`) | Was Pending, belongs to the user | status, `stock_held = false`, stock, one change row (`CUSTOMER`) |
| `alreadyCancelled` | Belongs to the user, already Cancelled (double submit, or staff cancelled it) | nothing |
| `notCancellable` (+ `currentStatus`) | Belongs to the user, Preparing / Out for delivery / Delivered | nothing |
| `notFound` | Unknown number or someone else's order | nothing |

# Data Model: Checkout with Cash on Delivery

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

One migration, `checkout`, adds two enums and three tables, plus hand-written CHECK constraints.
Naming follows the constitution: Prisma models PascalCase, fields camelCase, tables and columns
snake_case via `@@map`/`@map`.

## Prisma schema additions

```prisma
// Feature 007-checkout (data-model.md). Orders copy names and prices at placement, so later
// catalog changes never alter them (FR-027).

/// Code only ever sets PENDING. Staff move orders to DELIVERED or CANCELLED directly in the
/// database until order management exists, which also frees the pending limit (research R9).
enum OrderStatus {
  PENDING
  DELIVERED
  CANCELLED

  @@map("order_status")
}

enum PaymentMethod {
  CASH_ON_DELIVERY

  @@map("payment_method")
}

/// Validated delivery details waiting to be confirmed (research R1). One per user; expires 24 h
/// after its last change; deleted when the order is placed.
model CheckoutDraft {
  id                String   @id @default(cuid())
  userId            String   @unique @map("user_id")
  /// Random UUID, kept across edits; becomes `Order.checkoutKey` (research R5).
  checkoutKey       String   @unique @map("checkout_key")
  recipientName     String   @map("recipient_name")
  recipientPhone    String   @map("recipient_phone")
  recipientIsBuyer  Boolean  @map("recipient_is_buyer")
  addressStreet     String   @map("address_street")
  addressArea       String   @map("address_area")
  addressCity       String   @map("address_city")
  addressNotes      String?  @map("address_notes")
  deliveryDate      DateTime @db.Date @map("delivery_date")
  giftMessage       String?  @map("gift_message")
  createdAt         DateTime @default(now()) @map("created_at")
  updatedAt         DateTime @updatedAt @map("updated_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([updatedAt])
  @@map("checkout_drafts")
}

/// A placed order (spec Key Entity "Order").
model Order {
  id                String        @id @default(cuid())
  /// 8 Crockford Base32 characters, no I/L/O/U (research R4). Shown as XXXX-XXXX.
  orderNumber       String        @unique @map("order_number")
  /// The draft's key; a repeated "Place order" finds this order instead of creating one (FR-020).
  checkoutKey       String        @unique @map("checkout_key")
  userId            String        @map("user_id")
  status            OrderStatus   @default(PENDING)
  paymentMethod     PaymentMethod @default(CASH_ON_DELIVERY) @map("payment_method")
  /// STORE_CURRENCY when the order was placed (research R9).
  currency          String
  /// Sum of item unit price × quantity, minor units (FR-016, constitution VIII).
  totalMinor        Int           @map("total_minor")
  recipientName     String        @map("recipient_name")
  recipientPhone    String        @map("recipient_phone")
  /// "I'm the recipient": changes the wording of the cash-on-delivery text only.
  recipientIsBuyer  Boolean       @map("recipient_is_buyer")
  addressStreet     String        @map("address_street")
  addressArea       String        @map("address_area")
  addressCity       String        @map("address_city")
  addressNotes      String?       @map("address_notes")
  /// Calendar date in the store's time zone (research R2).
  deliveryDate      DateTime      @db.Date @map("delivery_date")
  giftMessage       String?       @map("gift_message")
  placedAt          DateTime      @default(now()) @map("placed_at")
  /// The store's calendar day at placement, for the daily limit (FR-020a, research R9).
  placedOnStoreDate DateTime      @db.Date @map("placed_on_store_date")
  updatedAt         DateTime      @updatedAt @map("updated_at")

  user  User        @relation(fields: [userId], references: [id], onDelete: Restrict)
  items OrderItem[]

  @@index([userId, placedAt(sort: Desc)])
  @@index([userId, status])
  @@index([userId, placedOnStoreDate])
  @@map("orders")
}

/// One product in an order, copied at placement (spec Key Entity "Order line").
model OrderItem {
  id             String   @id @default(cuid())
  orderId        String   @map("order_id")
  /// Null once the product is deleted; the copied fields below remain (FR-027).
  productId      String?  @map("product_id")
  nameEn         String   @map("name_en")
  nameAr         String   @map("name_ar")
  unitPriceMinor Int      @map("unit_price_minor")
  quantity       Int
  /// Cart order at placement; lines are shown in this order.
  position       Int

  order   Order    @relation(fields: [orderId], references: [id], onDelete: Cascade)
  product Product? @relation(fields: [productId], references: [id], onDelete: SetNull)

  @@unique([orderId, position])
  @@index([productId])
  @@map("order_items")
}
```

Back-relations: `User.checkoutDraft CheckoutDraft?`, `User.orders Order[]`, and
`Product.orderItems OrderItem[]`.

### Hand-written SQL in the migration

```sql
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_positive" CHECK ("total_minor" > 0);
ALTER TABLE "orders" ADD CONSTRAINT "orders_number_format"
  CHECK ("order_number" ~ '^[0-9A-HJKMNP-TV-Z]{8}$');
ALTER TABLE "orders" ADD CONSTRAINT "orders_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$');
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_quantity_range"
  CHECK ("quantity" BETWEEN 1 AND 10);
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_price_positive"
  CHECK ("unit_price_minor" > 0);
```

Field lengths are enforced by the Zod schema (research R8), not the database, as in 002 and 006.

## Validation rules (from the spec)

| Field | Rule | Spec |
|-------|------|------|
| `recipientName` | Trimmed, 1–100 code points, one line; filled from the account name when `recipientIsBuyer` and empty | FR-005, FR-006, FR-008 |
| `recipientPhone` | Normalized (Latin digits; spaces, dashes and directional marks removed), `^\+?\d{7,15}$` | FR-007 |
| `addressStreet` | Trimmed, 1–200, one line | FR-005, FR-008 |
| `addressArea` | Trimmed, 1–100, one line | FR-005, FR-008 |
| `addressCity` | Trimmed, 1–100, one line | FR-005, FR-008 |
| `addressNotes` | Optional; trimmed, ≤ 300, line breaks allowed; empty → null | FR-005, FR-008 |
| `deliveryDate` | Real `YYYY-MM-DD` date in `[earliest, latest]` of `deliveryWindow(now)`; checked on save and again on placement | FR-011, FR-012 |
| `giftMessage` | Optional; CRLF → LF, trimmed, ≤ 250 code points; empty or blank → null | US4, FR-008 |
| `codConfirmed` | Must be ticked on the review form; not stored | FR-015a |
| Cart | Non-empty; every line still exists and matches the reviewed snapshot | FR-004, FR-018 |
| Limits | < 5 `PENDING` orders and < 10 orders with `placedOnStoreDate = today` before placing | FR-020a |

## State

```text
Cart (006) ──save details──▶ CheckoutDraft ──place order (one transaction)──▶ Order[PENDING]
                                 │                                               │
                                 └─ expires after 24 h                           └─ cart items deleted,
                                                                                    draft deleted
```

- `Order.status` starts as `PENDING`, and no code in this feature changes it (FR-026). Until order
  management exists, staff set `DELIVERED` or `CANCELLED` directly in the database (spec
  Assumptions). Either one frees a slot under the 5-pending limit.
- An order is never edited after creation, apart from `status` by staff.

## Pure functions (`src/lib/checkout/`, no Next or Prisma imports)

| Function | File | Purpose |
|----------|------|---------|
| `deliveryWindow(now, timeZone)` → `{ today, earliest, latest, sameDayOpen }` | `delivery-date.ts` | Allowed dates (R2) |
| `isDeliveryDateAllowed(date, window)` | `delivery-date.ts` | Range check used on save and on placement |
| `SAME_DAY_CUTOFF_HOUR`, `MAX_DELIVERY_DAYS_AHEAD` | `delivery-date.ts` | The one place these values live |
| `checkoutDetailsSchema`, `normalizePhone`, `countCodePoints` | `checkout-schema.ts` | Input rules (R8) |
| `generateOrderNumber(randomInt)`, `formatOrderNumber`, `ORDER_NUMBER_PATTERN` | `order-rules.ts` | R4 (random source injected for tests) |
| `diffReviewedCart(reviewed, live)` | `order-rules.ts` | R6 |
| `orderLimitError({ pendingCount, todayCount })` → `"pendingLimit" \| "dailyLimit" \| null` | `order-rules.ts` | FR-020a; `MAX_PENDING_ORDERS = 5`, `MAX_ORDERS_PER_DAY = 10` |

Totals reuse `lineTotalMinor` / `cartTotalMinor` from `src/lib/cart/cart-rules.ts`.

## Read models

- **`CheckoutCartView`**: the cart lines from 006's `localizeCart` (name, photo, unit price,
  quantity, line total, total), plus each line's slug, used to build the `reviewedLines` snapshot.
- **`OrderView`** (`localize-order.ts`, the only order code that reads `nameEn`/`nameAr`):
  - number (grouped), status, currency, total, placed date, delivery date, recipient, address,
    gift message, `recipientIsBuyer`;
  - lines with name, quantity, unit price, line total, and the main photo if the product still
    exists.
- **`OrderListItem`**: number, `placedAt`, `deliveryDate`, `totalMinor`, `currency`, `status`, for
  "My orders" (newest first, no paging; spec Assumptions).

## Store functions (`order-store.ts`, server-only)

| Function | Notes |
|----------|-------|
| `readDraft(userId)` | Ignores drafts older than 24 h |
| `saveDraft(userId, details)` | Upsert; keeps `checkoutKey` when updating; deletes up to 100 expired drafts |
| `readOrderLimits(userId, today)` | `{ pendingCount, todayCount }` for the up-front message (spec edge case) |
| `placeOrder({ userId, locale, checkoutKey, reviewed, now })` | The transaction in research R5. Returns `{ ok: true, orderNumber }` or `{ ok: false, error, changes? }` |
| `readOrderForOwner(userId, orderNumber)` | `null` when missing or not theirs (FR-024) |
| `listOrders(userId)` | Newest first |

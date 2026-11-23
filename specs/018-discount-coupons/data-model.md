# Data Model: Discount Coupons

**Feature**: [spec.md](./spec.md) | **Research**: [research.md](./research.md)

One migration (`<ts>_discount_coupons`): two new tables, one enum, new columns on `orders` and
`checkout_drafts`, and CHECK constraints added by hand. Money is integer minor units of
`STORE_CURRENCY` (constitution VIII). Prisma names are camelCase, mapped to snake_case.

## New enum

```prisma
enum CouponKind {
  PERCENTAGE
  FIXED_AMOUNT
}
```

## New table `coupons` (model `Coupon`)

| Field (Prisma / column) | Type | Rules |
|---|---|---|
| `id` / `id` | `String @id @default(cuid())` | |
| `code` / `code` | `String @unique` | Stored normalized (upper case). CHECK `coupons_code_format`: `code ~ '^[A-Z0-9-]{3,32}$'` (R14). Fixed once any order has the coupon (FR-021). |
| `kind` / `kind` | `CouponKind` | Fixed once any order has the coupon. |
| `percent` / `percent` | `Int?` | 1–100; set only for `PERCENTAGE`. |
| `amountMinor` / `amount_minor` | `Int?` | > 0; set only for `FIXED_AMOUNT`. |
| `maxDiscountMinor` / `max_discount_minor` | `Int?` | > 0; optional, `PERCENTAGE` only (clarification Q4). |
| `minOrderMinor` / `min_order_minor` | `Int?` | > 0 or null ("no minimum"); compared with the products subtotal before the discount (FR-004). A blank or 0 in the form is stored as null. |
| `expiresOn` / `expires_on` | `DateTime @db.Date` | Last valid store-calendar day (FR-005), stored as midnight UTC like `delivery_date`. |
| `usageLimit` / `usage_limit` | `Int` | 1–1,000,000. |
| `perCustomerLimit` / `per_customer_limit` | `Int` | 1 … `usage_limit`. |
| `enabled` / `enabled` | `Boolean @default(true)` | |
| `version` / `version` | `Int @default(1)` | Incremented by every staff write; guards stale edits (FR-023). |
| `createdAt` / `created_at` | `DateTime @default(now())` | List order (newest first). |
| `updatedAt` / `updated_at` | `DateTime @updatedAt` | |

Relations: `orders Order[]`, `drafts CheckoutDraft[]`.

Indexes: unique `code`; `@@index([createdAt(sort: Desc)])`.

CHECK constraints (added by hand to the migration):

```sql
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_code_format" CHECK ("code" ~ '^[A-Z0-9-]{3,32}$');
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_kind_value" CHECK (
  ("kind" = 'PERCENTAGE' AND "percent" BETWEEN 1 AND 100 AND "amount_minor" IS NULL)
  OR ("kind" = 'FIXED_AMOUNT' AND "amount_minor" > 0 AND "percent" IS NULL AND "max_discount_minor" IS NULL));
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_max_discount_positive"
  CHECK ("max_discount_minor" IS NULL OR "max_discount_minor" > 0);
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_min_order_positive"
  CHECK ("min_order_minor" IS NULL OR "min_order_minor" > 0);
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_limits"
  CHECK ("usage_limit" BETWEEN 1 AND 1000000 AND "per_customer_limit" BETWEEN 1 AND "usage_limit");
```

Coupons are never deleted (FR-022); `orders.coupon_id` is `ON DELETE RESTRICT`.

### Derived status (`couponStatus`, pure, R1)

Evaluated in this order, first match wins:

| Status | When |
|---|---|
| Disabled | `enabled = false` |
| Expired | `expires_on` < today's store date |
| Used up | uses ≥ `usage_limit` |
| Active | otherwise |

Uses = orders with this `coupon_id`, `status <> 'CANCELLED'`, and not an unpaid card order past
its deadline (`NOT (payment_method = 'CARD' AND payment_status <> 'PAID' AND payment_deadline < now)`),
R2. The predicate is `countsAsCouponUse` in `coupon-rules.ts`.

## New table `coupon_attempt_failures` (model `CouponAttemptFailure`)

| Field | Type | Rules |
|---|---|---|
| `id` | `String @id @default(cuid())` | |
| `userId` / `user_id` | `String` | FK → `users`, `ON DELETE CASCADE`. |
| `createdAt` / `created_at` | `DateTime @default(now())` | |

Index `@@index([userId, createdAt])`. A row per unsuccessful code attempt (not format errors).
At most 10 in 15 minutes (FR-010, R9); each insert deletes that user's rows older than 24 hours.

## Changed table `checkout_drafts` (model `CheckoutDraft`)

| Field | Type | Rules |
|---|---|---|
| `couponId` / `coupon_id` | `String?` | FK → `coupons`, `ON DELETE SET NULL`. Set by `applyCouponAction`, cleared by "Remove"; `saveDraft` never touches it (R5). Index `@@index([couponId])`. |

## Changed table `orders` (model `Order`)

| Field | Type | Rules |
|---|---|---|
| `couponId` / `coupon_id` | `String?` | FK → `coupons`, `ON DELETE RESTRICT`. |
| `couponCode` / `coupon_code` | `String?` | Copy at placement; the admin `coupon` filter reads it. |
| `couponKind` / `coupon_kind` | `CouponKind?` | Copy. |
| `couponPercent` / `coupon_percent` | `Int?` | Copy (percentage coupons). |
| `couponAmountMinor` / `coupon_amount_minor` | `Int?` | Copy (fixed-amount coupons). |
| `couponMaxDiscountMinor` / `coupon_max_discount_minor` | `Int?` | Copy (percentage coupons with a maximum). |
| `discountMinor` / `discount_minor` | `Int @default(0)` | The discount given, 0 … `subtotal_minor`. |

Indexes: `@@index([couponId, status])` (use counts, R2); `@@index([couponCode, placedAt(sort: Desc)])`
(admin filter, R11).

`totalMinor` doc comment changes to "Subtotal − discount + delivery fee".

Constraint changes (by hand):

```sql
ALTER TABLE "orders" DROP CONSTRAINT "orders_total_positive";
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_nonnegative" CHECK ("total_minor" >= 0);
ALTER TABLE "orders" DROP CONSTRAINT "orders_total_parts";
ALTER TABLE "orders" ADD CONSTRAINT "orders_total_parts"
  CHECK ("total_minor" = "subtotal_minor" - "discount_minor" + "delivery_fee_minor");
ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_range"
  CHECK ("discount_minor" BETWEEN 0 AND "subtotal_minor");
ALTER TABLE "orders" ADD CONSTRAINT "orders_coupon_complete" CHECK (
  ("coupon_id" IS NULL AND "coupon_code" IS NULL AND "coupon_kind" IS NULL AND "discount_minor" = 0)
  OR ("coupon_id" IS NOT NULL AND "coupon_code" IS NOT NULL AND "coupon_kind" IS NOT NULL));
```

Existing rows get `discount_minor = 0` and null coupon columns from the defaults, so every
existing CHECK still holds (SC-006).

## Pure rules (`src/lib/coupons/coupon-rules.ts`)

| Function / constant | Meaning |
|---|---|
| `COUPON_CODE_PATTERN`, `normalizeCouponCode(raw)` | R14; returns the code or `null`. |
| `couponDiscountMinor({ coupon, subtotalMinor })` | R4: floor of the percentage, capped by the maximum; fixed amount capped by the subtotal. |
| `evaluateCoupon({ coupon, subtotalMinor, today, totalUses, customerUses })` | `{ ok: true, discountMinor }` or `{ ok: false, reason, minimumMinor?, shortfallMinor? }`, reasons in order: `invalid` (missing or disabled), `expired`, `usedUp`, `alreadyUsed`, `belowMinimum`. |
| `couponStatus({ coupon, today, uses })` | Admin status (above). |
| `countsAsCouponUse({ status, paymentMethod, paymentStatus, paymentDeadline }, now)` | R2: whether an order counts toward a coupon's limits. |
| `MAX_COUPON_FAILURES` (10), `COUPON_FAILURE_WINDOW_MINUTES` (15), `decideCouponAttempt` | R9. |
| `couponRestoreWarning(...)` (in `src/lib/admin/order-status-rules.ts`) | R12. |
| `cardPaymentAllowed(totalMinor, currency)`, `CARD_MINIMUM_MINOR` (in `src/lib/payments/payment-rules.ts`) | R10. |

`orderTotals` (`src/lib/checkout/order-pricing.ts`) gains `discountMinor` (R4).

## State and lifecycle

- **Coupon**: created enabled → disabled ↔ enabled at any time; Expired and Used up come and go
  as the date, limits and order statuses change. Never deleted.
- **Draft coupon**: none → applied (valid code) → replaced (another valid code) → removed. A
  failed attempt leaves it unchanged. Placing the order deletes the draft.
- **Order use**: counts from placement; stops counting while the order is Cancelled (any actor)
  or is an unpaid card order past its payment deadline;
  counts again when staff restore it, even beyond a limit (warned, R12).

# Data Model: Admin Dashboard with Store Statistics

The dashboard only reads existing data. It adds no tables or columns, only indexes (R4).

## Existing data read

| Table | Columns used | Meaning here |
|-------|--------------|--------------|
| `orders` | `status`, `payment_status`, `paid_at`, `total_minor`, `placed_on_store_date` | sales (paid and not cancelled, by `paid_at`), orders placed per day and by status (by `placed_on_store_date`) |
| `order_items` | `order_id`, `product_id` (null once deleted), `name_en`, `name_ar`, `unit_price_minor`, `quantity` | top products |
| `users` | `created_at`, `is_admin` | new customers |
| `products` | `id`, `stock`, names (through `localize.ts`), `position` | stock alerts; current names for top products |

Rules already guaranteed by the database: `paid_at IS NOT NULL` exactly when `payment_status = 'PAID'`
(CHECK `orders_paid_at_matches`); quantities 1–10; prices > 0.

## New indexes (one migration)

| Index | Kind | For |
|-------|------|-----|
| `orders_sales_paid_at_idx` on `orders (paid_at) WHERE payment_status = 'PAID' AND status <> 'CANCELLED'` | partial, hand-written in the migration SQL | sales figures and top products |
| `orders (placed_on_store_date, status)` | `@@index` in `schema.prisma` | chart and orders by status |
| `users (created_at)` | `@@index` in `schema.prisma` | new customers |

## Values computed in memory (plain types in `src/lib/admin/dashboard-*.ts`)

### Period

| Field | Type | Rule |
|-------|------|------|
| `kind` | `"today" \| "7d" \| "30d" \| "custom"` | default `"7d"` |
| `from`, `to` | `IsoDate` (`YYYY-MM-DD`, store calendar) | `from <= to`; `to <= today`; at most 366 days; presets end today (`7d` = today and the 6 days before; `30d` = today and the 29 days before) |
| `days` | `IsoDate[]` | every day from `from` to `to`, both included |

Parsing input (search params): `range` (optional enum), `from`, `to` (optional, `YYYY-MM-DD`, real
dates). Result: `{ period, error?: "customMissing" | "customOrder" | "customFuture" | "customTooLong",
typed?: { from, to } }`. With an error, `period` is the default and `typed` keeps what was entered.

### Summary

| Field | Type | Rule |
|-------|------|------|
| `salesMinor` | integer | sum of `total_minor` of sales in the period |
| `paidOrders` | integer | number of sales in the period |
| `averageMinor` | integer | `averageOrderMinor(salesMinor, paidOrders)`: 0 when none, else round half up |
| `newCustomers` | integer | non-admin accounts created in the period |

### Day count (chart)

`{ date: IsoDate; orders: number }[]`, one per day of the period in order, missing days 0. Orders
counted: placed that day (`placed_on_store_date`) and not cancelled, paid or not.

### Chart scale

`{ top: number; ticks: number[] }` from the largest day count: evenly spaced ticks from 0, at most
four steps, each step the smallest 1, 2 or 5 × 10ⁿ that fits; `top` is the first tick at or above the
maximum, at least 1. Examples: 5 → 0, 2, 4, 6; 536 → 0, 200, 400, 600 (revised 2026-11-26; the earlier
rule gave 536 a 1,000 scale, leaving half the chart empty).

### Status count

`{ status: OrderStatusValue; orders: number }[]`, all five statuses in the store's order (Pending,
Preparing, Out for delivery, Delivered, Cancelled), missing ones 0. Orders placed in the period.

### Top product

| Field | Type | Notes |
|-------|------|-------|
| `productId` | string \| null | null for a deleted product |
| `name` | string | current localized name, or the sold name in the page language when deleted |
| `units` | integer | sum of quantities in sales of the period |
| `amountMinor` | integer | sum of `unit_price_minor × quantity` |

Ranked by units desc, amount desc, name asc, product id asc; at most 10.

### Stock alert

| Field | Type | Notes |
|-------|------|-------|
| `productId` | string | links to `/admin/products/{id}` |
| `name` | string | localized |
| `stock` | integer | 0 = out of stock |

Up to 10, out of stock first, then lowest stock, then catalog position; plus `outOfStock` and
`lowStock` totals from `countStockLevels()`.

## State changes

None. Figures change only because orders change elsewhere (paid, delivered, moved back, cancelled), and
are read fresh on every page load after `sweepOverduePayments`.

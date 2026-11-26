# Contract: Statistics

What each figure counts. The unit tests and e2e tests check exactly these rules. "In the period" uses
the store's time zone (`STORE_TIME_ZONE`); `from` and `to` are store calendar dates, both included.

| Figure | Counts | Day used | Amount |
|--------|--------|----------|--------|
| Total sales | orders with `payment_status = PAID` and `status ≠ CANCELLED` | store day of `paid_at` | `total_minor` (after discount, including delivery fee) |
| Paid orders | the same orders | store day of `paid_at` | — |
| Average order value | — | — | `averageOrderMinor(total, count)`: 0 when count is 0, else round half up |
| New customers | users with `is_admin = false` | store day of `created_at` | — |
| Orders placed per day | orders with `status ≠ CANCELLED`, paid or not | `placed_on_store_date` | — |
| Orders by status | all orders, per status (all five shown) | `placed_on_store_date` | — |
| Top products | lines of the orders counted as sales | store day of the order's `paid_at` | `unit_price_minor × quantity` |
| Stock alerts | products with `stock ≤ LOW_STOCK_THRESHOLD` (5) | now (no period) | — |

## Worked example (used by the e2e test)

Period: a private past window of 3 days, D1–D3.

| Order | Placed | Paid | Method | Status | Total | Lines |
|-------|--------|------|--------|--------|-------|-------|
| A | D1 | D1 | card | Preparing | 100.00 | rose × 2 at 40.00, delivery 20.00 |
| B | D1 | D3 | cash | Delivered | 60.00 | tulip × 1 at 60.00 |
| C | D2 | — | cash | Out for delivery | 45.00 | rose × 1 |
| D | D2 | D2 | card | Cancelled (refund needed) | 80.00 | tulip × 2 |
| E | D3 | — | card | Pending (unpaid) | 30.00 | rose × 1 |
| F | before D1 | D2 | cash | Delivered | 50.00 | lily × 5 at 10.00 |
| G | D3 | — | card | Pending (unpaid, payment deadline passed) | 25.00 | rose × 1 |

Every inserted order has `stock_held = false`. E has no payment deadline (`payment_deadline` null), so
the page's sweep leaves it alone; G's deadline has passed, so the sweep cancels it before the figures
are read (FR-020).

"Rose", "tulip" and "lily" stand for three different seeded products, picked by slug in the test; the
expected names are their current names (`nameOf()` in `tests/e2e/helpers/cart.ts`). Quantities and
line prices are the ones inserted above, whatever the products' catalog prices.

Accounts: 2 customers and 1 admin created on D2.

Expected:

- Total sales 210.00 (A + B + F); paid orders 3; average 70.00; new customers 2.
- Orders placed per day: D1 = 2 (A, B), D2 = 1 (C; D cancelled), D3 = 1 (E; G cancelled by the sweep).
- Orders by status: Pending 1 (E), Preparing 1, Out for delivery 1, Delivered 1 (B; F was placed before
  D1), Cancelled 2 (D, G).
- Top products: lily 5 units 50.00; rose 2 units 80.00; tulip 1 unit 60.00 (C, D, E and G don't count).

## Ranking and ties

Top products: units desc, item amount desc, name asc (locale compare), product id asc; at most 10.
Stock alerts: stock asc (0 first), then catalog position asc; at most 10.

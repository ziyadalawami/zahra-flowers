# Quickstart: Validating Product Inventory and Stock

**Feature**: `011-product-inventory` | Details: [data-model.md](./data-model.md),
[contracts/routes-and-actions.md](./contracts/routes-and-actions.md),
[contracts/ui-stock.md](./contracts/ui-stock.md)

## Setup

```bash
docker compose up -d db
npm run db:migrate        # applies <timestamp>_product_stock (existing products start at 20)
npm run db:seed           # unchanged for existing rows; newly created sample products get 20
npm run dev               # or: npm run build && npm run start
npm run admin:grant -- you@example.com
```

Check the migration in psql. Each query should return 0 rows:

```sql
SELECT id FROM products WHERE stock <> 20;                          -- before any order or edit
SELECT id FROM orders WHERE stock_held <> (status <> 'CANCELLED');  -- backfill
```

`UPDATE products SET stock = -1 WHERE slug = 'sunset-tulips';` must fail with
`products_stock_range`.

To set up a scenario quickly, use the admin form (the "Change stock by" field), or psql:
`UPDATE products SET stock = 0 WHERE slug = '…';`. Listings may take up to 5 minutes to show a
psql change (R10); admin saves show at once.

## Scenarios

| # | Do | Expect | Spec |
|---|---|---|---|
| 1 | Admin: edit a product with stock 20, "Change stock by" `+5`, save | "In stock: 25" | US1-2 |
| 2 | Same, `-30` | Field error naming the current stock 25; nothing saved, other fields kept | US1-3 |
| 3 | Same, `2.5`, `abc`, `٣` (Arabic 3) | First two refused; `٣` adds 3 | US1-4 |
| 4 | Open the edit form, place an order for 2 in another browser, then save `+5` | Saves; stock = before − 2 + 5 | US1-5 |
| 5 | Admin: new product without stock | Required-field error | US1-6 |
| 6 | Set a product to 0; view shop, its category, `?q=` search, an occasion, home, its page (en + ar) | "Out of stock" label everywhere; add button disabled; same position in every sort; counts unchanged | US2-1, US2-3 |
| 7 | JavaScript off: post the card's add form for that product | "This product is out of stock" notice; cart unchanged | US2-2 |
| 8 | Stock 3: add 5 from the product page | Cart has 3; "Only 3 available" notice | US3-1 |
| 9 | Cart holds 3; set stock to 1; open `/cart` twice | Still 3 after both loads; "Only 1 available" + "Change to 1"; Checkout disabled; header count still 3 | US3-2, US3-4 |
| 10 | Press "Change to 1" (with and without JavaScript) | Quantity 1; message gone; Checkout enabled | US3-5 |
| 11 | Set stock to 0 for a cart line | "Out of stock" line, no stepper, Remove works; Checkout disabled | US3-3 |
| 12 | Open `/checkout` and `/checkout/review` directly while 9 or 11 applies | Redirected to `/cart` | FR-012 |
| 13 | Guest cart 4 of X (stock 5), account cart 3 of X; log in | Account has 5; capped notice | US3-6 |
| 14 | Stock 5; order 2 | Stock 3 | US4-1 |
| 15 | Reach review with 3 of X, then set stock to 2, press "Place order" | No order; on `/cart?notice=stockChanged` with the alert and "Only 2 available"; Checkout returns to the filled form after fixing | US4-2 |
| 16 | Stock 1; two browsers on review; press "Place order" together | One order; stock 0; the other on `/cart` with the notice | US4-3, SC-001 |
| 17 | Double-click "Place order" | One order; stock taken once | US4-4 |
| 18 | Admin: Pending order of 2 → Cancelled (confirm step says "returned to stock") | Stock +2 | US4-5 |
| 19 | Cancelled (from 18) → Pending with stock ≥ 2 | Stock −2. With stock 1 instead: refused, names the product, status unchanged | US4-6 |
| 20 | Delivered → Cancelled → Pending | Confirm step says "won't be returned"; stock unchanged at both steps | US4-8, FR-018/019 |
| 21 | Cancel an order whose product was deleted | Succeeds; other lines restocked | US4-7 |
| 22 | Set one product to 0, one to 3; open `/admin` (en + ar) | "1 out of stock", "1 low stock" linking to the filtered list | US5-1 |
| 23 | `/admin/products?stock=low` and `?stock=out`, with a search, JavaScript off | Only matching rows, stock column and labels | US5-2–4 |
| 24 | axe on the cart (short + out lines), a card with the label, the admin form and the overview, en + ar | No new violations | SC-007 |

The invariant (SC-002) holds after any of the above:

```sql
-- Expected 0 rows on a database where stock was only changed through the app since the migration
-- (starting stock 20 for pre-feature products; adjust for admin changes when checking by hand).
SELECT p.slug, p.stock, 20 - COALESCE(SUM(oi.quantity) FILTER (WHERE o.stock_held AND o.placed_at > m.applied), 0) AS expected
FROM products p
LEFT JOIN order_items oi ON oi.product_id = p.id
LEFT JOIN orders o ON o.id = oi.order_id
CROSS JOIN (SELECT finished_at AS applied FROM _prisma_migrations WHERE migration_name LIKE '%product_stock') m
GROUP BY p.slug, p.stock, m.applied
HAVING p.stock <> 20 - COALESCE(SUM(oi.quantity) FILTER (WHERE o.stock_held AND o.placed_at > m.applied), 0);
```

## Automated checks

```bash
npm run typecheck && npm run lint && npm run test
npx playwright test tests/e2e/admin-stock.spec.ts tests/e2e/stock-availability.spec.ts tests/e2e/cart-stock.spec.ts tests/e2e/stock-orders.spec.ts tests/e2e/admin-stock-overview.spec.ts
npm run test:e2e        # all specs, including cart-limits, checkout, admin-products
```

Reset afterwards as described in `specs/008-admin-panel/quickstart.md`. Re-seeding creates
products with stock 20.

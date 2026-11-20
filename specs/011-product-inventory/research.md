# Research: Product Inventory and Stock

Decisions for [plan.md](./plan.md). Each one lists what was chosen, why, and what was rejected.
Code references are to the state of `main` at 46c2838.

## R1. Where stock lives

**Decision**: one column, `products.stock` (`Int`, `@map("stock")`), with a CHECK
`products_stock_range` (`stock >= 0 AND stock <= 9999`) added by hand to the migration. "Out of
stock" (0) and "low stock" (1–5) are derived by pure functions in `src/lib/catalog/stock-rules.ts`,
never stored. The threshold `LOW_STOCK_THRESHOLD = 5` and `MAX_STOCK = 9999` are constants there.

**Rationale**: the spec has one count per product (no variants, no warehouses). The CHECK makes
"never below 0" (FR-015) a database guarantee, not just a code path, so a bug or a race fails the
transaction instead of overselling.

**Alternatives**: a separate `inventory` table (adds a join to every card read, for no benefit
without variants); a stock-movement ledger summed on read (stock history is out of scope, FR-025).

## R2. Migration and starting value

**Decision**: migration `product_stock`:
1. `ALTER TABLE products ADD COLUMN stock INTEGER NOT NULL DEFAULT 20;` (every existing product
   starts at 20, clarification Q2);
2. `ALTER TABLE products ALTER COLUMN stock SET DEFAULT 0;` so the Prisma schema's
   `@default(0)` matches and no drift is reported;
3. the CHECK from R1;
4. `orders.stock_held BOOLEAN NOT NULL DEFAULT true`, backfilled as
   `UPDATE orders SET stock_held = (status <> 'CANCELLED');` (R7).

The seed sets `stock: SEED_STOCK` (20) on the sample products it creates and never updates stock,
because the seed stays create-only (008 research R15).

**Rationale**: the default of 0 means a code path that forgets the field creates an unsellable
product, which fails safe. The admin form always sends a value (R9).

**Alternatives**: a permanent default of 20 (a forgotten field would silently invent stock); a
nullable "untracked" stock (rejected in clarification Q2).

## R3. Taking stock when an order is placed

**Decision**: inside `placeOrder`'s existing transaction (007 research R5), after the
reviewed-cart comparison passes and before `order.create`:

1. Lock the cart's product rows in a fixed order:
   `SELECT id, stock FROM products WHERE id = ANY(${ids}) ORDER BY id FOR UPDATE` (parameterized).
2. Pass the lines and the locked stock to the pure `findStockShortages(lines, stockById)` in
   `stock-rules.ts`. A non-empty result returns `{ ok: false, error: "stockShort", products }`
   and nothing is written.
3. Otherwise run one `tx.product.update({ data: { stock: { decrement: q } } })` per line. The CHECK
   is a second guard.

`placeOrder` also returns `soldOut: string[]`, the ids whose stock reached 0, used for cache
expiry (R10).

**Rationale**:
- The user-row lock already serializes one customer's checkouts. The product-row locks serialize
  different customers buying the same product. With both, "two customers, last unit" (SC-001)
  gives exactly one order.
- Ordering the locks by id prevents deadlocks between two carts holding the same products.
- The repeated-`checkoutKey` early return happens before any of this, so a double submit takes
  stock once (FR-016).

**Alternatives**:
- A conditional `updateMany({ where: { stock: { gte: q } } })` per line: it is atomic, but a
  shortage on line 3 must undo lines 1–2, which needs a thrown error to roll back. The locked
  read-check-write keeps the check in a pure, tested function.
- SERIALIZABLE isolation with retries: retries add complexity and still need the same check.

## R4. What the customer sees when stock ran short at "Place order"

**Decision**: `placeOrderAction` redirects to `/cart?notice=stockChanged` on `stockShort`. The
draft is kept, so "Checkout" returns to a filled form. The cart page shows a translated alert,
and each affected line shows its own message (R6). The existing `cartChanged` path is unchanged
for price changes and removed products.

**Rationale**: the spec says the cart never changes by itself (clarification Q4), so the review
page has nothing new to show. The fix (lower or remove) happens on the cart page, which already
has the controls. A redirect works without JavaScript.

**Alternatives**: a notice on the review page with a link to the cart (one more click, and the
review page would have to render lines it cannot fix); lowering the cart line automatically
(rejected by clarification Q4).

## R5. Cart limits: adding, changing, merging

**Decision**: a product's limit is `maxCartQuantity(stock) = min(stock, MAX_QUANTITY_PER_PRODUCT)`
(`cart-rules.ts`).
- **`addItem`** reads `stock` with the product.
  - At stock 0 it returns the new error `outOfStock`.
  - Otherwise the upsert's `LEAST(…)` caps at `maxCartQuantity(stock)` instead of the constant 10.
  - `capped` becomes `{ capped: true, available: n }` when stock (not the 10 limit) was the reason.
- **`setItemQuantity`** caps the same way. At stock 0 it returns `outOfStock`; the customer can
  only remove the line.
- **New action `fitCartLineAction`** ("Change to N"): sets the line to
  `min(current quantity, maxCartQuantity(stock))` read in the same transaction. If stock is now
  0, it returns `outOfStock`. The line is never raised.
- **`mergeCartLines`** takes a `limitFor(productId)` function:
  - An account line keeps at least its current quantity (the cart never lowers itself).
  - A guest quantity is added only up to the limit.
  - A guest-only product with limit 0 is not added and raises `MERGE_QUANTITY_CAPPED`.
  - The existing notice text is reworded to cover "limited by availability". No new enum value.

The cart's stock reads don't lock: the cart reserves nothing (FR-013), and placement re-checks
under lock (R3).

**Rationale**: one function decides the limit everywhere, unit-tested with the merge. "Change to
N" is a separate action, not `setItemQuantity` with a number from the page. The number on the
page may be stale, and FR-011 says "the stock at that moment".

**Alternatives**: having the quantity stepper submit N (stale N, as above); a new
`MERGE_STOCK_LIMITED` notice (wording alone suffices, and it avoids an enum migration).

## R6. The cart page: lines that need attention, without writing

**Decision**: `readCartRows` also selects `product.stock`. `localizeCart` (pure) gives each line an
`availability`:
- `{ kind: "ok" }`
- `{ kind: "short", available: n }` when `quantity > stock > 0`
- `{ kind: "outOfStock" }` when `stock = 0`

It also gives the cart `needsAttention: boolean`. `available` is only filled for short lines, so
the page never carries a count otherwise (FR-009).
- The cart line renders "Only N available" with a "Change to N" button (R5), or "Out of stock".
- The summary shows a notice and replaces the Checkout link with disabled text.
- `?notice=stockChanged` (R4) adds the top alert.
- Totals still use the cart as it is (spec Story 3 scenario 4).

`/checkout` and `/checkout/review` redirect to `/cart` when `needsAttention` is true (FR-012), and
`placeOrder` re-checks under lock regardless (R3).

**Rationale**: it keeps the cart rule that reads never write (006 analysis U1, clarification Q4).
All the logic is pure and tested in `localize-cart.test.ts` and `stock-rules.test.ts`.

**Alternatives**: blocking only at "Place order" (the customer would fill the form for nothing).

## R7. Order status changes and stock

**Decision**: a new `orders.stock_held` boolean records whether the order's units are currently
out of stock. A pure `stockEffect({ from, to, stockHeld })` in `src/lib/admin/order-status-rules.ts`
returns `"release" | "take" | "none"`:

| From → To | stockHeld | Effect | stockHeld after |
|---|---|---|---|
| PENDING → CANCELLED | true | release (add back) | false |
| DELIVERED → CANCELLED | true | none (clarification Q1) | true |
| CANCELLED → PENDING / DELIVERED | false | take (refuse if short) | true |
| CANCELLED → PENDING / DELIVERED | true (was cancelled from Delivered) | none | true |
| PENDING ↔ DELIVERED | true | none | true |

`changeOrderStatus` runs in its existing transaction:
1. the guarded status `updateMany`;
2. a read of `stockHeld` and the lines;
3. for `take`, locking the products (R3 order) and calling `findStockShortages`. A shortage
   returns `{ result: "stockShort", products }` and is rolled back. Because the status update has
   already run, the store throws a typed `StockShortError` inside the transaction and catches it
   outside;
4. the increments or decrements, skipping lines whose `productId` is null (FR-017);
5. setting `stockHeld`.

The confirmation step (`intent=review`) shows "Items will be returned to stock", "Items will not
be returned to stock (already delivered)" or "Items will be taken from stock again", from the same
`stockEffect`.

Backfill: `stock_held = status <> 'CANCELLED'`. A pre-feature order cancelled from Pending is
treated as released, and restoring it takes stock. A pre-feature pending order that is cancelled
adds its units to the starting 20. Both are accepted: counts start as estimates and staff adjust
them (clarification Q2).

**Rationale**: the status alone can't tell "cancelled from Pending" from "cancelled from
Delivered", and the history table could be read but is a weaker source of truth than a flag
written in the same transaction.

**Alternatives**: deriving held-ness from `order_status_changes` (fragile, a history query on every
change); a fourth status such as `CANCELLED_AFTER_DELIVERY` (changes customer-facing status
wording, out of scope).

## R8. Staff stock change: a signed amount, never stale

**Decision**:
- The edit form shows "In stock: N" (`stock` read with the form) and an optional `stockChange`
  text input. It is parsed by `stockChangeSchema` in `src/lib/admin/product-input.ts`:
  - an optional sign (`+`, `-`, or the Unicode minus `−`);
  - up to 4 digits, with Latin and Arabic-Indic digits accepted through `toLatinDigits`;
  - empty or 0 means no change.
- The create form has a required `stock` field (0–9,999).
- `updateProduct` keeps its version-guarded `updateMany` for the other fields. Inside the same
  transaction it then applies the change with a guarded raw update:
  `UPDATE products SET stock = stock + ${delta} WHERE id = ${id} AND stock + ${delta} BETWEEN 0 AND 9999 RETURNING stock`.
  No row means a range error: the store throws to roll back, and the form returns the field error
  `stockOutOfRange` with the current stock.
- Orders never touch `version`, so they never make the form stale (FR-003).

**Rationale**: an increment applied at save time can't lose a concurrent order or another admin's
change (clarification Q5). One transaction keeps "saved together or not at all".

**Alternatives**: a total plus a separate stock version (rejected in clarification Q5); clamping at
0 (the staff member would not know their −20 became −8).

## R9. Customer-facing availability

**Decision**:
- The card read (`queries.ts`, the select used by `loadListing`, the featured list and the
  product page) adds `stock`.
- `localizeProductCard` and `localizeProductDetail` expose only `inStock: boolean`, never the
  number (FR-009). The number does not reach any client component on browsing pages.
- `ProductCard` shows an "Out of stock" badge (the `Badge` UI component, muted tone, text plus an
  accessible name). `AddToCartForm` gets `available: boolean`. When it is false, it renders a
  disabled button labelled "Out of stock" with `aria-disabled`, and the form still exists, so the
  layout doesn't jump.
- The product page does the same and hides the quantity stepper.
- The steppers keep their 1–10 range (spec Story 3 scenario 7); the server caps.
- `addToCartAction` maps `outOfStock` to the translated notice `cart.errors.outOfStock`, with or
  without JavaScript.

Sorting, filters, counts and `matchesShopQuery` are unchanged (FR-008). An out-of-stock product
keeps its place.

**Alternatives**: hiding out-of-stock products (rejected by FR-008); showing the count to the
stepper's `max` (would reveal stock while browsing).

## R10. Cache freshness

**Decision**: the listings (`unstable_cache`, tag `catalog`, 300 s) and the prerendered product
pages may show availability up to 5 minutes late after an order. That is acceptable, because the
server refuses adds (R5) and placement re-checks (R3). The tag is expired immediately with
`revalidateCatalog()` when availability flips:
- **Admin stock change**: always, like every admin product save today (SC-005).
- **Order placed**: when `soldOut` is non-empty (R3).
- **Status change**: when a `release` brings a product up from 0, or a `take` brings one down
  to 0. The store returns `availabilityChanged: boolean`.

**Rationale**: expiring the whole catalog cache on every order would rebuild listings for changes
customers can't see (counts are hidden). Only the in/out flip is visible.

## R11. Admin overview and product list

**Decision**:
- `/admin` adds a "Stock" panel above the section links, from one `groupBy`-free query:
  `countStockLevels()` in `product-store.ts`, two `prisma.product.count` calls (`stock: 0`;
  `stock: { gte: 1, lte: 5 }`). It shows "N out of stock" and "N low stock", each a link to
  `/admin/products?stock=out|low`, or "All products are in stock".
  - The current page comment "no statistics (out of scope)" was a 008 scope note. This feature
    adds the stock panel only (FR-021).
- `/admin/products` gains a `stock` query value (`out` | `low`, invalid values ignored) in its
  Zod `querySchema`. It is applied in memory with the existing search and category filters
  (the list is not paginated today) and kept in the filter form as a native `<select>`, so it
  works without JavaScript.
- `AdminProductTable` adds a "Stock" column (a number formatted with `useFormatter` and Western
  digits) and a status `Badge` ("Low stock" / "Out of stock") with text, not color alone
  (FR-022).

## R12. Logging

**Decision**: `src/lib/admin/log.ts` and `src/lib/checkout/log.ts` gain events, with ids and
integers only (FR-023):
- `stockAdjusted` (adminId, productId, delta, newStock)
- `stockTaken` (orderId, productIds count)
- `stockReleased` / `stockRetaken` (adminId, orderId)
- `stockShort` (orderId or userId, productIds)

## R13. Tests

**Decision**:
- **Vitest**:
  - new `stock-rules.test.ts`: availability, low/out, `findStockShortages`, `maxCartQuantity`;
  - `order-status-rules.test.ts`: the `stockEffect` table, every row;
  - `cart-rules.test.ts`: merge with limits, account lines never lowered, limit 0;
  - `localize-cart.test.ts`: availability and `needsAttention`, no `available` on OK lines;
  - `product-input.test.ts`: `stockChangeSchema`, `stock` for create, Arabic digits, the Unicode
    minus.
- **Playwright**, all in `catalog-mutating` because they change stock that other specs' listings
  read. Add each new spec to `CATALOG_MUTATING`.
  - Five new specs, one per user story: `admin-stock.spec.ts` (US1), `stock-availability.spec.ts` (US2), `cart-stock.spec.ts` (US3), `stock-orders.spec.ts` (US4) and `admin-stock-overview.spec.ts` (US5). Together they cover:
    - an out-of-stock label and refused add (with JavaScript and without);
    - a cart short line, "Change to N" and checkout blocked;
    - placement taking stock;
    - a concurrent last unit, with two contexts submitting "Place order" together;
    - Pending → Cancelled → Pending stock round trip;
    - Delivered → Cancelled with no restock;
    - the admin `+5`/`−20` change;
    - the overview counts and the filters;
    - axe in both locales.
  - The existing `cart-limits`, `checkout` and `admin-products` specs keep passing. Their
    temporary products are created with enough stock (the helper defaults to 20).

The concurrent-placement guarantee (SC-001) needs PostgreSQL's row locks, so it is an e2e test,
not a unit test. `stock-orders.spec.ts` prepares ten customers, each with a draft and the last unit in
their cart, then submits their ten "Place order" requests at once (`Promise.all` over ten browser
contexts). It checks that exactly one order exists and that the stock is 0.

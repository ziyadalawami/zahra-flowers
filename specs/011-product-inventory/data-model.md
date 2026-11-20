# Data Model: Product Inventory and Stock

Builds on the existing models in `prisma/schema.prisma` (004, 006, 007, 008). Only the changes
are listed. Decisions are explained in [research.md](./research.md).

## 1. Migration `product_stock`

| Table | Change | Notes |
|---|---|---|
| `products` | `stock INTEGER NOT NULL` | Added with `DEFAULT 20` (existing rows start at 20, clarification Q2), then `SET DEFAULT 0` (R2). |
| `products` | `CHECK products_stock_range (stock >= 0 AND stock <= 9999)` | Added by hand. It guarantees FR-001 and FR-015. |
| `orders` | `stock_held BOOLEAN NOT NULL DEFAULT true` | Backfilled `status <> 'CANCELLED'` (R7). |

No new tables, no new enums. `cart_items.quantity` keeps its 1–10 CHECK. Stock limits are
applied by code, because stock changes over time while a line exists (clarification Q4).

### Prisma schema additions

```prisma
model Product {
  // …
  /// Units the store can still sell, 0–9999 (CHECK products_stock_range; 011 research R1).
  /// Changed by orders (011 R3, R7) and by signed admin changes (R8), never overwritten.
  stock Int @default(0)
}

model Order {
  // …
  /// True while this order's units are out of stock: set at placement, cleared when cancelled
  /// from PENDING, set again when restored (011 research R7).
  stockHeld Boolean @default(true) @map("stock_held")
}
```

## 2. Derived values (not stored)

| Name | Rule | Where |
|---|---|---|
| out of stock | `stock === 0` | `stock-rules.ts` `isOutOfStock` |
| low stock | `1 <= stock <= LOW_STOCK_THRESHOLD (5)` | `stock-rules.ts` `stockLevel` → `"out" \| "low" \| "ok"` |
| cart limit | `min(stock, MAX_QUANTITY_PER_PRODUCT)` | `cart-rules.ts` `maxCartQuantity` |
| line availability | `ok` / `short(available)` / `outOfStock` | `localize-cart.ts` (R6) |
| cart needs attention | any line not `ok` | `localize-cart.ts` |
| stock effect of a status change | table in R7 | `order-status-rules.ts` `stockEffect` |

## 3. Validation rules

| Input | Rule | Error key |
|---|---|---|
| Create form `stock` | required; whole number 0–9999; Latin or Arabic-Indic digits | `admin.products.errors.stockInvalid` |
| Edit form `stockChange` | optional; `^[+\-−]?\d{1,4}$` after digit normalization; empty or 0 means no change | `admin.products.errors.stockChangeInvalid` |
| Edit form result | `0 <= stock + change <= 9999` at the moment of saving | `admin.products.errors.stockOutOfRange` (with `{current}`) |
| Add to cart | product stock > 0 | `cart.errors.outOfStock` |
| Add / set quantity | quantity capped at `maxCartQuantity(stock)` | notice `cart.notices.stockCapped` (with `{available}`) |
| Place order | every line `quantity <= stock` (rows locked) | redirect `/cart?notice=stockChanged` |
| Restore a cancelled order (`take`) | every line `quantity <= stock` (rows locked) | `admin.orders.errors.stockShort` (with product names) |

## 4. State: order `stockHeld`

```text
            place order (take)
   (none) ───────────────────────▶ PENDING [held]
                                    │   ▲
              Pending→Delivered     │   │ Delivered→Pending
              (none)                ▼   │ (none)
                                  DELIVERED [held]
   PENDING [held] ── cancel (release) ──▶ CANCELLED [not held]
   DELIVERED [held] ── cancel (none) ───▶ CANCELLED [held]
   CANCELLED [not held] ── restore (take; refused if short) ──▶ PENDING / DELIVERED [held]
   CANCELLED [held] ── restore (none) ──▶ PENDING / DELIVERED [held]
```

Invariant (SC-002): for every product,
`stock = starting stock + Σ admin changes − Σ quantities of its order lines where order.stockHeld`.

## 5. Read models

- **Product card / detail view** (`localize.ts`): gains `inStock: boolean`. There is no stock
  number.
- **Cart line view** (`CartLineView`): gains `availability`. The cart view gains
  `needsAttention`.
- **Admin product row** (`AdminProductRow`): gains `stock: number` and
  `stockLevel: "ok" | "low" | "out"`.
- **Admin product form** (`AdminProductForm`): gains `stock: number`, shown read-only on edit.
- **Admin stock summary**: `{ outOfStock: number; lowStock: number }`.

## 6. Store function changes

| Function | Change |
|---|---|
| `cart-store.addItem` | Reads stock; at 0 returns `outOfStock`; the upsert caps at `maxCartQuantity`; `capped` reports `available`. |
| `cart-store.setItemQuantity` | Caps at `maxCartQuantity`; at 0 returns `outOfStock`. |
| `cart-store.fitItemToStock` (new) | Sets a line to `min(quantity, maxCartQuantity(stock))`; never raises. |
| `cart-store.mergeGuestCartIntoAccount` | Reads stock for both carts' products and passes `limitFor` to `mergeCartLines`. |
| `cart-store.readCartRows` | Also selects `product.stock`. |
| `order-store.placeOrder` | Locks products, checks shortages, decrements, returns `soldOut`; new error `stockShort`. |
| `order-admin-store.changeOrderStatus` | Applies `stockEffect`; new result `stockShort`; returns `availabilityChanged`. |
| `order-admin-store.readOrderStatus` | Also returns `stockHeld`, for the confirmation wording. |
| `product-store.createProduct` | Writes `stock`. |
| `product-store.updateProduct` | Applies `stockChange` in the same transaction; new result `stockOutOfRange` (with current). |
| `product-store.listAdminProducts` / `readAdminProductForm` | Select `stock`. |
| `product-store.countStockLevels` (new) | Out-of-stock and low-stock counts. |
| `catalog/queries.ts` card and detail selects | Add `stock`. |

# Contract: Routes, Query Strings, Server Actions and Form Fields

**Feature**: `011-product-inventory` | Extends `specs/006-shopping-cart/contracts/`,
`specs/007-checkout/contracts/` and `specs/008-admin-panel/contracts/routes.md`.

No new routes. No route gets a `loading.tsx`.

## Customer routes

| Route | Change |
|---|---|
| `/{locale}/cart` | + `?notice=stockChanged` (set only by the place-order redirect, R4). Any other value is ignored. Lines show availability (R6). The page still never writes. |
| `/{locale}/checkout` | **307 → `/{locale}/cart`** when the cart needs attention (FR-012). It checks after the login check and before the empty-cart state. |
| `/{locale}/checkout/review` | Same redirect as `/checkout`. |
| Shop, category, search, occasion, home, product pages | Cards and the product page show "Out of stock" (R9). No query string change; sort, filters and counts are unchanged (FR-008). |

## Cart Server Actions (`src/app/[locale]/cart/actions.ts`)

All keep their current fields (`locale`, `productSlug`, `quantity`) and their `CartActionState`.

| Action | New behaviour | New results |
|---|---|---|
| `addToCartAction` | Refuses stock 0; caps at `min(stock, 10)` | error `outOfStock`; notice `stockCapped` with `available` |
| `setCartQuantityAction` | Caps at `min(stock, 10)`; refuses stock 0 | error `outOfStock`; notice `stockCapped` with `available` |
| `fitCartLineAction` (**new**) | Fields `locale`, `productSlug`. Sets the line to `min(quantity, min(stock, 10))` read on the server; never raises | error `outOfStock` (stock is now 0), `productNotFound` |
| `removeCartItemAction`, `dismissCartNoticesAction` | Unchanged | none |

Like every cart form, `fitCartLineAction` is passed straight to `useActionState`, never bound with
`.bind()`. Without JavaScript, it posts and the cart page re-renders.

## Checkout (`src/app/[locale]/checkout/actions.ts`)

| Action | Change |
|---|---|
| `placeOrderAction` | A new `placeOrder` error `stockShort` → `redirect` to `/cart?notice=stockChanged`. The draft is kept. If `soldOut` is non-empty, it calls `revalidateCatalog()` (R10). `cartChanged` is unchanged. |
| `saveCheckoutDetailsAction` | Unchanged. The review page's redirect covers a cart that needs attention. |

## Admin routes

| Route | Change |
|---|---|
| `/{locale}/admin` | + stock panel: "N out of stock" → `/admin/products?stock=out`, "N low stock" → `/admin/products?stock=low`, or "All products are in stock". |
| `/{locale}/admin/products` | + `stock` = `out` \| `low` (anything else ignored). It combines with `q` and `category`, and the filter form keeps it. + Stock column with a status badge. |
| `/{locale}/admin/products/new` | + required field `stock` |
| `/{locale}/admin/products/{id}` | + read-only "In stock: N" and the optional field `stockChange` |
| `/{locale}/admin/orders/{orderNumber}` | The status confirmation step says what happens to stock (R7) |

### Product form fields

| Field | Form | Rule (data-model §3) |
|---|---|---|
| `stock` | create only | required, 0–9999 |
| `stockChange` | edit only | optional signed whole number, `+12`, `12`, `-3` or `−3`; empty or 0 means none |

On an error the form returns, with the typed values kept (`key={state.nonce}`, 008), the field
error and the current stock. A stale `version` (another admin saved other fields) is still
refused as today, and the stock change is not applied either.

### Order status action (`changeOrderStatusAction`)

| Step | Change |
|---|---|
| `intent=review` | `confirm` state gains `stockEffect: "release" \| "take" \| "none"` and `deliveredNoRestock: boolean`, for the message |
| `intent=confirm` | A new result `stockShort` (with localized product names) is shown as an error, and the status is unchanged. On success with `availabilityChanged`, it calls `revalidateCatalog()` (R10). `updateTag("popularity")` is unchanged. |

## Message keys (both `en.json` and `ar.json`)

- `catalog.outOfStock`
- `cart.errors.outOfStock`
- `cart.notices.stockCapped` (`{available}`)
- `cart.line.onlyAvailable` (`{available}`)
- `cart.line.fitToStock` (`{available}`)
- `cart.line.outOfStock`
- `cart.summary.needsAttention`
- `cart.summary.checkoutUnavailable`
- `cart.notices.stockChanged`
- the reworded `cart.notices.mergeQuantityCapped`
- `admin.home.stock.*` (`title`, `outOfStock`, `lowStock`, `allInStock`, with ICU plurals)
- `admin.products.stock.*` (`column`, `filterLabel`, `filterAll`, `filterLow`, `filterOut`, `levelLow`, `levelOut`, `current`, `changeLabel`, `changeHint`, `startLabel`)
- `admin.products.errors.stockInvalid`, `stockChangeInvalid`, `stockOutOfRange` (`{current}`)
- `admin.orders.confirm.stockRelease`, `stockTake`, `stockNone`, `stockDeliveredNoRestock`
- `admin.orders.errors.stockShort` (`{products}`)

Numbers in these messages go through ICU `{n, number}` with the app's Western-digit formats.

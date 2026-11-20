# Implementation Plan: Product Inventory and Stock

**Branch**: `011-product-inventory` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/011-product-inventory/spec.md`

## Summary

Every product gets a stock count:
- Staff change it with a signed amount ("+12", "−3"), applied at save time, so it is never stale.
- Out-of-stock products keep their place in every listing, show an "Out of stock" label and
  can't be added to the cart.
- The cart caps quantities at the stock but never changes by itself. Lines that are now above
  stock or sold out show a message and a "Change to N" fix, and checkout waits until they are
  fixed.
- Placing an order takes stock in the same transaction that creates it, under row locks, so the
  last unit sells exactly once. Cancelling a Pending order returns the stock; cancelling a
  Delivered order does not; restoring takes it again or is refused.
- The admin overview counts low (1–5) and out-of-stock products, and links to a filtered product
  list.

Technical approach:
- **Data** (R1, R2, R7): `products.stock` with a 0–9999 CHECK, starting at 20 for existing
  products, and `orders.stock_held`, which records whether an order's units are currently taken.
  The rules (`stockLevel`, `maxCartQuantity`, `findStockShortages`, `stockEffect`) are pure
  functions with unit tests.
- **Placement** (R3, R4): inside `placeOrder`'s existing transaction:
  1. lock the cart's product rows (`FOR UPDATE`, ordered by id);
  2. check shortages;
  3. decrement.
  A shortage writes nothing and redirects to `/cart?notice=stockChanged`.
- **Cart** (R5, R6):
  - Add, set and merge cap at `min(stock, 10)`, and a new `fitCartLineAction` does "Change to N".
  - `localizeCart` derives each line's availability. The page still never writes, and checkout
    routes redirect to the cart while it needs attention.
- **Order status** (R7): `changeOrderStatus` applies `stockEffect` in its transaction and refuses
  a restore when stock is short.
- **Admin** (R8, R11): a create-only `stock` field and an edit-only `stockChange` field, applied
  by a guarded `stock = stock + Δ` in the product save transaction. Also a stock column, a
  filter and the overview panel.
- **Caching** (R10): availability flips expire the `catalog` tag. Plain count changes don't,
  because customers can't see counts.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: all existing:
- Next.js 16.4.6 (Server Actions, `redirect`, `updateTag`) and React 19.3.0
- next-intl 4 (ICU plurals, `useFormatter`)
- Prisma 7.10 (interactive transactions, parameterized `$queryRaw` / `$executeRaw`)
- Zod 4, Tailwind CSS 4.3.3, shadcn/ui
- A shadcn `Badge` copy, which uses the installed `class-variance-authority`

**No new runtime dependency.**

**Storage**: PostgreSQL 17 through Prisma. One migration, `product_stock`
([data-model.md](./data-model.md) §1):
- `products.stock` (default 20 for existing rows, then default 0) and its CHECK;
- `orders.stock_held` and its backfill.

**Testing**:
- **Vitest**:
  - new `stock-rules.test.ts`;
  - extended `order-status-rules`, `cart-rules` (merge with limits), `localize-cart` and
    `product-input` tests.
- **Playwright**:
  - five new specs, one per story: `admin-stock.spec.ts` (US1), `stock-availability.spec.ts` (US2), `cart-stock.spec.ts` (US3), `stock-orders.spec.ts` (US4) and `admin-stock-overview.spec.ts` (US5). All run in the serial `catalog-mutating` project,
    because they change stock that listings read. `stock-orders.spec.ts` covers the concurrent
    last-unit race with ten browser contexts (SC-001) and the stock invariant (SC-002). Each spec
    runs axe in both locales.
  - The existing `cart-limits`, `checkout`, `admin-products`, `admin-orders` and `admin-no-js`
    specs must keep passing. Test helpers that create temporary products give them stock 20.

**Target Platform**: modern evergreen browsers (e2e on Chromium), phones from 360 px up, a Node
server on Vercel.

**Project Type**: web application (one Next.js app).

**Performance Goals**:
- SC-006 (measured in tasks T060: median of 20 placements before and after): placement adds one indexed `SELECT … FOR UPDATE` over at most 50 product rows and one
  update per line, inside a transaction that already locks the user row. That is a few
  milliseconds.
- Card reads add one integer column.
- The cart page adds `stock` to its existing select.
- The admin overview adds two `count` queries over a catalog of hundreds of rows.

**Constraints**:
- Everything works without JavaScript: the disabled add button, "Change to N", the admin fields
  and the filter.
- Cart reads never write (006 U1, clarification Q4).
- Stock numbers never reach browsing pages (FR-009). Only a boolean leaves the server there.
- No `.bind()` on Server Actions.
- Logical (RTL-safe) classes only.
- Raw SQL only parameterized.
- The seed stays create-only.
- Read `node_modules/next/dist/docs/` before relying on `redirect` inside Server Actions and on
  `updateTag` semantics (AGENTS.md).

**Scale/Scope**:
- A catalog of tens to a few hundred products, carts of at most 50 lines, and orders limited
  per customer (007).
- One migration and one new pure module (`stock-rules.ts`).
- New components: `Badge` (ui), `StockBadge` and the stock panel.
- One new Server Action (`fitCartLineAction`).
- Changes to the cart, checkout, order-status and product stores and their actions, `queries.ts`,
  `localize.ts`, `localize-cart.ts`, `cart-rules.ts`, `order-status-rules.ts`, `product-input.ts`,
  `ProductCard`, `AddToCartForm`, the cart line and summary, the admin product form, table and
  overview, and the order status form.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | Every label, notice and error is a key in both message files ([contracts/routes-and-actions.md](./contracts/routes-and-actions.md)). Counts use ICU plurals and the locale formatter with Western digits. Badges and line messages use logical placement (`start-*`). Pages are axe-checked in both locales. Product data needs no new bilingual fields: stock is a number. | ✅ |
| II. Type safety & validation | No `any`. `stock` and `stockChange` are Zod-validated, with Arabic digits and the Unicode minus normalized. Range limits are enforced again by the guarded update and the CHECK. Quantities and stock come only from the database. The page's "N" is never trusted: "Change to N" re-reads the stock. | ✅ |
| III. Mobile-first UX | Phone layouts first. Pending states come from the existing form `isPending` and `PendingLinkIndicator`. Every new failure has a translated, actionable message: what to change, a one-click fix, or the product that is short. Disabled controls use `aria-disabled` with visible text, not color alone. | ✅ |
| IV. Tested commerce logic | Stock and availability checks are named in this principle. `findStockShortages`, `maxCartQuantity`, `stockLevel`, `stockEffect`, the merge with limits and `stockChangeSchema` are pure and unit-tested. Placement, cancellation, restore and the concurrent race are tested end to end against PostgreSQL. | ✅ |
| V. Built only when needed | No variants, suppliers, purchase orders, stock history, back-in-stock alerts, "only N left" or an "in stock only" filter (FR-025). One column per table, no new tables. `stock_held` is needed for the clarified Delivered rule (R7), so it isn't speculative. | ✅ |
| VI. Secure by default | Stock changes are admin-only through `authorizeAdminAction`. Cart and checkout actions resolve the owner from the session or cookie as today. Raw SQL (`FOR UPDATE`, `stock + Δ`) is parameterized. Logs carry ids and integers only. Stock counts aren't exposed to customers beyond FR-009. | ✅ |
| VII. Garden design & content | The badges use theme tokens and the `label-caps` style. The out-of-stock state is muted, not alarming. There is no religious-occasion content. The new shadcn `Badge` is themed. The admin stock filter is a native `<select>` (Complexity Tracking). | ✅ |
| VIII. Single currency & integer prices | No new amounts. Totals still come from `cartTotalMinor` and are shown through `Price`. | ✅ |
| Tech stack | Existing stack only. The schema change is a committed migration. | ✅ |

**Post-design re-check (after Phase 1)**: ✅ No violations. Points to carry into tasks and review:
- **Spec wording**: during planning, three spec passages were aligned with clarification Q4 (the
  cart never changes itself):
  - US3 scenario 7: steppers keep 1–10 so they don't reveal stock.
  - US4 scenarios 2–3 and FR-014: a shortage at placement goes to the cart, not the "cart
    changed" review.
  - The matching edge case.
- **`changeOrderStatus` roll-back** (R7): the status update runs first, so a shortage on restore
  must throw inside the transaction (a typed `StockShortError`) and be mapped to a result
  outside it. Otherwise the status change would commit.
- **Existing tests**: temporary products in e2e helpers need a stock value. `cart-limits.spec.ts`
  must still see the 10-per-product cap, so give those products stock ≥ 10.
- **008 note**: `src/app/[locale]/admin/page.tsx` says "no statistics (out of scope)". Update the
  comment to mention the stock panel (FR-021).
- **CLAUDE.md**:
  - Add feature 011 to the overview.
  - **Catalog**: `stock`, `inStock` only on customer views.
  - **Cart**: `maxCartQuantity`, availability, `fitCartLineAction`, checkout redirect.
  - **Checkout**: the product-row locks and `stockShort` → `/cart?notice=stockChanged`.
  - **Admin panel**: `stockChange`, `stock_held` and `stockEffect`, the overview panel and
    filter.
  - Remove "stock limits" from the "There is no…" sentence.

## Project Structure

### Documentation (this feature)

```text
specs/011-product-inventory/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R13
├── data-model.md        # Phase 1: migration, derived values, validation, stockHeld states, store changes
├── quickstart.md        # Phase 1: validation guide
├── contracts/
│   ├── routes-and-actions.md  # Routes, redirects, Server Actions, form fields, message keys
│   └── ui-stock.md            # Badges, cart line and summary, admin form, table, overview
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 (/speckit-tasks; not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                # + Product.stock, Order.stockHeld
├── migrations/<timestamp>_product_stock/        # new: columns, defaults, CHECK, backfill
└── seed.ts                                      # created sample products get SEED_STOCK (20)

src/
├── app/[locale]/
│   ├── cart/page.tsx                            # ?notice=stockChanged
│   ├── cart/actions.ts                          # outOfStock, stockCapped; + fitCartLineAction
│   ├── checkout/page.tsx, checkout/review/page.tsx   # redirect to /cart when needsAttention
│   ├── checkout/actions.ts                      # stockShort → redirect; soldOut → revalidateCatalog
│   ├── products/[productSlug]/page.tsx          # StockBadge, AddToCartForm available
│   ├── admin/page.tsx                           # stock panel
│   ├── admin/products/page.tsx                  # ?stock=low|out
│   ├── admin/products/actions.ts                # stock / stockChange results
│   └── admin/orders/actions.ts                  # stockEffect in confirm; stockShort; revalidate
├── components/
│   ├── ui/badge.tsx                             # new (shadcn copy, themed)
│   ├── catalog/stock-badge.tsx                  # new
│   ├── catalog/product-card.tsx                 # badge + available
│   ├── cart/add-to-cart-form.tsx                # available prop
│   ├── cart/cart-line.tsx, cart-summary.tsx, cart-notices.tsx   # availability, needsAttention
│   ├── admin/product-form.tsx                   # stock / stockChange fieldset
│   ├── admin/admin-product-table.tsx            # stock column, level badge, stock filter
│   ├── admin/admin-stock-panel.tsx              # new
│   ├── admin/order-status-form.tsx              # stock sentence, stockShort alert
│   └── style-guide/                             # + badge and stock states
├── lib/
│   ├── catalog/stock-rules.ts                   # new, pure: LOW_STOCK_THRESHOLD, MAX_STOCK, stockLevel, findStockShortages
│   ├── catalog/queries.ts, localize.ts          # select stock; expose inStock only
│   ├── cart/cart-rules.ts                       # maxCartQuantity; mergeCartLines(limitFor)
│   ├── cart/cart-store.ts                       # caps, outOfStock, fitItemToStock, merge limits, stock in rows
│   ├── cart/localize-cart.ts                    # availability, needsAttention
│   ├── checkout/order-store.ts                  # locks, shortages, decrement, soldOut
│   ├── checkout/log.ts                          # stock events
│   ├── admin/order-status-rules.ts              # stockEffect
│   ├── admin/order-admin-store.ts               # apply stockEffect, StockShortError, stockHeld
│   ├── admin/product-input.ts                   # stock, stockChangeSchema
│   ├── admin/product-store.ts                   # create stock, guarded Δ, countStockLevels, list/form stock
│   └── admin/log.ts                             # stock events
messages/en.json, messages/ar.json               # keys in contracts/routes-and-actions.md
playwright.config.ts                             # + the five stock specs in CATALOG_MUTATING
CLAUDE.md                                        # see the post-design re-check

tests/
├── unit/stock-rules.test.ts                     # new
│        (+ order-status-rules, cart-rules, localize-cart, product-input cases)
└── e2e/
    ├── admin-stock.spec.ts                      # new, catalog-mutating (US1)
    ├── stock-availability.spec.ts               # new, catalog-mutating (US2)
    ├── cart-stock.spec.ts                       # new, catalog-mutating (US3)
    ├── stock-orders.spec.ts                     # new, catalog-mutating (US4: race, invariant)
    ├── admin-stock-overview.spec.ts             # new, catalog-mutating (US5)
    └── helpers/                                 # set stock by SQL; temporary products get stock
```

**Structure Decision**: the existing single Next.js app. Stock rules shared by the catalog, cart,
checkout and admin live in `src/lib/catalog/stock-rules.ts` (pure, no Prisma). Cart- and
order-specific rules extend their existing pure modules (`cart-rules.ts`, `order-status-rules.ts`).
Every write stays in the store that already owns the table's transactions.

## Complexity Tracking

| Deviation | Why it's needed | Simpler alternative rejected because |
|-----------|-----------------|--------------------------------------|
| A native `<select>` for the admin stock filter, styled with theme tokens, instead of shadcn/ui's Radix `Select` (Principle VII) | The filter must work without JavaScript, like every admin page (008). 008 (R16) and 010 made the same choice. | A Radix `Select` renders a button that does nothing before hydration. |
| Raw parameterized SQL for `SELECT … FOR UPDATE` and the guarded `stock = stock + Δ` | Prisma has no row-lock API. A relative update with a range guard in one statement is what makes concurrent changes safe (R3, R8). | Prisma's `update` with `increment` can't add the range condition, and `updateMany` can't return the new value. A read-then-write without a lock races. Both statements are parameterized (Principle VI allows this). |

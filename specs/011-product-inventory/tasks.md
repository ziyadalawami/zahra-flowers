---

description: "Task list for 011-product-inventory"
---

# Tasks: Product Inventory and Stock

**Input**: Design documents from `specs/011-product-inventory/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/routes-and-actions.md](./contracts/routes-and-actions.md),
[contracts/ui-stock.md](./contracts/ui-stock.md), [quickstart.md](./quickstart.md)

**Tests**: Included. Constitution Principle IV names stock and availability checks and checkout
and order creation. plan.md and research R13 require unit tests for the pure stock rules and e2e
checks against PostgreSQL, including the concurrent last-unit race (SC-001), without JavaScript and
in RTL.

**Organization**: Tasks are grouped by user story, numbered as in spec.md:
- US1: staff set stock
- US2: out-of-stock label and add refused
- US3: the cart never holds more than the store has
- US4: stock goes down on order and back up on cancel
- US5: admin low and out-of-stock view

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: The user story the task belongs to (US1–US5)

## Conventions for every task

- **Next.js**: read the relevant guide in `node_modules/next/dist/docs/` before relying on
  `redirect` inside a Server Action and `updateTag` (AGENTS.md).
- **CLAUDE.md rules**:
  - `Link`, `redirect` and `useRouter` come from `@/i18n/navigation`.
  - No literal text in JSX, and no literal `aria-label`/`alt`/`title`/`placeholder`.
  - Logical Tailwind utilities only (`start-*`, `ms-*`, `text-start`, `text-end`).
  - No `any`.
  - Lucide icons at `strokeWidth={1.25}`; transitions 150–200 ms.
  - Every new message key goes into **both** `messages/en.json` and `messages/ar.json`, with
    camelCase keys, natural Arabic and no letter-spacing.
- **Numbers**: stock counts in admin and in "Only N available" go through ICU `{n, number}` or
  `useFormatter` / `getFormatter`, with Western digits as elsewhere. Prices only through `Price`.
- **Customer pages never receive a stock number** except `available` on a short cart line or a
  capped-add notice (FR-009). Card and detail views carry `inStock: boolean` only.
- **Server Actions**: passed straight to `useActionState`, never bound with `.bind()`; the locale
  goes in a hidden field.
- **Raw SQL**: only `$queryRaw` / `$executeRaw` tagged templates (parameterized), as plan.md
  Complexity Tracking allows.
- **Cart reads never write** (006 analysis U1, clarification Q4).
- **No `loading.tsx`** anywhere touched here. Links show `PendingLinkIndicator`.
- **e2e specs**:
  - Check axe with `expectNoSeriousA11yIssues` (`tests/e2e/helpers/axe.ts`) in `/en` and `/ar`.
  - SQL goes through `sql` from `tests/e2e/helpers/users.ts`, with parameters.
  - Reuse `createTempProduct` (admin.ts / cart.ts), `signUpAdminAndLogIn`, `customerWithCart`,
    `fillCheckoutDetails`, `continueToReview`, `placeOrder`, `submitPlaceOrder`,
    `refreshCatalogCache`.
- **Logs**: ids and integers only (FR-023, research R12).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The schema change, the seed and test fixtures that every story depends on.

- [ ] T001 Update `prisma/schema.prisma` per data-model.md §1:
  - Add `stock Int @default(0)` to `Product`, with the `///` comment "Units the store can still sell, 0–9999 (CHECK products_stock_range; specs/011-product-inventory research R1). Changed by orders (R3, R7) and by signed admin changes (R8), never overwritten."
  - Add `stockHeld Boolean @default(true) @map("stock_held")` to `Order`, with the comment "True while this order's units are out of stock: set at placement, cleared when cancelled from PENDING, set again when restored (011 research R7)."
- [ ] T002 Create the migration with `npx prisma migrate dev --create-only --name product_stock` and edit `prisma/migrations/<timestamp>_product_stock/migration.sql` so it runs, in this order (research R2):
  1. `ALTER TABLE "products" ADD COLUMN "stock" INTEGER NOT NULL DEFAULT 20;`
  2. `ALTER TABLE "products" ALTER COLUMN "stock" SET DEFAULT 0;`
  3. `ALTER TABLE "products" ADD CONSTRAINT "products_stock_range" CHECK ("stock" >= 0 AND "stock" <= 9999);`
  4. `ALTER TABLE "orders" ADD COLUMN "stock_held" BOOLEAN NOT NULL DEFAULT true;`
  5. `UPDATE "orders" SET "stock_held" = ("status" <> 'CANCELLED');`

  Then run `npm run db:migrate`. Confirm `npx prisma migrate dev` reports no drift, and that `UPDATE products SET stock = -1 …` fails with `products_stock_range`.
- [ ] T003 [P] In `prisma/seed.ts`, add `const SEED_STOCK = 20;` and set `stock: SEED_STOCK` only in the **create** data of sample products. Never touch stock in an update path: the seed stays create-only (008 research R15). Extend `tests/unit/seed-plan.test.ts` or `catalog-seed.test.ts` if they assert the created product shape.
- [ ] T004 [P] Give every temporary e2e product stock, because after T002 the column defaults to 0 (out of stock):
  - add `stock` with the value `20` to the insert column lists in `createTempProduct` in `tests/e2e/helpers/admin.ts` and `tests/e2e/helpers/cart.ts` (`cart-limits.spec.ts` needs ≥ 10);
  - add `export async function setStock(productIdValue: string, stock: number): Promise<void>` and `export async function readStock(productIdValue: string): Promise<number>` to `tests/e2e/helpers/cart.ts`, both via `sql`.
- [ ] T005 [P] In `tests/e2e/global-setup.ts`, after `db:seed`, run `UPDATE products SET stock = 500` through the `sql` helper from `helpers/users.ts`. Seeded products would otherwise run out across repeated e2e runs, because every checkout spec orders them. Add a comment citing 011 tasks T005.
- [ ] T006 [P] Add `src/components/ui/badge.tsx`, the shadcn/ui `Badge` copy (cva, `data-slot="badge"`, `rounded-sm`, `label-caps`). Its variants:
  - `muted`: `bg-muted text-muted-foreground`
  - `warning`: warning token text on a light background built from the theme tokens
  - `destructive-outline`: `border-destructive text-destructive`

  Use no hex values. Check contrast with the existing tokens, and if a new token pair is needed, add it to `globals.css` and `src/lib/design-tokens.ts` so `theme-contrast.test.ts` passes.

**Checkpoint**: migration applied; e2e fixtures and seed produce sellable products; `npm run typecheck` passes.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The pure stock rules and the customer-facing `inStock` flag that all stories read.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [ ] T007 [P] Write `tests/unit/stock-rules.test.ts` first (it must fail before T008). It covers:
  - `stockLevel(0) === "out"`, `stockLevel(1) === "low"`, `stockLevel(5) === "low"`, `stockLevel(6) === "ok"`;
  - `isOutOfStock`;
  - `findStockShortages(lines, stockById)`:
    - it returns the product ids whose line quantity > stock, in line order;
    - it treats a missing id as stock 0;
    - it returns an empty array when all fit;
    - equal quantity and stock fits;
  - the constants `LOW_STOCK_THRESHOLD === 5` and `MAX_STOCK === 9999`.
- [ ] T008 [P] Create `src/lib/catalog/stock-rules.ts`: pure, with no Next or Prisma imports, and a header comment citing 011 research R1, R3. It exports:
  - `LOW_STOCK_THRESHOLD = 5`, `MAX_STOCK = 9999`
  - `type StockLevel = "ok" | "low" | "out"`
  - `stockLevel(stock: number): StockLevel` — "out when stock is 0, low when stock is from 1 to 5"
  - `isOutOfStock(stock: number): boolean`
  - `findStockShortages(lines: readonly { productId: string; quantity: number }[], stockById: ReadonlyMap<string, number>): string[]`
- [ ] T009 Add `stock: true` to every card and detail select in `src/lib/catalog/queries.ts`: the cached shop catalog read used by `loadListing`, the featured list, and the product detail read. Keep `CARD_IMAGES` unchanged.
- [ ] T010 In `src/lib/catalog/localize.ts`, add `inStock: boolean` (`!isOutOfStock(stock)`) to `ProductCardView` and to the product detail view. The input types gain `stock: number`, and the number is **not** copied into any view (FR-009). Update `tests/unit/localize-card.test.ts` with an in-stock and an out-of-stock case. Assert that the view has no `stock` key.
- [ ] T011 [P] Add stock events to `src/lib/admin/log.ts` (`stockAdjusted` with adminId, productId, delta, newStock; `stockReleased` and `stockRetaken` with adminId, orderId; `stockShortOnRestore` with adminId, orderId, productIds) and to `src/lib/checkout/log.ts` (`stockTaken` with orderId and line count; `stockShortAtPlacement` with userId and productIds), following each file's existing helper shape. Use ids and integers only.

**Checkpoint**: `npx vitest run tests/unit/stock-rules.test.ts tests/unit/localize-card.test.ts` passes; the shop renders unchanged.

---

## Phase 3: User Story 1 - Staff set each product's stock (Priority: P1) 🎯 MVP

**Goal**: Staff enter a starting stock when creating a product, and change it on edit by a signed amount applied at save time. It never goes stale and never leaves 0–9999 (clarification Q5, research R8).

**Independent Test**: In the admin panel, open a product with stock 10, save "+5" → 15; "−20" → refused, with an error naming 15; `2.5` and `abc` → refused; `٣` → +3. In Arabic and without JavaScript. Place an order while the form is open: the save still succeeds (quickstart 1–5).

### Tests for User Story 1

- [ ] T012 [P] [US1] Extend `tests/unit/product-input.test.ts` (write it before T013):
  - `stock` on create: required; "whole number 0–9999; Latin or Arabic-Indic digits"; `-1`, `10000`, `2.5`, `abc` and empty fail with `stockInvalid`.
  - `stockChange` on edit: "optional; `^[+\-−]?\d{1,4}$` after digit normalization; empty or 0 means no change". So `+12` → 12, `12` → 12, `-3` → −3, `−3` (U+2212) → −3, `٣` → 3, `+٠` → 0 (no change), and `2.5`, `--3`, `+12345`, `abc` fail with `stockChangeInvalid`.
- [ ] T013 [P] [US1] Create `tests/e2e/admin-stock.spec.ts` (add `admin-stock` to `CATALOG_MUTATING` in `playwright.config.ts`). It covers:
  - A new product without stock shows the required error; with `7` it saves with stock 7.
  - Edit "In stock: 20" with `+5` → reload shows 25. `-30` → a field error mentioning 25, other typed fields kept. `abc` → an error.
  - An order placed by SQL (`update products set stock = stock - 2`) between opening the form and saving `+5` → final 23 (no stale error).
  - The same without JavaScript (`javaScriptEnabled: false` context).
  - The Arabic form with `٣`.
  - axe on `/en` and `/ar` edit pages.

### Implementation for User Story 1

- [ ] T014 [US1] In `src/lib/admin/product-input.ts`, add `stockSchema` (create: required, 0–`MAX_STOCK`, digits normalized with `toLatinDigits`, error key `stockInvalid`) and `stockChangeSchema` (edit: optional, regex `^[+\-−]?\d{1,4}$` after normalizing digits and replacing U+2212 with `-`, empty or 0 → `0`, error key `stockChangeInvalid`). Wire them into the create and edit input parsers, so the create input has `stock: number` and the edit input has `stockChange: number`. Extend `product-form-values.ts` so typed values come back after an error.
- [ ] T015 [US1] In `src/lib/admin/product-store.ts`:
  - **`createProduct`**: writes `stock`.
  - **`readAdminProductForm`**: returns `stock`.
  - **`updateProduct`**, after the version-guarded `updateMany` succeeds and only when `stockChange !== 0`, in the same transaction:
    - run `tx.$queryRaw\`UPDATE "products" SET "stock" = "stock" + ${delta} WHERE "id" = ${id} AND "stock" + ${delta} BETWEEN 0 AND ${MAX_STOCK} RETURNING "stock"\``;
    - if no row comes back, read the current stock and throw a typed `StockOutOfRangeError { current }` to roll back;
    - catch it outside the transaction and return a new `ProductWriteResult` `{ result: "stockOutOfRange", current }`;
    - return `newStock` on success.

  Orders never change `version` (FR-003).
- [ ] T016 [US1] In `src/app/[locale]/admin/products/actions.ts`:
  - map `stockOutOfRange` to the field error `stockOutOfRange` with `{ current }` in `AdminActionState`;
  - log `stockAdjusted` when the change is non-zero;
  - keep calling `revalidateCatalog()` on success (SC-005).
- [ ] T017 [US1] In `src/components/admin/product-form.tsx`, add a "Stock" fieldset after the price fields (contracts/ui-stock.md "Admin product form"):
  - **create**: a required `Input name="stock" inputMode="numeric"` with a hint;
  - **edit**: read-only "In stock: N" (formatted) and `Input name="stockChange" inputMode="text"` with a hint;
  - field errors are linked by `aria-describedby`, and the current stock is shown in the error.
  - It must work without JavaScript.

  In the same change, update the one existing e2e test that creates a product through this form: the "Add product" test in `tests/e2e/admin-products.spec.ts` (it opens `/en/admin/products/new` from the "Add product" link). Fill the new required "Stock" field (for example `getByRole("textbox", { name: /^Stock/ }).fill("12")`), and assert that the created row has `stock = 12` via `productBySlug`. Edit-only tests (`admin-products`, `admin-no-js`, `admin-photos`) need no change, because `stockChange` is optional. The `/ar/admin/products/new` axe check in the same file stays as it is.
- [ ] T018 [P] [US1] Add the message keys to `messages/en.json` and `messages/ar.json`: `admin.products.stock.{current,changeLabel,changeHint,startLabel,startHint}` and `admin.products.errors.{stockInvalid,stockChangeInvalid,stockOutOfRange}` (`{current, number}`).

**Checkpoint**: US1 is fully functional. Staff can manage stock; nothing customer-facing changes yet.

---

## Phase 4: User Story 2 - Customers see what is out of stock and cannot add it (Priority: P1)

**Goal**: An "Out of stock" label on every card and product page. The add-to-cart control is unavailable, and the server refuses adds at stock 0. The product keeps its listing place (FR-006–FR-009, research R9).

**Independent Test**: Set a product to 0. Shop, category, search, occasion, home and product page all show the label, in en and ar. The add button is disabled. A no-JavaScript post of the add form shows "This product is out of stock" and the cart is unchanged. Sort orders and counts are unchanged (quickstart 6–7).

### Tests for User Story 2

- [ ] T019 [P] [US2] Create `tests/e2e/stock-availability.spec.ts` (add `stock-availability` to `CATALOG_MUTATING`). With a temp product set to stock 0 via `setStock` and `refreshCatalogCache`, it checks:
  - The label is on its card on `/en/shop`, `/ar/shop`, its category, `?q=` search and the product page, and the add button is `aria-disabled`.
  - The card's position in `?sort=price-asc` and the result count are the same as with stock 20.
  - A no-JavaScript context posts the card form and gets the out-of-stock notice; `cartCount` is unchanged.
  - Setting stock back to 5 (and refreshing the cache) makes it addable again.
  - axe in both locales.

### Implementation for User Story 2

- [ ] T020 [US2] In `src/lib/cart/cart-store.ts` `addItem`, select `stock` with the product. At `stock === 0`, return `{ ok: false, error: "outOfStock" }` before touching the cart. Add `"outOfStock"` to `CartError`. (The capping half comes in US3, T030.)
- [ ] T021 [US2] In `src/app/[locale]/cart/actions.ts` `addToCartAction`, map `outOfStock` to the translated error `cart.errors.outOfStock` in `CartActionState`, the same with or without JavaScript. Extend `src/lib/cart/action-state.ts` types if the error union is listed there.
- [ ] T022 [P] [US2] Create `src/components/catalog/stock-badge.tsx` (Server Component): a `Badge variant="muted"` with `t("catalog.outOfStock")`. Export also a visually hidden `StockSuffix` for the card's link text (contracts/ui-stock.md "Out-of-stock badge").
- [ ] T023 [US2] In `src/components/cart/add-to-cart-form.tsx`, add the prop `available: boolean`. When false:
  - render the same-size button with the text "Out of stock", `disabled` and `aria-disabled="true"`;
  - on the `page` variant, don't render `QuantityStepper`;
  - keep the `<form>` element.

  When true, nothing changes.
- [ ] T024 [US2] In `src/components/catalog/product-card.tsx`:
  - when `!product.inStock`, place `StockBadge` over the photo's top-start corner (`start-2 top-2`) and add `StockSuffix` inside the product link;
  - pass `available={product.inStock}` to `AddToCartForm`.
- [ ] T025 [US2] In `src/app/[locale]/products/[productSlug]/page.tsx`, show `StockBadge` next to the price when `!product.inStock` and pass `available={product.inStock}` to `AddToCartForm`.
- [ ] T026 [P] [US2] Add the message keys `catalog.outOfStock`, `catalog.outOfStockSuffix` (", out of stock") and `cart.errors.outOfStock` to both message files.
- [ ] T027 [P] [US2] Add a "Stock" section to the style guide (`src/components/style-guide/` and both message files): `Badge` in all three variants, and a product card in its out-of-stock state.

**Checkpoint**: US1 + US2 work. Customers can't add sold-out products.

---

## Phase 5: User Story 3 - The cart never holds more than the store has (Priority: P1)

**Goal**: Every customer action caps quantities at `min(stock, 10)`. The cart page shows "Only N available" with "Change to N", or "Out of stock", without ever changing the cart by itself. Checkout waits until it is fixed (clarification Q4, research R5, R6).

**Independent Test**: Stock 3: add 5 → 3 with a notice. Cart 3, stock → 1: reloads keep 3; the line says "Only 1 available"; Checkout is disabled; `/checkout` redirects to `/cart`; "Change to 1" fixes it. Stock 0 → "Out of stock" line, only Remove. Guest-cart merge is capped (quickstart 8–13).

### Tests for User Story 3

- [ ] T028 [P] [US3] Extend `tests/unit/cart-rules.test.ts` (before T031). It covers:
  - `maxCartQuantity(stock)` = `min(stock, 10)`, including 0, 3 and 50;
  - `mergeCartLines(account, guest, limitFor)`:
    - guest added only up to the limit;
    - an account line never lowered when its quantity is above the limit (account 5, limit 2 → 5);
    - a guest-only product with limit 0 not added;
    - `quantityCapped` true in each limited case;
    - existing 50-line behaviour unchanged.
- [ ] T029 [P] [US3] Create `tests/unit/localize-cart.test.ts`:
  - `availability` is `{ kind: "ok" }` when quantity ≤ stock, `{ kind: "short", available: n }` when quantity > stock > 0, and `{ kind: "outOfStock" }` when stock is 0;
  - `needsAttention` is true iff any line isn't ok;
  - ok lines carry no `available`;
  - totals are unchanged (they use the cart as it is).
- [ ] T030 [P] [US3] Create `tests/e2e/cart-stock.spec.ts` (add `cart-stock` to `CATALOG_MUTATING`) covering quickstart scenarios 8–13:
  - the capped add notice;
  - the short line with reload unchanged and the `cart_items` row unchanged by SQL;
  - "Change to N" with and without JavaScript;
  - the out-of-stock line;
  - `/en/checkout` and `/en/checkout/review` redirect to `/en/cart`;
  - the guest → account merge capped;
  - axe on the cart with a short and an out-of-stock line in `/en` and `/ar`.

### Implementation for User Story 3

- [ ] T031 [US3] In `src/lib/cart/cart-rules.ts`:
  - add `maxCartQuantity(stock: number): number`;
  - change `mergeCartLines(account, guest, limitFor: (productId: string) => number)` so that:
    - a guest quantity is added up to `limitFor(id)`;
    - an account line's quantity is never lowered;
    - a guest-only product with limit 0 is skipped;
    - `quantityCapped` is set whenever a limit applied (research R5).
- [ ] T032 [US3] In `src/lib/cart/cart-store.ts`:
  - **`addItem`**: cap with `LEAST(… , ${maxCartQuantity(stock)})` in the upsert, and return `capped` together with `available` when the stock (not the 10 limit) was the reason. Building on T020.
  - **`setItemQuantity`**: read `stock`; at 0 return `outOfStock`; otherwise cap at `maxCartQuantity(stock)` and report `capped` and `available`.
  - **New `fitItemToStock(owner, productSlug)`**: in one transaction, read the line and the stock, then set `quantity = min(quantity, maxCartQuantity(stock))`. It never raises, returns `outOfStock` at 0, and returns `productNotFound` for an unknown line.
  - **`mergeGuestCartIntoAccount`**: read `stock` for both carts' product ids and pass `limitFor`.
  - **`readCartRows`**: select `product.stock`. It still never writes.
- [ ] T033 [US3] In `src/lib/cart/localize-cart.ts`:
  - add `stock: number` to the row input;
  - add `availability: { kind: "ok" } | { kind: "short"; available: number } | { kind: "outOfStock" }` to `CartLineView`;
  - add `needsAttention: boolean` to `CartView` (with `false` in `EMPTY_CART_VIEW`).
  - Don't copy `stock` into the view.
- [ ] T034 [US3] In `src/app/[locale]/cart/actions.ts`:
  - **`setCartQuantityAction`**: map `outOfStock` and the capped result to the `cart.notices.stockCapped` notice (`{available}`); **`addToCartAction`** maps the capped result the same way.
  - **New `fitCartLineAction(previous, formData)`**: fields `locale` and `productSlug`. It validates with the existing schemas, resolves the owner with `resolveCartOwner`, calls `fitItemToStock`, and returns `CartActionState` the same way as `setCartQuantityAction`. It is exported for `useActionState` and never bound.
- [ ] T035 [US3] In `src/components/cart/cart-line.tsx` (and `cart-line-shell.tsx` if the layout lives there), render the line's availability (contracts/ui-stock.md "Cart line"):
  - **`short`**: "Only N available" plus a "Change to N" small secondary `Button` in a form posting `fitCartLineAction` with hidden `locale` and `productSlug`;
  - **`outOfStock`**: an "Out of stock" text, the stepper hidden, Remove kept, and `opacity-70`;
  - the message is linked by `aria-describedby`, and the result is announced through the existing live region.
  - **Loading state** (constitution III): "Change to N" is a small client form using `useActionState(fitCartLineAction, …)` directly. While `isPending`, the button is `disabled`, shows the same `LoaderCircleIcon` spinner as `AddToCartForm`, and the line gets `aria-busy="true"`.
- [ ] T036 [US3] In `src/components/cart/cart-summary.tsx`, when `needsAttention` is true, show an `Alert` (`cart.summary.needsAttention`) and replace the Checkout link with an `aria-disabled` `Button` (`cart.summary.checkoutUnavailable`). In `src/app/[locale]/cart/page.tsx`, read `searchParams.notice`; only `stockChanged` shows the top warning `Alert` (`cart.notices.stockChanged`). The page stays free of writes.
- [ ] T037 [US3] In `src/app/[locale]/checkout/page.tsx` and `src/app/[locale]/checkout/review/page.tsx`, after the login check and the cart read, `redirect({ href: "/cart", locale })` when `cart.needsAttention` is true (FR-012). The review page checks this before the draft check.
- [ ] T038 [P] [US3] Add the message keys to both files:
  - `cart.notices.stockCapped` (`{available, number}`)
  - `cart.notices.stockChanged`
  - `cart.line.onlyAvailable`, `cart.line.fitToStock` (both `{available, number}`)
  - `cart.line.outOfStock`
  - `cart.summary.needsAttention`, `cart.summary.checkoutUnavailable`

  Reword `cart.notices.mergeQuantityCapped` to cover "limited by availability or the 10-per-product limit".

**Checkpoint**: US1–US3 work. A cart can't be checked out with more than the store has. Placement isn't yet protected against races.

---

## Phase 6: User Story 4 - Stock goes down when an order is placed and back up when cancelled (Priority: P1)

**Goal**: Placement takes stock atomically under row locks, and a shortage goes to the cart. Admin status changes release, keep or re-take stock according to `stockEffect`, refusing a short restore (clarification Q1, research R3, R4, R7).

**Independent Test**:
- Stock 5, order 2 → 3.
- Shortage at "Place order" → no order, `/cart?notice=stockChanged`.
- Ten customers on the last unit → one order, stock 0.
- Pending → Cancelled → +2; restoring → −2, or refused when short.
- Delivered → Cancelled → no change (quickstart 14–21).

### Tests for User Story 4

- [ ] T039 [P] [US4] Extend `tests/unit/order-status-rules.test.ts` with the full `stockEffect` table from research R7 / data-model §4:
  - PENDING→CANCELLED held → `release`
  - DELIVERED→CANCELLED held → `none`
  - CANCELLED→PENDING and CANCELLED→DELIVERED not held → `take`
  - CANCELLED→PENDING and CANCELLED→DELIVERED held → `none`
  - PENDING↔DELIVERED → `none`
  - plus `stockHeldAfter` for each row.
- [ ] T040 [P] [US4] Create `tests/e2e/stock-orders.spec.ts` (add `stock-orders` to `CATALOG_MUTATING`). It covers:
  - placement decrements (`readStock`);
  - a shortage between review and "Place order" → URL `/en/cart?notice=stockChanged`, no new order (`findOrders`), stock unchanged, the alert visible, and "Checkout" after fixing returns to a filled details form;
  - a double submit (`submitPlaceOrder(page, 2)`) takes stock once;
  - **race (SC-001)**: ten customers (`customerWithCart` + details + review) on a product with stock 1 press "Place order" via `Promise.all`, giving exactly one order and stock 0;
  - admin Pending→Cancelled (the confirm text mentions returning stock) → +qty;
  - Cancelled→Pending with enough stock → −qty;
  - with too little stock → an error naming the product, status unchanged;
  - Delivered→Cancelled → stock unchanged, the confirm text says it won't be returned, and back to Pending leaves it unchanged;
  - cancelling an order whose product was deleted succeeds;
  - **invariant (SC-002)**: on one fresh temp product, start at a known stock S. Then, in order: admin `+5`; place an order of 2; place another of 1; cancel the first (Pending → Cancelled); mark the second Delivered and then Cancelled; restore the first to Pending; admin `−1`. After each step, assert `readStock` equals `S + Σ admin changes − Σ quantities of this product's order lines where orders.stock_held` (computed by SQL). At the end, assert it equals `S + 4 − 3`.

### Implementation for User Story 4

- [ ] T041 [US4] In `src/lib/admin/order-status-rules.ts`, add `type StockEffect = "release" | "take" | "none"`, `stockEffect({ from, to, stockHeld }): StockEffect` and `stockHeldAfter({ from, to, stockHeld }): boolean`, per the research R7 table. Keep the file pure.
- [ ] T042 [US4] In `src/lib/checkout/order-store.ts` `placeOrder`, after `diffReviewedCart` passes and before `order.create` (research R3):
  1. Run `tx.$queryRaw\`SELECT "id", "stock" FROM "products" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR UPDATE\``.
  2. Call `findStockShortages`. If it returns ids, return the new error `{ ok: false, error: "stockShort", productIds }` with nothing written.
  3. Otherwise run `tx.product.update({ where: { id }, data: { stock: { decrement: quantity } } })` per line.

  Collect `soldOut` (the ids now at 0) and return it on success, as `{ ok: true, …, soldOut }`. A repeated `checkoutKey` returns `soldOut: []`. Extend `PlaceOrderResult` accordingly. Log `stockTaken` and `stockShortAtPlacement`.
- [ ] T043 [US4] In `src/app/[locale]/checkout/actions.ts` `placeOrderAction`:
  - on `stockShort`, `redirect({ href: { pathname: "/cart", query: { notice: "stockChanged" } }, locale })` and keep the draft (R4);
  - on success with `soldOut.length > 0`, call `revalidateCatalog()` (from `src/lib/admin/revalidate-catalog.ts`) next to the existing `updateTag("popularity")`;
  - make sure the redirect is rethrown past the existing catch block.
- [ ] T044 [US4] In `src/lib/admin/order-admin-store.ts` `changeOrderStatus`, inside the existing transaction and after the guarded `updateMany` succeeds:
  1. Read `stockHeld` and the items (`productId`, `quantity`).
  2. Compute `stockEffect`.
  3. For `take`: lock the product rows as in T042, call `findStockShortages`, and on a shortage throw `StockShortError { productIds }`.
  4. For `release`: increment each line whose `productId` is not null. For `take`: decrement.
  5. Update `stockHeld` to `stockHeldAfter`.
  6. Return `availabilityChanged` (any product crossing 0 in either direction).

  Catch `StockShortError` outside the transaction, so the status update rolls back too, and return `{ result: "stockShort", productNames }` (localized names read afterwards). `readOrderStatus` also returns `stockHeld`.
- [ ] T045 [US4] In `src/app/[locale]/admin/orders/actions.ts` `changeOrderStatusAction`:
  - for `intent=review`, add `stockEffect` and `deliveredNoRestock` (from DELIVERED to CANCELLED) to the `confirm` state;
  - for `intent=confirm`, map `stockShort` to the error `admin.orders.errors.stockShort` with the product names;
  - on success, call `revalidateCatalog()` when `availabilityChanged`, keeping `updateTag("popularity")`;
  - log `stockReleased`, `stockRetaken` and `stockShortOnRestore`.
- [ ] T046 [US4] In `src/components/admin/order-status-form.tsx`, show the stock sentence in the confirm step (`stockRelease` / `stockTake` / `stockDeliveredNoRestock`; nothing for `none`), and a destructive `Alert` for `stockShort`. It must work without JavaScript, as today. The confirm button keeps the form's existing pending state (`SubmitButton` from `src/components/admin/submit-button.tsx`), so a slow restore that locks products shows a spinner and can't be pressed twice.
- [ ] T047 [P] [US4] Add the message keys `admin.orders.confirm.{stockRelease,stockTake,stockDeliveredNoRestock}` and `admin.orders.errors.stockShort` (`{products}`) to both files.

**Checkpoint**: All P1 stories work. Stock stays true through orders, cancellations and restores.

---

## Phase 7: User Story 5 - Staff see which products are low or out of stock (Priority: P2)

**Goal**: The admin overview counts out-of-stock and low-stock products with links. The product list shows stock, level labels and a `stock=low|out` filter (FR-021, FR-022, research R11).

**Independent Test**: One product at 0, one at 3 (others ≥ 6, which global setup guarantees). `/admin` shows "1 out of stock" and "1 low stock" (plus any other temp products), each linking to the filtered list. `?stock=out` and `?stock=low` list exactly those, with a search, without JavaScript, in en and ar (quickstart 22–23).

### Tests for User Story 5

- [ ] T048 [P] [US5] Create `tests/e2e/admin-stock-overview.spec.ts` (add `admin-stock-overview` to `CATALOG_MUTATING`). It computes the expected counts by SQL (`stock = 0`; `stock between 1 and 5`) and checks:
  - the overview text and links;
  - the filtered lists' rows, stock column and level badges;
  - the filter with `q`;
  - an invalid `stock=foo` is ignored;
  - the no-JavaScript filter form;
  - axe in `/en` and `/ar`.

### Implementation for User Story 5

- [ ] T049 [US5] In `src/lib/admin/product-store.ts`:
  - `listAdminProducts` selects `stock` and adds `stock` and `stockLevel` (via `stockLevel()`) to `AdminProductRow`;
  - add `countStockLevels(): Promise<{ outOfStock: number; lowStock: number }>`: two `prisma.product.count` calls with `{ stock: 0 }` and `{ stock: { gte: 1, lte: LOW_STOCK_THRESHOLD } }`.
- [ ] T050 [US5] In `src/app/[locale]/admin/products/page.tsx`:
  - add `stock: z.enum(["low", "out"]).optional().catch(undefined)` to `querySchema`;
  - include it in `kept` (the return path) and in the in-memory filter (`row.stockLevel === query.stock`);
  - pass it to `AdminProductTable`.
- [ ] T051 [US5] In `src/components/admin/admin-product-table.tsx`:
  - add an end-aligned "Stock" column (formatted number), and a `Badge` beside the name for `low` (`warning`) and `out` (`destructive-outline`) with translated text;
  - add a native `<select name="stock">` (All / Low stock / Out of stock) to the existing filter form, styled with theme tokens like the category select. The form's existing submit button and its pending state are kept (constitution III), and links from the overview panel show `PendingLinkIndicator` (T052).
- [ ] T052 [P] [US5] Create `src/components/admin/admin-stock-panel.tsx` (Server Component): a `Card` with "N out of stock" → `/admin/products?stock=out` and "N low stock" → `/admin/products?stock=low` (ICU plurals, `PendingLinkIndicator`), or "All products are in stock" when both are 0.
- [ ] T053 [US5] In `src/app/[locale]/admin/page.tsx`, call `countStockLevels()` and render `AdminStockPanel` above the section links. Update the "no statistics (out of scope)" comment to cite 011 FR-021.
- [ ] T054 [P] [US5] Add the message keys `admin.home.stock.{title,outOfStock,lowStock,allInStock}` (plurals) and `admin.products.stock.{column,filterLabel,filterAll,filterLow,filterOut,levelLow,levelOut}` to both files.

**Checkpoint**: All five stories work independently.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [ ] T055 [P] Update `CLAUDE.md`:
  - add feature 011 to the Project Overview;
  - remove "stock limits" from the "There is no…" sentence;
  - **Catalog**: `products.stock`, `stock-rules.ts`, and `inStock` only on customer views;
  - **Cart**: `maxCartQuantity`, availability and `needsAttention`, `fitCartLineAction`, and the checkout redirect;
  - **Checkout**: product-row locks, and `stockShort` → `/cart?notice=stockChanged`;
  - **Admin panel**: signed `stockChange`, `orders.stock_held` and `stockEffect`, the overview panel and the `stock` filter;
  - **Folders**: `src/lib/catalog/stock-rules.ts`, `src/components/ui/badge.tsx`, `admin-stock-panel.tsx`.
- [ ] T056 [P] Check `tests/e2e/cart-limits.spec.ts`, `checkout*.spec.ts`, `admin-products.spec.ts`, `admin-orders.spec.ts`, `admin-no-js.spec.ts` and `home.spec.ts`. Update only selectors or fixtures that the stock UI changed (for example, the status confirmation text now has an extra sentence), without weakening what they check.
- [ ] T057 Run `npm run typecheck`, `npm run lint` and `npm run test`. All must pass, including `messages-parity` and `no-physical-direction-classes`.
- [ ] T058 Run `npm run test:e2e` (full suite, with the `catalog-mutating` project last). All must pass. Afterwards stop any server left on port 3000.
- [ ] T059 Walk through `specs/011-product-inventory/quickstart.md` scenarios 1–24 by hand in `/en` and `/ar`, including the SC-002 invariant query, and check every new UI piece on `/en/style-guide` and `/ar/style-guide`.
- [ ] T060 Measure SC-006 (placement no more than 10% slower).
  - Add temporary timing in `placeOrderAction` (`src/app/[locale]/checkout/actions.ts`): `performance.now()` around `placeOrder`, logged through `src/lib/checkout/log.ts` as `placeOrderTiming` with `ms` and `lineCount` only.
  - Against a production build (`npm run build && npm run start`, `EMAIL_TRANSPORT=file`), place 20 orders of a 10-line cart on `main` (before this feature) and 20 on this branch. Compare the medians.
  - Record the numbers in a "SC-006 measurement" note at the end of `specs/011-product-inventory/quickstart.md`. If this branch is more than 10% slower, open a follow-up before merging.
  - Remove the timing log afterwards, unless it is kept as a permanent ids-and-integers log line.
  - Stop the server on port 3000 when done.
---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: no dependencies. T002 depends on T001; T003–T006 can run in parallel after T002.
- **Foundational (Phase 2)**: depends on Setup. It blocks every story.
- **US1 (Phase 3)**: depends on Foundational only.
- **US2 (Phase 4)**: depends on Foundational and on T006 (Badge). It is independent of US1, because stock can be set by SQL.
- **US3 (Phase 5)**: depends on Foundational. T032 builds on T020 (US2) in `cart-store.ts`, so do US2 first, or fold T020 into T032.
- **US4 (Phase 6)**: depends on Foundational. T042 needs `findStockShortages` (T008). Its shortage redirect is most useful with US3's cart messages, but it is testable on its own: the redirect URL and the order count.
- **US5 (Phase 7)**: depends on Foundational and T006. It is independent of US2–US4.
- **Polish (Phase 8)**: after the stories you ship.

### Shared files (do these in sequence)

- `src/lib/cart/cart-store.ts`: T020 → T032
- `src/app/[locale]/cart/actions.ts`: T021 → T034
- `src/lib/admin/product-store.ts`: T015 → T049
- `messages/en.json` / `messages/ar.json`: T018, T026, T027, T038, T047, T054. Each one touches different namespaces, but don't edit the same file in parallel.
- `playwright.config.ts` `CATALOG_MUTATING`: T013, T019, T030, T040, T048. Add the names one at a time.

### Within each story

- Unit tests first, and they fail before the pure function exists.
- Pure rules → stores → actions → components → messages → e2e run.

---

## Parallel Examples

```text
# Phase 1, after T002:
T003 seed stock | T004 e2e temp product stock | T005 global-setup reset | T006 Badge

# Phase 2:
T007 stock-rules tests + T008 stock-rules.ts | T011 log events

# US3 tests together:
T028 cart-rules tests | T029 localize-cart tests | T030 cart-stock e2e

# US4:
T039 stockEffect tests | T040 stock-orders e2e | T047 messages

# US5:
T052 stock panel | T054 messages
```

---

## Implementation Strategy

### MVP first (User Story 1)

1. Phase 1 + Phase 2.
2. Phase 3 (US1): staff can record stock.
3. **Stop and validate** with quickstart 1–5.

US1 alone protects nothing for customers, so release US1–US4 together. Those four are all P1,
and only together do they guarantee that no order exceeds stock (SC-001, SC-003).

### Incremental delivery

1. Setup + Foundational → US1 → demo the admin stock field.
2. US2 → sold-out products can't be added.
3. US3 → carts respect stock and checkout waits.
4. US4 → orders take and return stock; the race is safe. **Release point.**
5. US5 → restocking overview.
6. Polish → CLAUDE.md, the full test suite, the quickstart walk-through.

## Notes

- [P] tasks touch different files and have no dependency on incomplete tasks.
- Commit after each task or logical group, with Conventional Commits (`feat:`, `test:`, `docs:`).
- Each user story is independently testable at its checkpoint.
- Don't create backup copies of files; git is the backup.

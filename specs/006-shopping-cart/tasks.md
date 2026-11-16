---

description: "Task list for the shopping cart feature"
---

# Tasks: Shopping Cart

**Input**: Design documents from `specs/006-shopping-cart/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/routes.md,
contracts/ui-cart.md, quickstart.md

**Tests**: Included. The spec requires automated tests for prices, totals, quantity rules and the
merge (FR-031, constitution IV), and the plan lists the unit and e2e files.

**Organization**: Tasks are grouped by user story so each story can be built and checked on its
own. Story labels: US1 add to cart, US2 cart page, US3 header count, US4 guests and accounts.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on unfinished tasks)
- **[Story]**: Which user story the task belongs to
- Paths are from the repository root (single Next.js app)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm the pieces the plan relies on before writing code

- [X] T001 Confirm `radix-ui` exports `Toast` (`import { Toast } from "radix-ui"`) in `node_modules/radix-ui/package.json` and its type file, and confirm `refresh` is exported from `next/cache` in `node_modules/next/cache.d.ts`; note any difference in research.md R3/R10 before continuing
- [X] T002 [P] Check that `ProductCardView` in `src/lib/catalog/localize.ts` and the product page's product view carry the product `id` (needed by add-to-cart forms); if not, note it for T022/T023

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, pure rules, storage, the summary endpoint, toasts and the provider that every
story uses

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### Schema

- [X] T003 Add to `prisma/schema.prisma` exactly as in data-model.md: enum `CartNotice { MERGE_QUANTITY_CAPPED MERGE_LINES_DROPPED }` mapped to `cart_notice`; model `Cart` (`id` cuid; `userId String? @unique` mapped `user_id`; `guestTokenHash String? @unique` mapped `guest_token_hash`; `pendingNotices CartNotice[] @default([])` mapped `pending_notices` ("Cleared only by dismissCartNoticesAction"); `deviceKey String?` mapped `device_key` (guest carts only, keyed HMAC of the creating IP); `createdAt`, `updatedAt @updatedAt`; relation to `User` with `onDelete: Cascade`; `@@index([guestTokenHash, updatedAt])`; `@@index([deviceKey, createdAt])`; `@@map("carts")`); model `CartItem` (`id` cuid; `cartId` mapped `cart_id`; `productId String?` mapped `product_id`; `quantity Int` "1–10 (CHECK in the migration)"; `addedAt DateTime @default(now())` mapped `added_at`; cart relation `onDelete: Cascade`; product relation `onDelete: SetNull`; `@@unique([cartId, productId])`; `@@index([cartId, addedAt])`; `@@map("cart_items")`); back-relations `User.cart Cart?` and `Product.cartItems CartItem[]`. Keep the doc comments from data-model.md
- [X] T004 Generate the migration with `npx prisma migrate dev --create-only --name cart`, then append to its `migration.sql` the two constraints from data-model.md: `carts_one_owner CHECK (("user_id" IS NULL) <> ("guest_token_hash" IS NULL))` and `cart_items_quantity_range CHECK ("quantity" BETWEEN 1 AND 10)`; apply with `npm run db:migrate` (depends on T003)

### Pure rules (constitution IV)

- [X] T005 [P] Write `tests/unit/cart-rules.test.ts` first: `quantitySchema` accepts "1", "10", " 3 ", "٣" and rejects "0", "11", "-1", "2.5", "abc", "" and numbers above 10; `addQuantity(8, 5)` → `{ quantity: 10, capped: true }` and `addQuantity(2, 1)` → `{ quantity: 3, capped: false }`; `lineTotalMinor(5800, 3)` → 17400; `cartTotalMinor` sums exactly with no rounding (including 50 lines × 10 of a large price) and throws on unsafe integers; `totalQuantity`; `formatBadgeCount` returns null for 0, "4" for 4, "99" for 99 and "99+" for 100 (and Arabic digits with an Arabic formatter); `mergeCartLines` covers: guest only, account only, A×2+B×1 with B×3+C×1 → A×2, B×4, C×1 (7 items); B×8 with B×5 → B×10 and `quantityCapped: true`; 45 account lines + 10 new guest lines → account lines first, then the first 5 guest lines by `addedAt`, `linesDropped: true`; overlapping products keep the account line's `addedAt`
- [X] T006 Implement `src/lib/cart/cart-rules.ts` so T005 passes: constants `MAX_QUANTITY_PER_PRODUCT = 10`, `MAX_CART_LINES = 50`, `GUEST_CART_MAX_AGE_DAYS = 30`, `BADGE_MAX = 99`; `quantitySchema` (Zod; trims, converts Arabic-Indic and Extended Arabic-Indic digits like `src/lib/catalog/price-input.ts`, then requires an integer 1–10); `addQuantity`, `lineTotalMinor`, `cartTotalMinor`, `totalQuantity` (safe-integer checks like `src/lib/money.ts`), `formatBadgeCount(total, formatNumber)` and `mergeCartLines(account, guest)` returning `{ lines, quantityCapped, linesDropped }` (research R5, R6; data-model "Pure functions"). No imports from Next or Prisma (depends on T005)

### Storage

- [X] T007 [P] Implement `src/lib/cart/guest-token.ts` (`import "server-only"`): `CART_TOKEN_COOKIE = "cart_token"`; `createGuestToken()` (32 bytes from `crypto.randomBytes`, base64url); `hashGuestToken(token)` (SHA-256 hex); `guestCookieOptions()` returning `{ httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: GUEST_CART_MAX_AGE_DAYS * 86400 }`; `readGuestToken(cookieStore)` that ignores values that are not 43-character base64url (research R4, contracts/routes.md "Cookies")
- [X] T008 Implement `src/lib/cart/cart-store.ts` (`import "server-only"`), Prisma only: `type CartOwner = { kind: "user"; userId } | { kind: "guest"; tokenHash } | { kind: "none" }`; `resolveCartOwner()` (session via `getSession()` from `src/lib/auth/session.ts`, else the guest cookie hash, else none); `findCart(owner)` that treats a guest cart with `updatedAt` older than 30 days as missing **without deleting it** (reads never write, research R4/R9); `readCartSummary(owner)` → `{ totalQuantity }` summing only lines whose `productId` is not null; `readCartRows(owner)` returning lines with a product in `addedAt` order with product `slug`, `nameEn`, `nameAr`, `priceMinor` and main image, plus `productsRemoved` (the count of lines whose `productId` is null, not deleted) and the cart's `pendingNotices` (not cleared); `deleteStaleGuestCarts()` deleting at most 100 guest carts with `updatedAt` older than 30 days (research R4). Every function scopes writes by the cart id it resolved itself, never by an id from input (FR-027) (depends on T004, T006, T007)
- [X] T009 [P] Implement `src/lib/cart/localize-cart.ts`: `localizeCart(rows, locale)` → `CartView` (`lines` with `productId`, `slug`, `name`, `mainImage {path, alt}`, `unitPriceMinor`, `quantity`, `lineTotalMinor`; `totalQuantity`; `totalMinor`; `notices`) using `lineTotalMinor`/`cartTotalMinor`/`totalQuantity` from cart-rules; it is the only cart code that reads `nameEn`/`nameAr` and the image alt fields, with no fallback to the other language (data-model "Read models") (depends on T006)

### Summary endpoint and shared UI

- [X] T010 Implement `src/app/api/cart/route.ts`: `GET` only (export `dynamic = "force-dynamic"`), resolves the owner with `resolveCartOwner()`, returns `{ totalQuantity }` with `Cache-Control: private, no-store`; never creates a cart or sets a cookie; on error returns 500 `{ "error": "unexpected" }` and logs the error without cookie values (contracts/routes.md "GET /api/cart") (depends on T008)
- [X] T011 [P] Create `src/components/ui/toast.tsx`, a shadcn-style wrapper over Radix `Toast` from `radix-ui`: `ToastProvider` (duration 6000, swipe direction "down"), `ToastViewport` (fixed; bottom with 16 px gutters and full width on phones; from `sm` bottom inline end, `w-96`; `z-50`; logical utilities only), `Toast` with `cva` variants `default` and `destructive` using theme tokens (`bg-card`, `border-border`, `text-foreground`; destructive uses `destructive` tokens), `ToastTitle`, `ToastDescription`, `ToastAction`, and `ToastClose` that requires a `closeLabel` prop and uses a Lucide `X` at `strokeWidth={1.25}`; 150–200 ms enter/exit animations added to `src/app/globals.css` that respect `prefers-reduced-motion` (research R10, contracts/ui-cart.md "Toasts")
- [X] T012 Add the base cart message keys to both `messages/en.json` and `messages/ar.json` (contracts/ui-cart.md "Message keys"): `cart.add`, `cart.adding`, `cart.toast.added` ("{name} added to your cart"), `cart.toast.addedCapped` ("You already have the most of {name} you can add (10)."), `cart.toast.viewCart` ("View cart"), `cart.toast.close`, `cart.toast.removed` ("{name} removed"), `cart.quantity.label` / `decrease` / `increase` (each with `{name}`), `cart.errors.invalidQuantity` ("Choose a whole number from 1 to 10."), `cart.errors.productNotFound`, `cart.errors.cartFull` ("Your cart can hold up to 50 different products. Remove one to add another."), `cart.errors.tooManyCarts` ("Too many new carts were started from this connection. Please try again in an hour."), `cart.errors.unexpected` ("Something went wrong and your cart was not changed. Please try again."); Arabic translations written naturally, not word for word; keep `cart.title` and `cart.description`
- [X] T013 Implement `src/components/cart/cart-provider.tsx` (client): context `{ totalQuantity: number | null, setTotalQuantity, showNotice }` with `useCart()`; fetches `GET /api/cart` once after hydration (`cache: "no-store"`) and keeps `null` on failure; `showNotice({ kind: "added" | "addedCapped" | "removed", productName } | { kind: "error", error })` renders one toast at a time (a new one replaces the previous) inside `ToastProvider` + `ToastViewport` (`data-slot="cart-toasts"`); the added toast has `data-slot="cart-toast"`, the title from `cart.toast.*`, a `ToastAction` (`altText` = `cart.toast.viewCart`) wrapping a `Link` to `/cart`, and `ToastClose` with `cart.toast.close`; errors use the destructive variant with `cart.errors.*` (depends on T010, T011, T012)
- [X] T014 Wrap the page content in `CartProvider` in `src/app/[locale]/layout.tsx`, inside `NextIntlClientProvider` and around the header, `main` and footer, without making the layout read cookies (research R2) (depends on T013)
- [X] T015 [P] Add `tests/e2e/helpers/cart.ts`: reads seed products from `prisma/seed-data/products.ts` to provide `priceOf(slug)`, `nameOf(slug, locale)`, `expectedTotalMinor(lines)` using `cartTotalMinor` from cart-rules, a `formatStorePrice`-equivalent formatter for expected text, and `cartCount(page)` that reads `GET /api/cart` through `page.request` (shares the page's cookies)

**Checkpoint**: Schema migrated, rules unit-tested, `GET /api/cart` answers `{ "totalQuantity": 0 }`, and the provider renders on every page with no visible change.

---

## Phase 3: User Story 1 - Add products to the cart (Priority: P1) 🎯 MVP

**Goal**: One tap from any product card, or a chosen quantity on the product page, adds to the
cart with a toast, without leaving the page; works without JavaScript.

**Independent Test**: As a guest in English and Arabic, add one product from a shop card and two
of another from its product page; each toast names the product, the page does not change, and
`GET /api/cart` reports 3.

### Tests for User Story 1

- [X] T016 [P] [US1] Write `tests/e2e/cart.spec.ts` "adding" tests, using the `test` fixture from `tests/e2e/helpers/users.ts` so each test has its own `X-Forwarded-For` IP (research R4): card add on `/en/shop` keeps the URL and scroll position, shows `[data-slot="cart-toast"]` with "Blush Rose Posy added to your cart" and a "View cart" link, and `cartCount` becomes 1; product page add with quantity 3 adds 3; adding an existing product again keeps one line (quantity grows); adding 9 to a line at 3 caps at 10 with the capped toast; the button is disabled with `aria-busy` while pending; the toast closes with its close button and disappears after about 6 s; cards on a category page, an occasion page, search results and the home featured section each have an "Add to cart" button; the same add flow on `/ar` with the Arabic toast; SC-002 timing measured inside the page after hydration (click listener + `MutationObserver` on `[data-slot="cart-toast"]`, limit 1 000 ms, as in `tests/e2e/filters.spec.ts`); a keyboard-only flow (Tab to a card's "Add to cart", Enter, F8 to the toast, Tab to "View cart", Enter lands on `/en/cart`) (SC-007); axe on a product page with the toast open (uses `tests/e2e/helpers/axe.ts`)
- [X] T017 [P] [US1] Add a `javaScriptEnabled: false` describe block to `tests/e2e/cart.spec.ts`: adding from a card and from a product page returns to the same URL with `[data-slot="add-to-cart-status"]` text naming the product and a link to the cart, and `cartCount` shows the right total (the cart page is checked in US2)

### Implementation for User Story 1

- [X] T018 [US1] Implement `addItem(owner, productId, quantity)` in `src/lib/cart/cart-store.ts`: in one `prisma.$transaction`, look the product up (unknown → `{ error: "productNotFound" }`, nothing written); delete the owner's guest cart if it is stale (actions may write); create the cart if needed: a guest owner with no cart gets a new token hash and the caller's `deviceKey`, but if 30 guest carts already have that `deviceKey` with `createdAt` in the last hour → `{ error: "tooManyCarts" }` and nothing is written; `deleteStaleGuestCarts()` runs in the same request; if the product is not yet in the cart and the cart already has 50 lines with a product (lines without a product don't count) → `{ error: "cartFull" }`; otherwise run the parameterized upsert `INSERT INTO "cart_items" (...) VALUES (...) ON CONFLICT ("cart_id", "product_id") DO UPDATE SET "quantity" = LEAST("cart_items"."quantity" + EXCLUDED."quantity", 10)` with `$executeRaw` (tagged template, never string concatenation; generate the id with the same cuid helper Prisma uses or `crypto.randomUUID()`), bump the cart's `updatedAt`, and return `{ totalQuantity, capped, productName fields, cartUpdatedAtBefore }` (research R8, FR-003, FR-016, FR-019)
- [X] T019 [US1] Implement `addToCartAction(localeInput, previous, formData)` in `src/app/[locale]/cart/actions.ts` (`"use server"`): parse the locale like `parseActionLocale`; Zod-parse `productId` (non-empty string, max 40) and `quantity` (`quantitySchema`, default 1 when missing); resolve the owner; compute `deviceKey(getClientIp(await headers()))` from `src/lib/auth/throttle-store.ts` for guest cart creation; for a guest without a token create one with `createGuestToken()` and set `cart_token` (only after `addItem` succeeds) with `guestCookieOptions()`; re-set the cookie for an existing guest only when the cart's `updatedAt` was more than a day old (research R4); call `addItem`; return `CartActionState` from contracts/routes.md with a fresh `nonce` (reuse `withNonce` from `src/lib/auth/action-helpers.ts` or an equivalent), `notice: "added" | "addedCapped"`, `productName` in the page locale, or `status: "error"` with `invalidQuantity | productNotFound | cartFull | tooManyCarts | unexpected`; never accept or return a price; unexpected errors are logged with the cart id only (depends on T018)
- [X] T020 [P] [US1] Implement `src/components/cart/quantity-stepper.tsx` (client) per contracts/ui-cart.md: props `{ name, defaultValue, productName, inputId, submitOnChange }`; decrease button (accessible name `cart.quantity.decrease` with `{name}`, disabled at 1), text input (`inputMode="numeric"`, `maxLength={2}`, `autoComplete="off"`, label `cart.quantity.label` with `{name}`), increase button (`cart.quantity.increase`, disabled at 10); without `submitOnChange` the buttons only change the input value (type="button", and the input still submits its value without JavaScript); with `submitOnChange` the buttons are `type="submit" name={name} value={target}` and a typed value submits on blur or Enter via `form.requestSubmit()`; Lucide `Minus`/`Plus` at `strokeWidth={1.25}`; `data-slot="quantity-stepper"`; 44 px touch targets; logical utilities only
- [X] T021 [US1] Implement `src/components/cart/add-to-cart-form.tsx` (client) per contracts/ui-cart.md: props `{ productId, productName, variant: "card" | "page" }`; `useActionState(addToCartAction.bind(null, locale), { status: "idle" })`; hidden `productId`; `variant="page"` shows `QuantityStepper` (name `quantity`, default 1, `submitOnChange={false}`) and a large primary button; `variant="card"` shows a full-width outline button (`min-h-11`); pending → disabled, `aria-busy`, spinner (Lucide `LoaderCircle`, `motion-reduce:animate-none`) and `cart.adding`; when the state's `nonce` changes and the page is hydrated (the `useSyncExternalStore` hydrated flag used in `src/components/catalog/mobile-filters.tsx`), call `setTotalQuantity` and `showNotice`; when not hydrated, render the result in `<p role="status" data-slot="add-to-cart-status">` with a `Link` to `/cart` (FR-006); `data-slot="add-to-cart"` (depends on T013, T019, T020)
- [X] T022 [US1] Change `src/components/catalog/product-card.tsx` to `<article data-slot="product-card" className="flex h-full flex-col gap-3">` containing the existing `Link` (photo, name, price; keep `group` hover/focus styles and `product-card-hover-photo`) followed by `<AddToCartForm variant="card" productId productName />` pinned to the bottom (`mt-auto`); add `id` to `ProductCardView` in `src/lib/catalog/localize.ts` if it is missing (research R11) (depends on T021)
- [X] T023 [US1] Replace `AddToCartButton` with `<AddToCartForm variant="page" productId={product.id} productName={product.name} />` in `src/app/[locale]/products/[productSlug]/page.tsx`, delete `src/components/catalog/add-to-cart-button.tsx`, and remove `product.addToCart` and `product.addToCartUnavailable` from both message files (depends on T021)
- [X] T024 [US1] Update existing e2e specs for the new card markup and product page: in `tests/e2e/product.spec.ts` replace the "ordering isn't available" notice test with an add-to-cart smoke check; fix any selector in `tests/e2e/shop.spec.ts`, `filters.spec.ts`, `search.spec.ts`, `occasions.spec.ts`, `home.spec.ts` and `tests/e2e/helpers/shop.ts` (`cardSlugs`) that assumed the card itself is the link (use `[data-slot="product-card"] a` for hrefs); update the shop focus test so Tab from the filters reaches the first card's link and then its "Add to cart" button (depends on T022, T023)

**Checkpoint**: US1 works on its own: adds from every card and product page, with toasts, in both languages and without JavaScript.

---

## Phase 4: User Story 2 - Review and change the cart (Priority: P1)

**Goal**: A cart page that lists every line with unit price, quantity and line total, the cart
total, quantity changes, removal and an empty state.

**Independent Test**: With three products in the cart, open `/en/cart` and `/ar/cart`, change one
quantity, remove one product, check every total against the seed prices, then remove the last
product and see the empty state.

### Tests for User Story 2

- [X] T025 [P] [US2] Add "cart page" tests to `tests/e2e/cart.spec.ts`: lines appear in the order added with photo, name link to `/products/{slug}`, unit price, quantity and line total, and `[data-slot="cart-total"]` equals `expectedTotalMinor` formatted; increase/decrease (decrease disabled at 1, increase disabled at 10) update the line total, cart total and item count without a full reload; typing `0`, `11`, `2.5`, `abc` shows `cart.errors.invalidQuantity` in `[data-slot="cart-line-error"]` and keeps the old quantity; typing `٣` sets 3; "Remove" removes the line and shows the "removed" toast; removing the last line shows `[data-slot="cart-empty"]` with a shop link and no total; the page has `noindex`; `/ar/cart` shows Arabic names, Arabic-formatted prices and `dir="rtl"`; axe on `/en/cart` and `/ar/cart` with lines and empty; a no-JavaScript test changes a quantity with the + button and removes a line; uses the `test` fixture from `tests/e2e/helpers/users.ts`
- [X] T026 [P] [US2] Write `tests/e2e/cart-limits.spec.ts` with helpers added to `tests/e2e/helpers/cart.ts` that create and delete temporary products through `sql()` from `tests/e2e/helpers/users.ts` (unique slugs `e2e-temp-…`, a category from the seed, one image row pointing at an existing seed photo; never touch seeded products): (a) FR-016: with 50 temporary products in the cart (added through the add action), adding a 51st new product shows `cart.errors.cartFull` and leaves 50 lines, while adding more of an existing one still works; (b) FR-020: add a temporary product, delete its row, open `/en/cart`: the line is gone from lines, total and badge, the "no longer available" notice shows and stays after a reload, and "Dismiss" (`[data-slot="cart-notices-dismiss"]`) removes it for good; (c) research R4: with a fixed `X-Forwarded-For`, 30 fresh contexts each start a cart and the 31st gets `cart.errors.tooManyCarts` while an existing cart can still add; clean up every temporary product and cart in `afterAll`

### Implementation for User Story 2

- [X] T027 [US2] Implement `setItemQuantity(owner, productId, quantity)`, `removeItem(owner, productId)` and `dismissNotices(owner)` (deletes the cart's lines whose `productId` is null and sets `pendingNotices` to `[]`) in `src/lib/cart/cart-store.ts`: all scope by the owner's resolved cart id (`updateMany`/`deleteMany` with `cartId` and `productId`), bump `updatedAt`, return the new `totalQuantity` and the product's name fields, or `{ error: "productNotFound" }` when the line does not exist (FR-009, FR-010, FR-027)
- [X] T028 [US2] Add `setCartQuantityAction`, `removeCartItemAction` and `dismissCartNoticesAction` (no form fields; calls `dismissNotices` then `refresh()`) to `src/app/[locale]/cart/actions.ts`: Zod-validate `productId` and `quantity` (`quantitySchema`; invalid → `invalidQuantity`, nothing written), call the store, call `refresh()` from `next/cache` on success, and return `CartActionState` (`notice: "removed"` with the product name for removals) (depends on T027)
- [X] T029 [P] [US2] Add the cart page message keys to both message files: `cart.line.remove` ("Remove {name}"), `cart.line.unitPrice`, `cart.line.lineTotal`, `cart.summary.title`, `cart.summary.items` (ICU plural; Arabic zero/one/two/few/many/other), `cart.summary.total`, `cart.empty.title`, `cart.empty.body`, `cart.empty.shop`, `cart.notices.productsRemoved` (plural), `cart.notices.dismiss`, and remove `cart.body`
- [X] T030 [P] [US2] Implement `src/components/cart/cart-summary.tsx` (server, `data-slot="cart-summary"`): heading `cart.summary.title`, item count `cart.summary.items`, total through `Price` (`data-slot="cart-total"`); no checkout, delivery, tax or discount rows (FR-008)
- [X] T031 [P] [US2] Implement `src/components/cart/cart-empty.tsx` (server, `data-slot="cart-empty"`): `cart.empty.title`, `cart.empty.body` and a `Button` link to `/shop` (`cart.empty.shop`) (FR-013)
- [X] T032 [P] [US2] Implement `src/components/cart/cart-notices.tsx` (server, `data-slot="cart-notices"`): one `Alert` listing the notices in `CartView.notices` (for now `productsRemoved` with its count) and a "Dismiss" submit button (`data-slot="cart-notices-dismiss"`, `cart.notices.dismiss`) in a form posting `dismissCartNoticesAction`; notices stay on every visit until dismissed (FR-020, research R13)
- [X] T033 [US2] Implement `src/components/cart/cart-line.tsx` (client, `data-slot="cart-line"`, `data-product-slug`) per contracts/ui-cart.md: photo (`next/image`, 4:5, `sizes="96px"`), name `Link` to `/products/{slug}`, unit price `Price` (`data-slot="cart-unit-price"`), a form with `QuantityStepper submitOnChange` bound to `setCartQuantityAction`, line total `Price` (`data-slot="cart-line-total"`), and a remove form bound to `removeCartItemAction` with a button `data-slot="cart-remove"` (accessible name `cart.line.remove`); while either form is pending set `aria-busy="true"` and dim the line; show errors in `<p role="alert" data-slot="cart-line-error">`; on success call `setTotalQuantity` and, for removals, `showNotice({ kind: "removed" })`; a stacked phone layout and a row layout from `sm` (depends on T020, T028)
- [X] T034 [US2] Replace the placeholder in `src/app/[locale]/cart/page.tsx`: keep `resolveLocale` and metadata but add `robots: { index: false, follow: true }` (extend `buildPageMetadata` usage as 005 did for filtered views); `export const dynamic = "force-dynamic"`; read rows with `readCartRows(await resolveCartOwner())`, localize with `localizeCart`, and render `PageSection` (`cart.title`), `CartNotices`, then either `CartLine`s plus `CartSummary` (two columns from `lg`, summary sticky at the inline end) or `CartEmpty` (depends on T009, T030–T033)
- [X] T035 [P] [US2] (Changed during implementation: no `loading.tsx`, because streamed content never appears without JavaScript; the header cart link shows `PendingLinkIndicator` instead, research R13.) Originally: add `src/app/[locale]/cart/loading.tsx`: a skeleton of two lines and the summary using theme tokens, `aria-busy="true"` and a visually hidden translated label (add `cart.loading` to both message files) (research R13, constitution III)

**Checkpoint**: US1 + US2 together are a usable cart: add, review, change, remove, empty state.

---

## Phase 5: User Story 3 - The cart count in the header (Priority: P2)

**Goal**: The header cart icon shows the total quantity on every page, with a translated,
pluralized accessible name.

**Independent Test**: Add, change and remove from several pages in both languages; the badge
always equals the cart page's item count, including after a reload and a language switch.

### Tests for User Story 3

- [X] T036 [P] [US3] Write `tests/e2e/cart-header.spec.ts`: no badge on a fresh visit; after adding 2 + 2 the badge `[data-slot="cart-count"]` shows 4 and the link's accessible name is "Cart, 4 items"; after a reload and after switching to Arabic it still shows 4 (Arabic digits/plural in the name); after removing everything the badge disappears; seeding 10 products × 10 through the add action shows "99+" while `/en/cart` shows 100; the link keeps its size before the count loads (bounding box unchanged); two tabs: add in a second page of the same context, then fire `visibilitychange` to visible in the first and its badge updates without a reload (Edge Cases, research R7)

### Implementation for User Story 3

- [X] T037 [P] [US3] Add `cart.headerLabel` ("Cart, {count, plural, one {# item} other {# items}}" and the Arabic plural forms) to both message files
- [X] T038 [US3] Implement `src/components/cart/header-cart-link.tsx` (client, `data-slot="header-cart"`): `Link` to `/cart` with `CartIcon` (size-6) in the same 44 px box as today; when `totalQuantity > 0` a badge `<span data-slot="cart-count" aria-hidden="true">` positioned with `-top-*`/`-end-*` logical utilities showing `formatBadgeCount(total, format.number)` (`useFormatter`), in `bg-primary text-primary-foreground`; accessible name `cart.headerLabel` with the count, or `nav.cart` when empty or unknown (depends on T013, T037)
- [X] T039 [US3] Replace the cart `Link` in `src/components/layout/site-header.tsx` with `<HeaderCartLink />` and update the header doc comment (depends on T038)
- [X] T040 [US3] Update `tests/e2e/layout.spec.ts` so the keyboard-order and landmark checks find the cart link by `[data-slot="header-cart"]` or a name matching `/^Cart/` (the name may now include a count) (depends on T039)

**Checkpoint**: The badge tracks the cart everywhere; US1 tests can now also assert the badge.

---

## Phase 6: User Story 4 - A cart that follows the shopper (Priority: P2)

**Goal**: Guest carts last 30 days on the device; logged-in carts live in the account on every
device; a guest cart merges into the account at login; logout leaves the device empty.

**Independent Test**: As a guest add products, reopen the browser and still see them; log in to
an account with a saved cart and see both merged; log in on a second browser and see the same
cart; log out and see an empty cart.

### Tests for User Story 4

- [X] T041 [P] [US4] Write `tests/e2e/cart-account.spec.ts` using the existing user/database helpers in `tests/e2e/helpers/` (fresh verified account per test): a guest cart survives a new page in a new context created with the first context's `storageState`; merge at login: account cart B×3 + C×1 (built by logging in, adding, logging out in another context), guest A×2 + B×1 → after login the cart page shows A×2, B×4, C×1 and the badge 7, and the guest `cart_token` cookie is gone; cap: account B×8 + guest B×5 → B×10 and the "capped" notice shows, stays after a reload, and disappears after "Dismiss"; a second context logged in to the same account sees the same lines, and a change there shows in the first after reload; logout → badge gone and `/en/cart` empty; logging back in brings the cart back; sign-up → verify → login keeps the products added as a guest; session expiry: with an account cart, clear the session cookie (keep others), reload: the visitor is a guest with no count, and logging in again brings the account cart back merged with anything added meanwhile (Edge Cases)
- [X] T042 [P] [US4] Add merge-related assertions to `tests/unit/cart-rules.test.ts` if any FR-025 case from the spec is not yet covered by T005 (account-first ordering when over 50 lines; guest lines that duplicate account lines do not count towards the 50)

### Implementation for User Story 4

- [X] T043 [US4] Implement `mergeGuestCartIntoAccount(userId, guestToken)` in `src/lib/cart/cart-store.ts`: when there is no token or no fresh guest cart, do nothing; otherwise in one transaction read both carts' lines (product not null), run `mergeCartLines`, upsert the account cart (create it if missing), replace its items with the merged lines (keeping `addedAt` values), append `MERGE_QUANTITY_CAPPED` / `MERGE_LINES_DROPPED` to `pendingNotices` when flagged (no duplicates), and delete the guest cart (research R6, FR-025)
- [X] T044 [US4] Call the merge in `src/app/[locale]/(auth)/login/actions.ts` right after `auth.api.signInEmail` succeeds: read `cart_token` with `cookies()`, call `mergeGuestCartIntoAccount(userId, token)`, and delete `cart_token` **only after the merge resolves**; if it throws, log `logAuthEvent("cart merge failure", "failure", { userId })` (extend the event type in `src/lib/auth/log.ts`), keep the cookie and the guest cart so the merge retries at the next login, and still return success (research R6, analysis I1); keep the throttling and error mapping unchanged (contracts/routes.md "Login action change") (depends on T043)
- [X] T045 [US4] Show merge notices: `readCartRows` already returns the cart's `pendingNotices` without clearing them (only `dismissCartNoticesAction` clears them, T028); `localizeCart` maps them to `mergeQuantityCapped` / `mergeLinesDropped`; `src/components/cart/cart-notices.tsx` renders them; add `cart.notices.mergeQuantityCapped` and `cart.notices.mergeLinesDropped` to both message files (FR-025, Story 4 scenario 4) (depends on T043)
- [X] T046 [US4] Extend `src/components/cart/cart-provider.tsx` refetch rules (research R7): refetch `GET /api/cart` when `useSession()`'s user id changes (including to none after logout), on `pageshow` with `event.persisted`, and on `visibilitychange` to visible; ignore responses that arrive after a newer request started (depends on T013)
- [X] T047 [US4] Make sure an account cart change never touches a guest cart and vice versa: in `resolveCartOwner()` a logged-in session always wins over a leftover `cart_token`, and `addToCartAction` never sets `cart_token` for a logged-in user (FR-024, FR-026); add a comment citing FR-027 where the owner is resolved

**Checkpoint**: All four stories work independently and together.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Style guide, docs, and the full validation run

- [X] T048 [P] Add a "Cart" section to `src/app/[locale]/style-guide/page.tsx` (`styleGuide.sections.cart` in both message files) showing a `QuantityStepper`, a static cart-line look-alike with sample data (no Server Action), and a client sample button that opens a sample toast (`src/components/style-guide/toast-sample.tsx`); update the section lists in `tests/e2e/style-guide.spec.ts`
- [X] T049 [P] Update `CLAUDE.md`: "Six features exist" with a **Shopping cart** bullet; change the "There is no cart logic…" line; add a **Cart** block under Architecture (tables and owner rule, `cart_token` cookie and hashing, static pages + `GET /api/cart` + `CartProvider`, Server Actions in `src/app/[locale]/cart/actions.ts`, merge in the login action, `cart-rules.ts` limits 10 / 50 / 30 days, Radix Toast); add `src/lib/cart/` and `src/components/cart/` to the folder list
- [X] T050 Run `npm run typecheck`, `npm run lint` and `npm run test` (including `messages-parity` and `no-physical-direction-classes`); fix every failure
- [X] T051 Run the full e2e suite against a production build with `EMAIL_TRANSPORT=file` and nothing else running (`npm run test:e2e`); fix real failures in 004/005 specs caused by the card change before touching new specs
- [ ] T052 Walk through `specs/006-shopping-cart/quickstart.md` by hand at 390 px and 1280 px in English and Arabic, including the no-JavaScript and keyboard-only steps, and record anything that differs

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: after Setup; blocks every story. T003 → T004 → T008 → T010 → T013 → T014; T005 → T006; T007, T009, T011, T012, T015 in parallel where marked.
- **US1 (Phase 3)**: after Foundational.
- **US2 (Phase 4)**: after Foundational; reuses `QuantityStepper` (T020) from US1 and needs carts to exist to be useful, so in practice after US1.
- **US3 (Phase 5)**: after Foundational; independent of US2.
- **US4 (Phase 6)**: after Foundational; its tests use US1 adding and the US2 cart page.
- **Polish (Phase 7)**: after the stories you ship.

### User Story Dependencies

- **US1 (P1)**: none beyond Foundational.
- **US2 (P1)**: uses T020 (stepper) from US1.
- **US3 (P2)**: none beyond Foundational (the provider already holds the count).
- **US4 (P2)**: uses `addItem` (T018) to build carts in tests and the cart page (T034) for assertions.

### Within Each Story

- Tests first (they fail until the implementation lands).
- Store functions before actions, actions before components, components before pages.
- Message keys before the components that use them.

## Parallel Opportunities

- Phase 2: T005, T007, T009, T011, T012, T015 touch different files.
- US1: T016, T017 and T020 in parallel; T018 → T019 → T021 → T022/T023 → T024.
- US2: T025, T026, T029, T030, T031, T032, T035 in parallel; then T027 → T028 → T033 → T034.
- US3: T036 and T037 in parallel; then T038 → T039 → T040.
- US4: T041 and T042 in parallel; T043 → T044/T045; T046 and T047 independent of T043.
- After Foundational, US3 can be built alongside US1.

## Parallel Example: User Story 2

```text
Task: "T029 Add cart page message keys to messages/en.json and messages/ar.json"
Task: "T030 Implement src/components/cart/cart-summary.tsx"
Task: "T031 Implement src/components/cart/cart-empty.tsx"
Task: "T032 Implement src/components/cart/cart-notices.tsx"
Task: "T035 Add src/app/[locale]/cart/loading.tsx"
```

## Implementation Strategy

### MVP First

1. Phase 1 and Phase 2.
2. US1 (adding) and US2 (cart page) together: both are P1, and a cart that can be filled but not
   reviewed is not shippable.
3. Stop and validate with quickstart steps 1–7.

### Incremental Delivery

1. Foundation → US1 + US2 (MVP cart) → validate.
2. US3 (header badge) → validate on every page.
3. US4 (persistence and login merge) → validate with quickstart steps 8–12.
4. Polish: style guide, CLAUDE.md, full suite, manual walkthrough.

## Notes

- Never accept a price, total, cart id or user id from a form (FR-017, FR-027).
- Every new string goes into both message files in the same task.
- Cart e2e specs use the `test` fixture from `tests/e2e/helpers/users.ts` (a unique `X-Forwarded-For` per test), so the guest-cart creation limit never trips across tests.
- Don't run typecheck, lint or unit tests while the full e2e suite is running; CPU contention
  caused hangs and false failures during feature 005.
- Commit after each phase with Conventional Commits, only when asked.

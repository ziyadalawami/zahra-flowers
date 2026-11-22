---

description: "Task list for the wishlist feature"
---

# Tasks: Wishlist

**Input**: Design documents from `specs/016-wishlist/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/routes.md](./contracts/routes.md),
[contracts/ui-wishlist.md](./contracts/ui-wishlist.md), [quickstart.md](./quickstart.md)

**Tests**: Included. Spec FR-027 and constitution Principle IV require unit tests for the
wishlist rules, and plan.md lists the e2e specs.

**Organization**: Tasks are grouped by user story. All three stories are P1, ordered as in the
spec: US1 heart, US2 guest login, US3 wishlist page.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: US1, US2, US3 (from spec.md)

## Rules that apply to every task

These come from CLAUDE.md and the constitution:
- **Text**: no literal text or literal `aria-label` in `.tsx`. Every key goes in both
  `messages/en.json` and `messages/ar.json`.
- **Layout**: logical utilities only (`ms-`, `end-`, `text-start`).
- **Imports**: `Link`, `redirect` and `usePathname` come from `@/i18n/navigation`.
- **Server Actions**: pass them straight to `useActionState`, never `.bind()`, with the locale as
  a hidden field.
- **Types**: no `any`.
- **Logs**: ids only.
- **Comments**: cite spec IDs (for example `specs/016-wishlist FR-012, research R7`).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The database table and the client it generates.

- [X] T001 Add the `WishlistItem` model to `prisma/schema.prisma`, following data-model.md exactly:
  - **Fields**:
    - `id String @id @default(cuid())`
    - `userId String @map("user_id")`, a relation to `User` with `onDelete: Cascade`
    - `productId String @map("product_id")`, a relation to `Product` with `onDelete: Cascade`
      (match `Product.id`'s type)
    - `createdAt DateTime @default(now()) @map("created_at")`
  - **Constraints**: `@@unique([userId, productId])`, `@@index([userId, createdAt])`,
    `@@map("wishlist_items")`.
  - **Back-relations**:
    - `User.wishlistItems WishlistItem[]`, with the doc comment "Saved products, at most 100
      (specs/016-wishlist FR-019)".
    - `Product.wishlistItems WishlistItem[]`.
  - **Not stored**: no price, name, quantity or note fields.
- [X] T002 With the database running (`docker compose up -d db`), generate the migration with
  `npx prisma migrate dev --name wishlist` (it creates `prisma/migrations/<timestamp>_wishlist/migration.sql`).
  Confirm the SQL has only the table, the unique index, the index and the two cascading foreign
  keys, with no hand-written SQL. Confirm the client in `generated/` was regenerated.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The pure rules, store, action state, API, provider and shared toast that every story
uses.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T003 [P] Create `src/lib/wishlist/wishlist-rules.ts`, pure with no imports from Prisma or
  Next (research R8):
  - `MAX_WISHLIST_ITEMS = 100`.
  - `decideSave({ alreadySaved, count }): "alreadySaved" | "full" | "insert"`. `alreadySaved`
    wins, even when `count >= 100`; otherwise `count >= MAX_WISHLIST_ITEMS` gives `"full"`.
  - `classifyMove(result)`. It takes the cart's `{ ok: false, error }` or
    `{ ok: true, previousQuantity, quantity }` and returns
    `"ok" | "outOfStock" | "cartFull" | "limitReached" | "productNotFound"`. `tooManyCarts` can't
    happen for a user owner; map it to `"cartFull"`. `quantity <= previousQuantity` gives
    `"limitReached"`.
  - `wishlistReturnUrl(next: string, outcome: "full" | null): string`. It appends `wishlist=full`
    with `?` or `&`, keeping any existing query and `#hash`.
- [X] T004 [P] Write `tests/unit/wishlist-rules.test.ts` for T003:
  - `decideSave` at counts 0, 99 and 100, and already saved at 100;
  - every `classifyMove` branch, including success with an unchanged quantity (`limitReached`)
    and `tooManyCarts`;
  - `wishlistReturnUrl` with no query, an existing query, and a hash.
- [X] T005 [P] Create `src/lib/wishlist/action-state.ts` with `WishlistErrorKey` (`"productNotFound" |
  "wishlistFull" | "outOfStock" | "cartFull" | "limitReached" | "notSaved" | "unexpected"`),
  `WishlistActionState`, exactly as in contracts/routes.md, and
  `INITIAL_WISHLIST_ACTION_STATE = { status: "idle" }`. No price, stock count or user id.
- [X] T006 [P] Create `src/lib/wishlist/log.ts`, modelled on `src/lib/account/log.ts`:
  - It provides `logWishlistEvent(event, outcome, details)`, writing JSON with `scope: "wishlist"`.
  - `details` may hold only `userId`, `productId` and `reason`.
  - Events: `"unexpected error"`, `"wishlist full"` and `"save after login failure"` (research R12).
- [X] T007 Refactor `src/lib/cart/cart-store.ts` (research R7):
  - Move the body of `addItem`'s transaction into an exported
    `addItemInTx(tx: Prisma.TransactionClient, input: AddItemInput)`.
  - `addItemInTx` must also return `previousQuantity` (`existing?.quantity ?? 0`) and `quantity`.
    Read the line's quantity after the `INSERT … ON CONFLICT`, with
    `tx.cartItem.findUnique({ where: { cartId_productId } })`, because GREATEST/LEAST may leave it
    unchanged.
  - Keep `addItem` as the wrapper: `prisma.$transaction(tx => addItemInTx(tx, input))` plus the
    existing `deleteStaleGuestCarts` call. Its result type and its callers stay unchanged; the
    two extra fields are fine.
  - Run `npx vitest run` and `npx playwright test tests/e2e/cart.spec.ts` to confirm the cart
    still works.
- [X] T008 Create `src/lib/wishlist/wishlist-store.ts` (`import "server-only"`). Every function is
  scoped to the given `userId`. Add one private `lockUser(tx, userId)` helper running
  ``tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE` `` (parameterized, the same
  as `src/lib/account/address-store.ts`). Functions:
  - `readSavedSlugs(userId): Promise<string[]>`: the product slugs, newest first, at most
    `MAX_WISHLIST_ITEMS`.
  - `readWishlist(userId)`: entries ordered `createdAt desc`, each with `createdAt` and the
    product's `slug`, `nameEn`, `nameAr`, `priceMinor`, `stock`, and its main image only (position
    1, the same selection as `CARD_IMAGES` in `src/lib/catalog/queries.ts`).
  - `saveToWishlist(userId, slug)`: in one transaction, `lockUser`, then find the product by slug
    (none gives `{ ok: false, error: "productNotFound" }`), then find the existing entry and
    count the user's entries, then apply `decideSave`. `insert` creates the row; `full` gives
    `wishlistFull`. It returns `{ ok: true, product: { nameEn, nameAr } }` for both insert and
    already saved. Sold-out products save normally.
  - `removeFromWishlist(userId, slug)`: `deleteMany({ where: { userId, product: { slug } } })`,
    which always succeeds. It returns the product names when the product exists, or null.
  - `moveToCart(userId, slug)`: one `prisma.$transaction`:
    1. `lockUser`.
    2. Find the entry by product slug. None gives `notSaved`.
    3. Call `addItemInTx(tx, { owner: { kind: "user", userId }, productSlug: slug, quantity: 1 })`.
    4. Pass the result to `classifyMove`. If it isn't `"ok"`, throw a private
       `MoveRefused(reason)` so the transaction rolls back.
    5. Delete the entry.
    6. Return `{ ok: true, totalQuantity, product }`.

    Catch `MoveRefused` outside the transaction and return `{ ok: false, error: reason }`.
  - `saveAfterLogin(userId, slug)`: calls `saveToWishlist`. It never throws: errors are logged
    with `logWishlistEvent("save after login failure")` and give `{ ok: false, error: "unexpected" }`.
- [X] T009 [P] Add `localizeWishlistItem(row, locale)` to `src/lib/catalog/localize.ts`:
  - It returns `WishlistItemView { slug, name, priceMinor, inStock: stock > 0, mainImage: { path,
    alt } }`, reusing the existing image-localizing helper the card view uses.
  - No fallback to the other language, and never the stock count (data-model.md).
- [X] T010 [P] Create `src/app/api/wishlist/route.ts`:
  - `GET` reads the session with `auth.api.getSession({ headers: await headers() })` and returns
    `{ slugs: await readSavedSlugs(user.id) }`, or `{ slugs: [] }` without a session or on error
    (log it, never a 401).
  - Set `Cache-Control: private, no-store` and `export const dynamic = "force-dynamic"`.
  - Export no other methods, so others get 405.
  - Check the allowlist in `src/proxy.ts` / `src/app/api/auth` isn't involved: this is a new route
    outside `/api/auth`.
- [X] T011 Add the shared message keys to `messages/en.json` and `messages/ar.json`, with natural
  Arabic and no letter-spacing concerns:
  - `wishlist.toast.saved` ("{name} was saved to your wishlist."),
    `wishlist.toast.removed`, `wishlist.toast.moved`, `wishlist.toast.viewWishlist`,
    `wishlist.toast.viewCart`;
  - `wishlist.errors.productNotFound`, `.wishlistFull` ("Your wishlist is full (100 products).
    Remove some to save more."), `.outOfStock`, `.cartFull`, `.limitReached`, `.notSaved`,
    `.unexpected`.

  Run `npx vitest run tests/unit/messages-parity.test.ts`.
- [X] T012 Extend `src/components/cart/cart-provider.tsx` (research R9, contracts/ui-wishlist.md
  "Toast kinds"):
  - Add these to `CartNoticeInput`:
    - `{ kind: "wishlistSaved" | "wishlistRemoved" | "wishlistMoved"; productName: string }`
    - `{ kind: "wishlistFull" }`
    - `{ kind: "wishlistError"; error: WishlistErrorKey }`
  - Render them in the existing single Toast with the `wishlist.toast.*` / `wishlist.errors.*`
    text. `wishlistSaved` and `wishlistFull` get a "View wishlist" link action to `/wishlist`;
    `wishlistMoved` gets a "View cart" link action to `/cart`.
- [X] T013 Create `src/components/wishlist/wishlist-provider.tsx` (`"use client"`, research R2,
  contracts/ui-wishlist.md):
  - **Context**: `useWishlist()` returns `{ isSaved(slug), ready, markSaved(slug),
    markRemoved(slug) }`, backed by a `Set<string>`.
  - **Fetching**: it uses `useSession()` from `@/lib/auth/auth-client`. When `userId` changes
    (after the session stops pending), it fetches `GET /api/wishlist` (`cache: "no-store"`) and
    replaces the set. For guests it clears the set without fetching. It also refetches on
    `pageshow` with `persisted` and on `visibilitychange` to visible. It ignores older answers
    with a request-id ref, and `markSaved`/`markRemoved` bump that ref, copying `CartProvider`'s
    pattern.
  - **Validation**: validate the response shape (an array of strings) before use.
- [X] T014 Mount `WishlistProvider` inside `CartProvider` in `src/app/[locale]/layout.tsx`, around
  the same children.

**Checkpoint**: Foundation is ready. `npm run typecheck`, `npm run lint` and `npm run test` pass.
`GET /api/wishlist` returns `{ "slugs": [] }` when logged out.

---

## Phase 3: User Story 1 - Save and unsave products with the heart (Priority: P1) 🎯 MVP

**Goal**: Logged-in customers save and remove products from a heart on every product card and
product page, and see the saved state on every page and device.

**Independent Test**: Logged in, in English and Arabic, save one product from a shop card and
another from its product page. Confirm both hearts are filled, they show filled on other pages and
in a second browser, and pressing one again empties it. Repeat with JavaScript off.

### Tests for User Story 1

- [X] T015 [P] [US1] Create `tests/e2e/wishlist.spec.ts` (default `chromium` project). Use fresh
  accounts and a unique `X-Forwarded-For` per test, through the helpers in `tests/e2e/helpers/users.ts`
  and `account.ts`, and seeded products. Add a "heart" `describe` covering, in `en` and `ar`:
  - saving from a shop card (the heart becomes `aria-pressed="true"`, a toast names the product,
    and the URL and scroll position are unchanged);
  - the same product's page shows it pressed;
  - unsaving from the product page;
  - a second `browser.newContext()` logged in as the same user sees the saved state;
  - the heart's accessible name includes the product name;
  - an axe check (`tests/e2e/helpers/axe.ts`) on a shop page with a pressed heart.
- [X] T016 [P] [US1] Create `tests/e2e/wishlist-no-js.spec.ts` with `javaScriptEnabled: false`,
  modelled on `tests/e2e/account-no-js.spec.ts`. Logged in, press a card's heart on `/en/shop`.
  The same page re-renders with that heart pressed and a status line. Press it again and it is
  unpressed. Confirm the change on `/en/wishlist` once US3 exists; until then, check the database
  through the helpers.

### Implementation for User Story 1

- [X] T017 [US1] Create `src/app/[locale]/wishlist/actions.ts` (`"use server"`) with
  `toggleWishlistAction(previous: WishlistActionState, formData: FormData)` (contracts/routes.md):
  - **Parsing**: Zod for `locale` (`parseActionLocale`), `productSlug`
    (`z.string().max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN)`), `intent` (`z.enum(["save","remove"])`)
    and `returnTo` (`returnPathSchema(locale)`, falling back to `/`).
  - **Session**: read it with `auth.api.getSession`. With no session, save nothing and call
    `redirect({ href: { pathname: "/login", query: { reason: "wishlist", next: \`/${locale}${returnTo}\` } }, locale })`
    (`redirect` from `@/i18n/navigation`; build `next` like `loginHref` in
    `src/lib/checkout/access.ts`, reusing it if it fits). So guests are never shown an error, even
    if only US1 ships (FR-007). T024 adds the product to this redirect, and T025 adds the
    `wishlist` reason and its note.
  - **save**: calls `saveToWishlist`, giving `kind: "saved", saved: true, productName` in the
    page's language through `localizeProductName` from `src/lib/cart/localize-cart.ts`, or the
    error. `wishlistFull` also calls `logWishlistEvent("wishlist full")`.
  - **remove**: calls `removeFromWishlist`, giving `kind: "removed", saved: false`.
  - **Stamping**: every state is stamped with `nonce: randomUUID()`.
  - **Errors**: unexpected errors are caught and logged, and give `unexpected`.
- [X] T018 [US1] Add the heart keys to both message files: `wishlist.heart.save` ("Save {name} to
  wishlist"), `wishlist.heart.remove` ("Remove {name} from wishlist"), `wishlist.heart.saveLabel`
  ("Save to wishlist"), `wishlist.heart.savedLabel` ("Saved to wishlist"),
  `wishlist.status.saved` and `wishlist.status.removed`.
- [X] T019 [US1] Create `src/components/wishlist/wishlist-heart-form.tsx` (`"use client"`, research
  R3/R4, contracts/ui-wishlist.md). Props: `productSlug`, `productName`, `variant: "card" | "page"`.
  - **Action**: `useActionState(toggleWishlistAction, INITIAL_WISHLIST_ACTION_STATE)`. The
    hydrated flag uses the `useSyncExternalStore` pattern from `add-to-cart-form.tsx`.
  - **Shown state** (`saved`): when hydrated, `useWishlist().isSaved(productSlug)`; otherwise
    `state.status === "success" ? state.saved : false`.
  - **Hidden fields**: `locale`, `productSlug`, `intent` (`saved ? "remove" : "save"`), and
    `returnTo`. `returnTo` starts as `usePathname()` from `@/i18n/navigation`; an effect after
    hydration appends `window.location.search`.
  - **Success effect**: handle each nonce once, then call `markSaved`/`markRemoved` and
    `useCart().showNotice({ kind: "wishlistSaved" | "wishlistRemoved", productName })`.
  - **Error effect**: `wishlistFull` gives `showNotice({ kind: "wishlistFull" })`; anything else
    gives `{ kind: "wishlistError", error }`. The set is left untouched.
  - **Button**: `type="submit"`, `aria-pressed={saved}`, `aria-label` from
    `t(saved ? "heart.remove" : "heart.save", { name: productName })`,
    `disabled={isPending}`, `aria-busy`.
  - **Icon**: Lucide `Heart` with `strokeWidth={1.25}` and `aria-hidden`. When saved:
    `fill-current text-primary`; otherwise `text-foreground`. Use
    `transition-colors duration-150`, and `animate-pulse motion-reduce:animate-none` while pending.
  - **Card variant**: a round icon-only button, `size-11` (44 px), with
    `bg-card/80 backdrop-blur-sm` and theme `ring` focus.
  - **Page variant**: `Button variant="outline" size="lg"`, with the icon and the visible
    `heart.saveLabel` / `heart.savedLabel`.
  - **Not hydrated, after a post**: show a `role="status"` line with `wishlist.status.*` or the
    error text.
- [X] T020 [US1] Update `src/components/catalog/product-card.tsx`:
  - Add `relative` to the `<article>`.
  - Render `<WishlistHeartForm variant="card" …>` as a sibling after the `Link`, wrapped so the
    button sits `absolute top-2 end-2 z-10` over the photo. `CardStockBadge` stays at
    `start-2 top-2`.
  - Make sure the card variant's non-hydrated status line flows below the "Add to cart" form, not
    over the photo. Split the status rendering, or place it with a `slot` prop if needed.
  - Update the component doc comment to cite specs/016-wishlist FR-001 and research R4.
- [X] T021 [US1] Update `src/app/[locale]/products/[productSlug]/page.tsx`: render
  `<WishlistHeartForm variant="page" productSlug={…} productName={…} />` beside the existing
  `AddToCartForm`, in a `flex flex-wrap items-end gap-3` row that wraps below on narrow screens.
  The page stays statically prerendered: no session reads.
- [ ] T022 [US1] Check in the browser on `/en/shop`, `/ar/shop` and one product page in both locales
  (`npm run dev`):
  - the heart sits in the top-end corner, does not overlap the stock badge, and looks right on
    light and dark photos;
  - focus rings are visible;
  - the toast appears.

  Then run T015 and T016 (`tests/e2e/wishlist.spec.ts`, `tests/e2e/wishlist-no-js.spec.ts`) and fix
  any failures.

**Checkpoint**: The hearts work for logged-in customers, with and without JavaScript. This is the
MVP.

---

## Phase 4: User Story 2 - Guests are asked to log in (Priority: P1)

**Goal**: A guest's heart sends them to log in with a wishlist note. After logging in they return
to the same page with the product saved.

**Independent Test**: As a guest, press a heart on `/en/shop?color=pink&sort=price-asc`. The login
page shows the wishlist note. Log in and you land back on the exact URL with that heart pressed.
Opening `/en/wishlist` as a guest also goes through the login page.

### Tests for User Story 2

- [X] T023 [P] [US2] Add a "guest" `describe` to `tests/e2e/wishlist.spec.ts`:
  - as a guest every heart is unpressed;
  - pressing one goes to `/en/login` with `reason=wishlist`, the note visible, and `next` and
    `wishlist=<slug>` in the URL;
  - logging in returns to the original filtered URL, and the heart is pressed;
  - repeating it with an already saved product keeps it saved once;
  - an unknown slug edited into the URL logs in and returns without an error;
  - in `ar`, the note is Arabic.

  Add a guest heart case to `tests/e2e/wishlist-no-js.spec.ts`: pressing it redirects to the login
  page.

### Implementation for User Story 2

- [X] T024 [US2] Extend the no-session redirect from T017 in `toggleWishlistAction`
  (`src/app/[locale]/wishlist/actions.ts`): with `intent === "save"`, add
  `wishlist: productSlug` to the login query (research R5). A `remove` without a session keeps the
  plain redirect.
- [X] T025 [P] [US2] Add `"wishlist"` to `LOGIN_REASONS` in `src/lib/auth/login-reason.ts`, updating
  the doc comment to cite specs/016-wishlist FR-007. Add `auth.login.reasons.wishlist` ("Please log
  in to save products to your wishlist.") with Arabic to both message files, at the same path as
  the existing reasons.
- [X] T026 [US2] Update `src/app/[locale]/(auth)/login/page.tsx`:
  - Read `wishlist` from `searchParams`, and parse it with
    `z.string().max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN).optional().catch(undefined)`.
  - Pass it to `LoginForm` as the `wishlistProduct` prop.
  - In `src/components/auth/login-form.tsx`, render `<input type="hidden" name="wishlistProduct">`
    when it is set. Check the reason note renders for `wishlist` like the others.
- [X] T027 [US2] Update `src/app/[locale]/(auth)/login/actions.ts`:
  - After `keepGuestCart(userId)`, read `formData.get("wishlistProduct")` with the same slug
    schema. If it is valid, call `saveAfterLogin(userId, slug)`.
  - Build the redirect: if the result is `wishlistFull`, apply
    `wishlistReturnUrl(returnPath, "full")` to the path before `splitLocalePath`.
  - Saved, already saved, unknown product or an unexpected error: redirect unchanged. The login
    never fails because of this (research R5).
- [X] T028 [US2] In `src/components/wishlist/wishlist-provider.tsx`, on mount after hydration: if
  `new URLSearchParams(location.search).get("wishlist") === "full"`, call
  `useCart().showNotice({ kind: "wishlistFull" })`. Then remove that one parameter with
  `history.replaceState`, keeping the other parameters and the hash.
- [ ] T029 [US2] Run T023 (`tests/e2e/wishlist.spec.ts`, `tests/e2e/wishlist-no-js.spec.ts`) and fix failures. Check manually that sign-up from the login page does
  not carry the product (clarification) and causes no error.

**Checkpoint**: Guests get a clear path. US1 and US2 both work.

---

## Phase 5: User Story 3 - View the wishlist and move items to the cart (Priority: P1)

**Goal**: A `/wishlist` page, reached from the account menu, lists the saved products newest first
with "Move to cart" and "Remove", plus an empty state.

**Independent Test**: Logged in with three saved products (one sold out), open `/en/wishlist` and
`/ar/wishlist`:
- moving an in-stock product raises the header cart count by 1 and removes it from the list;
- the sold-out one can't be moved;
- a product already at 10 in the cart is refused and kept;
- removing the last product shows the empty state.

### Tests for User Story 3

- [X] T030 [P] [US3] Add a "page" `describe` to `tests/e2e/wishlist.spec.ts`:
  - "My wishlist" appears in the account menu (desktop and mobile) and opens `/en/wishlist`;
  - the list is newest first, with names, prices and the count;
  - "Move to cart" raises the header count by 1, removes the row and shows the toast with "View
    cart";
  - "Remove" removes the row with a toast;
  - removing the last row shows the empty state with the shop link;
  - a guest opening `/en/wishlist` goes to the login page and comes back to `/en/wishlist`;
  - the page has `noindex`;
  - axe checks on the list and the empty state in `en` and `ar`.
- [X] T031 [P] [US3] Create `tests/e2e/wishlist-limits.spec.ts` and add it to the `CATALOG_MUTATING`
  list in `playwright.config.ts`. Use the temporary-product helpers from `tests/e2e/helpers/admin.ts`
  / `shop.ts` as `cart-limits.spec.ts` does. Cover:
  - a temporary product with stock 0 can be saved from its card: the heart becomes
    `aria-pressed="true"` and the product is listed on `/en/wishlist` (US1 scenario 7);
  - a saved product set to stock 0 shows "Out of stock" with "Move to cart" disabled;
  - a product with 10 already in the cart: the move shows the `limitReached` message, and the
    cart quantity and the wishlist row are unchanged;
  - deleting a saved product removes it from the list and the count;
  - with 100 entries inserted through the database helper, saving a 101st shows the "wishlist
    full" toast, and saving an already saved product still succeeds.
- [X] T032 [P] [US3] Extend `tests/e2e/wishlist-no-js.spec.ts`: on `/en/wishlist`, "Move to cart"
  and "Remove" work through form posts, show an inline status line, and the reloaded list reflects
  the change.

### Implementation for User Story 3

- [X] T033 [US3] Add `moveToCartAction` and `removeFromWishlistAction` to
  `src/app/[locale]/wishlist/actions.ts` (contracts/routes.md):
  - **Fields**: `locale`, `productSlug`.
  - **No session**: redirect to `/login` with `reason: "wishlist", next: \`/${locale}/wishlist\``.
  - **Move**: call `sweepOverduePayments("action")`, then `moveToCart`. Success gives
    `kind: "moved", totalQuantity, productName`; otherwise the error key.
  - **Remove**: always `kind: "removed"`.
  - **Refresh**: both call `refresh()` from `next/cache` after the write, on success and on error.
  - Stamp nonces, and log unexpected errors with ids only.
- [X] T034 [US3] Add the page keys to both message files:
  - `wishlist.meta.title`, `wishlist.meta.description`, `wishlist.title` ("My wishlist");
  - `wishlist.count` (ICU plural: "{count, plural, =0 {No products saved} one {# product saved}
    other {# products saved}}", with the Arabic plural forms zero/one/two/few/many/other);
  - `wishlist.move` ("Move to cart"), `wishlist.moveNamed` ("Move {name} to cart"),
    `wishlist.moving`, `wishlist.remove`, `wishlist.removeNamed`;
  - `wishlist.empty.title`, `wishlist.empty.body` (explains pressing the heart), `wishlist.empty.shop`;
  - `accountMenu.wishlist` ("My wishlist").
- [X] T035 [P] [US3] Create `src/components/wishlist/move-to-cart-form.tsx` (`"use client"`):
  - **Props**: `productSlug`, `productName`, `available`.
  - **Form**: `useActionState(moveToCartAction, …)`, with hidden `locale` and `productSlug`, and a
    `Button` (`wishlist.move`, `aria-label` `wishlist.moveNamed`).
  - **Sold out**: when not `available`, the button is disabled and reads `catalog.outOfStock`
    (FR-014).
  - **Pending**: `LoaderCircleIcon` with a spin, `wishlist.moving`, and a disabled button.
  - **Hydrated success**: `useCart().setTotalQuantity(state.totalQuantity)` and
    `showNotice({ kind: "wishlistMoved", productName })`.
  - **Hydrated error**: `showNotice({ kind: "wishlistError", error })`.
  - **Not hydrated**: an inline `role="status"` line.
- [X] T036 [P] [US3] Create `src/components/wishlist/remove-from-wishlist-form.tsx` (`"use client"`):
  - `useActionState(removeFromWishlistAction, …)`, with a `ghost` `Button` (`wishlist.remove`,
    `aria-label` `wishlist.removeNamed`). No confirmation step.
  - Hydrated success gives the `wishlistRemoved` notice; not hydrated gives an inline status line.
- [X] T037 [P] [US3] Create `src/components/wishlist/wishlist-item.tsx` (server component):
  - `<li data-slot="wishlist-item" data-product-slug>` is a `Card` row with:
    - a `next/image` 4:5 main photo (`w-24 sm:w-32`) linking to `/products/{slug}`;
    - the name as a `Link`;
    - `<Price amountMinor>`;
    - `StockBadge` when `!inStock`.
  - The actions are `MoveToCartForm` and `RemoveFromWishlistForm` in a `flex flex-wrap gap-2`
    row. Logical utilities only.
- [X] T038 [P] [US3] Create `src/components/wishlist/wishlist-empty.tsx` (server component),
  modelled on `src/components/cart/cart-empty.tsx`: `wishlist.empty.title` and
  `wishlist.empty.body`, plus a `Button asChild` `Link` to `/shop` (`wishlist.empty.shop`).
- [X] T039 [US3] Create `src/app/[locale]/wishlist/page.tsx`, following the page pattern in CLAUDE.md:
  - Call `resolveLocale(params)`, then
    `const session = await requireCustomer(locale, "/wishlist", "wishlist")`, then
    `await sweepOverduePayments("page")`, then `readWishlist(session.user.id)` mapped through
    `localizeWishlistItem`.
  - **Rendering**: `PageSection` with `wishlist.title` and `wishlist.count`, then
    `<ul data-slot="wishlist-list" className="grid gap-4 md:grid-cols-2">` of `WishlistItem`, or
    `WishlistEmpty`.
  - **Metadata**: `generateMetadata` uses `buildPageMetadata` with `robots: { index: false }`
    (copy `src/app/[locale]/orders/page.tsx`).
  - No `loading.tsx`.
- [X] T040 [US3] Add "My wishlist" (`accountMenu.wishlist`, `href="/wishlist"`, with
  `PendingLinkIndicator`) after "My orders" in `src/components/layout/account-menu.tsx` and in the
  mobile links in `src/components/layout/header-account.tsx`.
- [ ] T041 [US3] Run T030, T031 and T032 (`tests/e2e/wishlist*.spec.ts`) and fix failures. Check `/ar/wishlist` visually on a
  phone-width viewport.

**Checkpoint**: All three stories work on their own and together.

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T042 [P] Update `CLAUDE.md`:
  - **Project Overview**: add a "Wishlist (`specs/016-wishlist/`)" bullet.
  - **Architecture**: add a "Wishlist" entry covering the `wishlist_items` table with its
    cascades and the 100 limit under the user lock, `GET /api/wishlist` + `WishlistProvider`
    keeping catalog pages static, the heart's explicit intents, the guest `wishlist=<slug>` login
    flow, `moveToCart` through `addItemInTx`, and the shared toast.
  - **Folders**: add `src/lib/wishlist/` and `src/components/wishlist/`.
- [ ] T043 Run `npm run build` (configured in `next.config.ts`) and confirm in the route table that `/[locale]/shop`, the category
  pages, `/[locale]/products/[productSlug]` and `/[locale]/occasions` keep their previous static
  or ISR markers, and that `/[locale]/wishlist` is dynamic (FR-025, SC-007).
- [ ] T044 Run (from `package.json` scripts) `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e`, and fix
  every failure. Then free port 3000 (stop any leftover server).
- [ ] T045 Walk through every row of `specs/016-wishlist/quickstart.md` "Manual validation" in both
  languages and note the results.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: T001, then T002. It blocks everything that touches Prisma.
- **Foundational (Phase 2)**: depends on Phase 1.
  - T003–T006 are parallel.
  - T007 comes before T008.
  - T009 and T010 depend on T008's types.
  - T011 comes before T012.
  - T013 depends on T010 and T012.
  - T014 depends on T013.
- **US1 (Phase 3)**: depends on Phase 2.
- **US2 (Phase 4)**: depends on Phase 2 and on T017 (it fills in that action's no-session branch).
  It can run alongside the rest of US1 once T017 exists.
- **US3 (Phase 5)**: depends on Phase 2 only. T033 adds to the actions file created in T017, so
  either create it there or coordinate the edits.
- **Polish (Phase 6)**: depends on all the stories.

### Within each story

- The e2e tests are written first and fail until their story's implementation lands.
- Actions come before components, components before pages and integration, and verification comes
  last.

### Parallel opportunities

- Phase 2: T003, T004, T005, T006 together; then T009 and T010 together after T008.
- US1: T015 and T016 alongside T017–T018.
- US2: T025 alongside T024.
- US3: T030, T031, T032 together; T035, T036, T037, T038 together after T033 and T034.

---

## Parallel Example: User Story 3

```bash
# Tests, together:
Task: "T030 page describe in tests/e2e/wishlist.spec.ts"
Task: "T031 limits in tests/e2e/wishlist-limits.spec.ts"
Task: "T032 no-JS page cases in tests/e2e/wishlist-no-js.spec.ts"

# Components, together (after T033 and T034):
Task: "T035 src/components/wishlist/move-to-cart-form.tsx"
Task: "T036 src/components/wishlist/remove-from-wishlist-form.tsx"
Task: "T037 src/components/wishlist/wishlist-item.tsx"
Task: "T038 src/components/wishlist/wishlist-empty.tsx"
```

---

## Implementation Strategy

### MVP first (User Story 1)

1. Phase 1, then Phase 2.
2. Phase 3 (the hearts). Stop and validate with T015 and T016 in both languages.

### Incremental delivery

1. Setup + Foundational: the table, rules, store, API and provider.
2. US1: hearts for logged-in customers (MVP).
3. US2: guests are sent to log in and the product is saved afterwards.
4. US3: the wishlist page, move to cart and remove.
5. Polish: CLAUDE.md, a build check that pages are still static, the full test run, and
   quickstart.

## Notes

- Commit with Conventional Commits after each phase (for example `feat: add wishlist hearts`).
- Never `.bind()` a Server Action in a client component: a no-JavaScript post would hang the
  server.
- Keep catalog pages static: no `headers()`, `cookies()` or session reads in their server code.

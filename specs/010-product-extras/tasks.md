---

description: "Task list for 010-product-extras"
---

# Tasks: Product Extras (Photo Gallery, Main and Hover Photos, Sorting, Pagination)

**Input**: Design documents from `specs/010-product-extras/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/routes.md](./contracts/routes.md),
[contracts/ui-product-extras.md](./contracts/ui-product-extras.md), [quickstart.md](./quickstart.md)

**Tests**: Included. Constitution Principle IV and plan.md require unit tests for the sort order
(including price order and ties), paging windows, the popularity ranking and the photo-role
rules, plus e2e checks without JavaScript and in RTL (research R14).

**Organization**: Tasks are grouped by user story so each story can be built and checked on its
own. User story numbers follow spec.md: US1 sorting, US2 pagination, US3 gallery swipe, US4 admin
main and hover photos.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: The user story the task belongs to (US1–US4)

## Conventions for every task

- **Next.js**: read the relevant guide in `node_modules/next/dist/docs/` before relying on
  `Link` hash scrolling, `redirect` in a page that reads `searchParams`, and `unstable_cache`
  (AGENTS.md).
- **CLAUDE.md rules**:
  - `Link`, `redirect` and `useRouter` come from `@/i18n/navigation`.
  - No literal text in JSX, and no literal `aria-label`/`alt`/`title`/`placeholder`.
  - Logical Tailwind utilities only; flip chevrons with `rtl:-scale-x-100`.
  - No `any`.
  - Lucide icons at `strokeWidth={1.25}`; transitions 150–200 ms.
  - Every new message key goes into **both** `messages/en.json` and `messages/ar.json`, with
    camelCase keys, proper Arabic and no letter-spacing.
- **Numbers**: page numbers, ranges and counts are formatted with next-intl's `useFormatter` /
  `getFormatter`. Prices are shown only through `Price`.
- **Listing routes**: no `loading.tsx`. Every link into a listing shows `PendingLinkIndicator`.
- **Server Actions**: never bound with `.bind()`.
- **e2e specs**:
  - Check axe with `expectNoSeriousA11yIssues` (`tests/e2e/helpers/axe.ts`) in `/en` and `/ar`.
  - Specs that create products or orders are added to `CATALOG_MUTATING` in
    `playwright.config.ts`.
  - SQL goes through `sql` from `tests/e2e/helpers/users.ts`, with parameters.
  - Reuse `createTempProduct` / `deleteTempProducts` and `signUpAdminAndLogIn` / `makePhoto` from
    `tests/e2e/helpers/admin.ts`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The one schema change every story's card reads depend on.

- [X] T001 Update `prisma/schema.prisma` per data-model.md §1: add `isHover Boolean @default(false) @map("is_hover")` to `ProductImage`, with a `///` comment: "The card's hover ("view from above") photo (specs/010-product-extras research R1). At most one per product (partial unique index `product_images_one_hover`, added by hand to the migration) and never the main photo (CHECK `product_images_hover_not_main`: NOT (is_hover AND position = 1)). Position 1 is the main photo."
- [X] T002 Create the migration with `npx prisma migrate dev --create-only --name product_photo_roles`. Make sure the generated `prisma/migrations/<timestamp>_product_photo_roles/migration.sql` adds the column, then append, in this order:
  - `UPDATE "product_images" SET "is_hover" = true WHERE "position" = 2;`
  - `ALTER TABLE "product_images" ADD CONSTRAINT "product_images_hover_not_main" CHECK (NOT ("is_hover" AND "position" = 1));`
  - `CREATE UNIQUE INDEX "product_images_one_hover" ON "product_images" ("product_id") WHERE "is_hover";`

  Apply with `npm run db:migrate` and confirm the client regenerates. Run the two checks in quickstart.md "Setup" and confirm both return 0 rows.
- [X] T003 In `prisma/seed.ts`, create sample images with `isHover: index === 1` (the second photo, the view from above). The seed stays create-only and the seed data files are unchanged. Extend `tests/unit/catalog-seed.test.ts` (or `seed-plan.test.ts`, wherever the image rows are built) to check that exactly one image per sample product is the hover, and it is position 2.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Card photos from the hover flag, one listing loader for the shop and occasion pages,
and the results layout that sorting (US1) and pagination (US2) both plug into.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T004 [P] In `src/lib/catalog/localize.ts`:
  - Add `isHover?: boolean` to `BilingualImage`.
  - In `localizeProductCard`, set `mainImage` = the first image (images arrive in position order, unchanged) and `hoverImage` = the image with `isHover === true`, otherwise `null`. It is no longer "the second image".
  - Update the `hoverImage` comment.
  - Add cases to a new `tests/unit/localize-card.test.ts`:
    - hover is the flagged image even when it is position 3;
    - no flag → `null`;
    - main is always the first.
- [X] T005 In `src/lib/catalog/queries.ts`:
  - Change the card image filter from `{ position: { lte: 2 } }` to `{ OR: [{ position: 1 }, { isHover: true }] }` in `getProducts`, `getFeaturedProducts` and `loadShopCatalog`, and select `isHover` there.
  - Add `isHover: boolean` to `ShopCatalogRow.images[]`.
  - Add `createdAtMs: number` to `ShopCatalogRow`: select `createdAt`, map it to `createdAt.getTime()` and drop the `Date`, because `unstable_cache` stores JSON (research R7).
  - Remove `getProductsByOccasion` (research R10); fix its imports.
- [X] T006 [P] Create `src/lib/catalog/pagination.ts` (pure, no `server-only`). Export:
  - `LISTING_PAGE_SIZE = 24` and `MAX_PAGE_PARAM = 9999`;
  - `parseListingPage(params: SearchParamsInput): number`: the first `page` value, trimmed. Arabic-Indic digits are converted (reuse the digit helper the admin input already uses, or move it to a shared pure module). It must match `/^\d{1,4}$/` (so at most `MAX_PAGE_PARAM`) and be ≥ 1, otherwise the result is 1. Nothing is capped: five or more digits count as invalid.
  - `paginate(total, requested, pageSize = LISTING_PAGE_SIZE): PageWindow` with `{ page, pageCount, start, end, total, outOfRange }`:
    - `pageCount = max(1, ceil(total / pageSize))`;
    - `outOfRange = total > 0 && requested > pageCount`;
    - `page` is clamped to `1..pageCount`.
  - `pageItems(page, pageCount): PageItem[]`: first, last, current ± 1, with `{ kind: "gap" }` only where it replaces two or more pages (a single missing page is shown as a number). Empty when `pageCount <= 1`.

  See data-model.md §3.
- [X] T007 [P] Write `tests/unit/pagination.test.ts`:
  - `parseListingPage`: missing, `"0"`, `"-1"`, `"2.5"`, `"abc"`, `"٣"` → 3, `"0002"` → 2, `"99999"` → 1 (too many digits).
  - `paginate`: 0 items → one empty page, not out of range; 24 → 1 page; 25 → 2 pages with the slice 24–25; requested 9 of 3 → `outOfRange` and `page = 3`.
  - `pageItems`: `(1,1) = []`, `(1,3) = 1 2 3`, `(5,10) = 1 … 4 5 6 … 10`, `(2,10)`, `(10,10)`, `(4,7) = 1 2 3 4 5 6 7` (a single hidden page is shown as its number), `(4,8) = 1 2 3 4 5 … 8`.
- [X] T008 Refactor `src/lib/catalog/shop-page.ts`: replace `loadShopPage` with `loadListing(locale, scope: ListingScope, searchParams)`, per data-model.md §3 "Listing loader".
  - Shop scope: same as today.
  - Occasion scope: `getShopCatalog(null)` kept to rows whose `occasionSlugs` include the slug. Only `sort`/`page` are read from the address; filters are ignored (an `EMPTY_QUERY`-based query).
  - It returns `{ query, facets, products, window, currency }`. For now `window = paginate(total, 1, total || 1)` (one page with everything) and the products are in store order. US1 and US2 replace both.
  - Update both shop pages (`src/app/[locale]/shop/page.tsx`, `src/app/[locale]/shop/[categorySlug]/page.tsx`) to call it.
- [X] T009 Make `src/app/[locale]/occasions/[occasionSlug]/page.tsx` dynamic (research R10):
  - Remove `revalidate` and `generateStaticParams`, and read `searchParams` (a Promise).
  - Look up the occasion in the cached `getShopOccasions()` list (by slug, after `isValidSlug`); unknown → `notFound()` before rendering.
  - Load products with `loadListing(locale, { kind: "occasion", occasionSlug }, await searchParams)`.
  - Wrap the results in `ShopResultsShell` and give the results region `id="results"`.
  - Keep `OccasionHeader` and the empty state.
  - Replace the old comment with one citing 010 research R10.
  - Remove `getOccasionBySlug` from `queries.ts` if nothing else uses it.
  - Run `npx playwright test tests/e2e/occasions.spec.ts` and confirm unknown slugs still return 404.
- [X] T010 [P] Create `src/components/catalog/listing-results-bar.tsx`, a server component with `summary: ReactNode` and `sort?: ReactNode` slots:
  - one row from `sm` up (summary at the start, sort at the end, `items-center justify-between`);
  - wrapped on phones (sort first, then summary);
  - no literal text.
- [X] T011 Update `src/components/catalog/shop-view.tsx` and `src/components/catalog/active-filters.tsx`:
  - `ShopView` takes `window: PageWindow`. The results column gets `id="results"` and `tabIndex={-1}` and renders `ListingResultsBar` above the grid.
  - The count moves out of `ActiveFilters`: remove its `resultCount` prop and count line (it keeps the chips and "Clear all"). Render the same `filters.resultCount` text for `window.total` in the `summary` slot of `ListingResultsBar`, **only when `isActive(query)`**, exactly as today. The page then has one count, and nothing visible changes. US2 replaces it with `ListingSummary`.
  - Run `npx playwright test tests/e2e/shop.spec.ts tests/e2e/filters.spec.ts tests/e2e/search.spec.ts` and confirm they still pass.

**Checkpoint**: the shop, category, search and occasion pages look and behave as before, occasion
pages render per request, and cards take their hover photo from the flag.

---

## Phase 3: User Story 1 - Sort the product list (Priority: P1) 🎯 MVP

**Goal**: A "Sort by" control on every listing page, with five options, kept in the address and
working with filters, search, the language switch and without JavaScript.

**Independent Test**:
- Open `/en/shop`, choose each sort and check the order.
- Repeat on a category, a search (`/en/shop?q=rose`) and `/en/occasions/wedding`, then in Arabic.
- Repeat with a color filter active, and with JavaScript off (quickstart scenarios 1–5, 10).

### Tests for User Story 1

- [X] T012 [P] [US1] Write `tests/unit/shop-sort.test.ts` for `sortListing`:
  - `recommended` = position order;
  - `price-asc`/`price-desc` with equal prices tied by position;
  - `newest` with equal `createdAtMs` tied by position;
  - `popular` with missing ids counted as 0 and ties by position;
  - the input array is not mutated;
  - every sort returns a permutation (same ids).
- [X] T013 [P] [US1] Extend `tests/unit/shop-query.test.ts`:
  - `parseShopQuery` reads `sort` (each valid value; `"recommended"`, `"PRICE-ASC"` and `"x"` → `recommended`);
  - `toSearchParams` puts `sort` after `max` and leaves out the default;
  - `isActive`/`countActive` ignore the sort;
  - `isIndexableView` is false for a non-default sort, a filter or page 2, and true otherwise.
- [X] T014 [P] [US1] Write `tests/e2e/shop-sort.spec.ts` (default project; the sample products only), comparing card order (`cardSlugs`) with an expected order. Add `expectedSortedSlugs(search, sort, categorySlug?)` to `tests/e2e/helpers/shop.ts`: it builds the facets from `PRODUCT_SEEDS` like `expectedSlugs` and orders them with `sortListing` from `src/lib/catalog/shop-sort.ts`. For `newest`, read `created_at` per slug with `sql` first. No app markup is added for tests. Cover:
  - the default order equals `BY_POSITION`;
  - `price-asc`/`price-desc` monotonic, with ties in position order;
  - `newest`;
  - a sort on `/en/shop/{category}`, `/en/shop?q=…`, `/en/occasions/{slug}` and `/ar/shop`;
  - a sort keeps an active `color` filter, and choosing a filter keeps the sort;
  - the language switch keeps `sort`;
  - `?sort=nonsense` → the default order with no error;
  - without JavaScript (a `javaScriptEnabled: false` context), choose an option and press "Sort";
  - the select's accessible name and the axe checks in both locales.

### Implementation for User Story 1

- [X] T015 [P] [US1] Create `src/lib/catalog/shop-sort.ts` (pure), per data-model.md §3 "Sorting":
  - `SHOP_SORTS = ["recommended", "price-asc", "price-desc", "newest", "popular"] as const`, `ShopSort`, `DEFAULT_SORT = "recommended"`, `isShopSort`, `POPULARITY_WINDOW_DAYS = 90`, `type Popularity = Record<string, number>`, `SortFacts`;
  - `sortListing(items, sort, popularity)`, which returns a new array. Comparators follow the table in data-model.md, and every tie falls back to `position` ascending.
- [X] T016 [US1] Extend `src/lib/catalog/shop-query.ts` (research R6):
  - add `sort: ShopSort` to `ShopQuery`, with `EMPTY_QUERY.sort = DEFAULT_SORT`;
  - `parseShopQuery` reads the first `sort` value and keeps it only if `isShopSort` and not the default;
  - `toSearchParams` appends `sort` after `max` when it isn't the default;
  - `isActive`/`countActive` stay unchanged;
  - add `isIndexableView(query, page)`;
  - update the file's doc comment to cite 010 R6.
- [X] T017 [US1] Add `getPopularity` to `src/lib/catalog/queries.ts` (research R8):
  - `unstable_cache` with `{ revalidate: 3600, tags: ["popularity"] }` around `prisma.orderItem.groupBy({ by: ["productId"], where: { productId: { not: null }, order: { status: { not: "CANCELLED" }, placedAt: { gte: since } } }, _sum: { quantity: true } })`, where `since = now − POPULARITY_WINDOW_DAYS days`;
  - it returns a plain `Popularity` object, with no `Date` values;
  - add a comment that the counts must never be sent to the browser.
- [X] T018 [US1] Expire the ranking when orders change (research R8): call `updateTag("popularity")` (from `next/cache`, as `src/lib/admin/revalidate-catalog.ts` uses `updateTag`):
  - in `src/app/[locale]/checkout/actions.ts` after `placeOrder` returns a newly placed order (not for `cartChanged` or errors);
  - in `src/app/[locale]/admin/orders/actions.ts` after `changeOrderStatus` succeeds.

  Add a short comment in each, citing 010 research R8.
- [X] T019 [US1] In `src/lib/catalog/shop-page.ts` `loadListing`:
  - after filtering, call `sortListing(rows, query.sort, query.sort === "popular" ? await getPopularity() : null)`;
  - the occasion scope parses `sort` from the address (keep `q`/filters empty).
- [X] T020 [US1] Add message keys to `messages/en.json` and `messages/ar.json`:
  - `listing.sort.label` ("Sort by"), `listing.sort.apply` ("Sort");
  - `listing.sort.options.recommended`, `.priceAsc`, `.priceDesc`, `.newest`, `.popular` (English text from contracts/ui-product-extras.md, with proper Arabic, for example "الأكثر طلبًا" for Most popular);
  - run `npx vitest run tests/unit/messages-parity.test.ts`.
- [X] T021 [US1] Create `src/components/catalog/listing-sort.tsx` (client, research R12):
  - a GET `<form action={basePath}>` with a visible label using the shadcn `Label` from `src/components/ui/label.tsx` (`htmlFor` the select) and a native `<select name="sort">` whose options come from `SHOP_SORTS`;
  - a fixed `Record<ShopSort, "recommended" | "priceAsc" | "priceDesc" | "newest" | "popular">` maps each value to its message key;
  - `defaultValue={query.sort}`, keyed on `toQueryString(query)` so it follows the address;
  - hidden inputs for `q`, each `occasion`, each `color`, `min` and `max` from `toSearchParams(query)` (minus `sort`);
  - a "Sort" submit button hidden after hydration (`useSyncExternalStore` hydrated flag, as `shop-filters.tsx`);
  - `onChange` pushes `basePath + toQueryString({ ...query, sort })` with `{ scroll: false }` inside `useShopTransition()?.startShopTransition` (local `useTransition` fallback);
  - style it with theme tokens (`border-input`, `bg-card`, `min-h-11`, `rounded-sm`, `focus-visible:ring`) and `dir`-safe padding (`ps-3 pe-9`).
- [X] T022 [US1] Keep the sort in the filter forms and "Clear all" (research R11):
  - In `src/components/catalog/shop-filters.tsx`, render `<input type="hidden" name="sort">` when `query.sort` isn't the default, and make `queryFrom(state, qDisplay)` set `sort` from `query.sort` (pass it in).
  - In `src/components/catalog/active-filters.tsx`, point "Clear all" at `basePath + toQueryString({ ...EMPTY_QUERY, sort: query.sort })`.
  - `MobileFilters` needs no change; confirm its draft keeps `sort`.
- [X] T023 [US1] Wire up the sort in `src/components/catalog/shop-view.tsx` (`ListingResultsBar sort={<ListingSort … idPrefix="shop" />}`) and in `src/app/[locale]/occasions/[occasionSlug]/page.tsx` (`basePath = /occasions/{slug}`).
- [X] T024 [US1] Update `generateMetadata` in `src/app/[locale]/shop/page.tsx`, `src/app/[locale]/shop/[categorySlug]/page.tsx` and `src/app/[locale]/occasions/[occasionSlug]/page.tsx`: when `!isIndexableView(query, parseListingPage(await searchParams))`, pass `noIndexFollow: true` and `canonical: { locale, href: <plain path> }` (FR-014, research R13). On occasion pages, also treat any `q`, `occasion`, `color`, `min` or `max` in the address as non-indexable, even though they are ignored, so `/occasions/wedding?color=pink` isn't a duplicate page.
- [X] T025 [US1] Run `npx vitest run tests/unit/shop-sort.test.ts tests/unit/shop-query.test.ts` and `npx playwright test tests/e2e/shop-sort.spec.ts tests/e2e/filters.spec.ts tests/e2e/search.spec.ts tests/e2e/occasions.spec.ts`; fix failures.

**Checkpoint**: Sorting works on all listing pages, in both languages, with and without JavaScript.

---

## Phase 4: User Story 2 - Browse long lists page by page (Priority: P1)

**Goal**: At most 24 products per page, with a range summary, numbered page links, a redirect
past the last page, and page 1 again after any filter, sort or category change.

**Independent Test**: With more than 24 products (temporary ones), walk through the pages of
`/en/shop` and `/ar/shop`, with a filter, after a sort, and without JavaScript (quickstart
scenarios 6–9).

### Tests for User Story 2

- [X] T026 [P] [US2] Add helpers to `tests/e2e/helpers/shop.ts` (or a new `tests/e2e/helpers/listing.ts`):
  - `createTempProducts(count, overrides?)`, built on `createTempProduct` from `tests/e2e/helpers/admin.ts`. It allows a set `priceMinor`, `createdAt` and occasion link through parameterized SQL, and returns the ids.
  - `createTempOrderLines(productId, quantity, { status, placedAt })`, which inserts an order (reuse `createOrdersFor` patterns in `tests/e2e/helpers/checkout.ts`) with one `order_items` row.
  - Matching cleanup functions.
- [X] T027 [US2] Write `tests/e2e/shop-pagination.spec.ts` and add `shop-pagination` to `CATALOG_MUTATING` in `playwright.config.ts`. Create 30 temporary products, then cover:
  - `/en/shop` shows 24 cards, "Showing 1–24 of N" and page links;
  - page 2 has no card from page 1, and the union of all pages equals all products;
  - the address has `page=2` and the view starts at `#results`;
  - `<meta name="robots">` on page 2 is `noindex, follow`, with the canonical `/en/shop`;
  - a filter or sort change drops `page`;
  - `?page=999` → redirected to the last page; `?page=abc` → page 1;
  - `/ar/shop?page=2` shows Western digits (the site's choice, 004 research R3), and "previous" sits on the start (right) side;
  - the phone viewport (`devices["Pixel 7"]` size): the sheet's "Show N products" equals the total;
  - JavaScript disabled: the page links work;
  - an occasion page paginates;
  - **most popular** (US1-5, FR-004): insert orders by SQL for temporary products, as PENDING with different quantities, one placed 91 days ago, and one more PENDING order to be cancelled. Then log in as an admin (`signUpAdminAndLogIn`) and cancel that order through the admin panel; this expires the `popularity` cache (T018). Then read `/en/shop?sort=popular`. Check the temporary products' **relative** order (other products may have sales from earlier specs): higher non-cancelled units first. The cancelled order and the 91-day-old order don't count. Ties and unsold products are in position order.
  - Axe in both locales.

  Delete the temporary products and orders in `afterAll`.
- [X] T028 [P] [US2] Extend `tests/unit/pagination.test.ts` if T027 finds edge cases.

### Implementation for User Story 2

- [X] T029 [US2] In `src/lib/catalog/shop-page.ts` `loadListing`, after sorting, compute `window = paginate(matches.length, parseListingPage(searchParams))` and slice `matches.slice(window.start, window.end)` before `localizeProductCard`. Products are localized only for the page shown.
- [X] T030 [US2] In the three listing pages (`src/app/[locale]/shop/page.tsx`, `src/app/[locale]/shop/[categorySlug]/page.tsx`, `src/app/[locale]/occasions/[occasionSlug]/page.tsx`):
  - when `window.outOfRange`, call `redirect` from `@/i18n/navigation` with `{ href: { pathname, query }, locale }`;
  - the query is the same as `toSearchParams(query)` plus `page = window.page`, with `page` left out when it is 1 (contracts/routes.md "Responses").
- [X] T031 [US2] Add message keys to both message files:
  - `listing.summary.range` ("Showing {start}–{end} of {total}");
  - `listing.pagination.label` ("Pages"), `.previous` ("Previous page"), `.next` ("Next page"), `.page` ("Page {page}"), `.current` ("Page {page}, current page").

  Arabic as natural phrasing (for example "عرض {start}–{end} من {total}"). Run the parity test.
- [X] T032 [P] [US2] Create `src/components/catalog/listing-summary.tsx` (server, `role="status"`):
  - when `window.pageCount > 1`: `listing.summary.range` with `start = window.start + 1`, `end = window.end` and `total`, each formatted with `getFormatter().number`;
  - otherwise, only when a search or filter is active: the existing `filters.resultCount` text for `window.total` (as today);
  - otherwise nothing visible, though the `role="status"` element stays mounted so a later change is announced.

  This is the only count on the page (the chips area has none since T011).
- [X] T033 [P] [US2] Create `src/components/catalog/listing-pagination.tsx` (server):
  - returns `null` when `window.pageCount <= 1`;
  - `<nav aria-label={t("label")}>`, with previous/next `Link`s (`rel="prev"`/`"next"`, `ChevronLeft`/`ChevronRight` with `rtl:-scale-x-100`, text labels, `PendingLinkIndicator`) shown only when there is a page in that direction;
  - numbers from `pageItems`, each a `Link` with an `aria-label` from `listing.pagination.page`; the current page is a `<span aria-current="page">` labelled with `.current`; gaps are `<span aria-hidden="true">…</span>`;
  - every `href` is `{ pathname: basePath, query: { ...Object.fromEntries-safe toSearchParams(query), page }, hash: "results" }`, with `page` left out for page 1;
  - numbers are formatted with `getFormatter().number`;
  - phones: previous/next on one row (`justify-between`), numbers centred below; `sm` and up: one centred row;
  - every target is `min-h-11 min-w-11`, with the existing admin link style (`label-caps`, `border-border`, `bg-card`, hover `border-primary`).

  Note: `toSearchParams` can repeat keys, so build the query object as `Record<string, string | string[]>`.
- [X] T034 [US2] Render `ListingSummary` in the `summary` slot of `ListingResultsBar`, and `ListingPagination` below the grid, in `src/components/catalog/shop-view.tsx` and `src/app/[locale]/occasions/[occasionSlug]/page.tsx`. It replaces the temporary count from T011. Confirm `ShopResultsShell` dims the results while a page link loads (`PendingLinkIndicator` on the link).
- [X] T035 [US2] Confirm `MobileFilters`'s "Show N products" still counts `facets` (all matches, FR-013) and that category links (`CategoryNav preserveQuery`) drop `page`. Both should hold with no change.
- [X] T036 [US2] Run `npx vitest run tests/unit/pagination.test.ts` and `npx playwright test --project=catalog-mutating tests/e2e/shop-pagination.spec.ts`, plus `shop.spec.ts`, `filters.spec.ts` and `occasions.spec.ts`; fix failures.

**Checkpoint**: Sorting and pagination together are the complete listing MVP.

---

## Phase 5: User Story 3 - Swipe through product photos on a phone (Priority: P2)

**Goal**: A swipeable product gallery with thumbnails, previous/next buttons and arrow keys,
mirrored in Arabic, where every photo can be reached without JavaScript.

**Independent Test**:
- On a phone viewport with touch, swipe through every photo of a sample product in `/en` and
  `/ar`.
- On desktop, use the buttons and the arrow keys.
- With JavaScript off, reach every photo through the thumbnails (quickstart scenarios 11–13).

### Tests for User Story 3

- [X] T037 [P] [US3] Write `tests/e2e/product-gallery.spec.ts` (default project):
  - In a `hasTouch: true, isMobile: true` context at 390 px, swipe the strip left using touch events or `page.mouse` drag with `scrollBy` fallback. Expect photo 2 and the current thumbnail `aria-current="true"`; the last photo stays put on a further swipe.
  - In `/ar`, swipe right → the next photo.
  - A vertical swipe scrolls the page and not the strip.
  - Desktop: focus the strip, ArrowRight (`/en`) / ArrowLeft (`/ar`) → the next photo. The previous/next buttons are disabled at the ends, and the status announces "Photo 2 of N".
  - Thumbnail click → the strip shows that photo and the page doesn't jump (window `scrollY` unchanged).
  - JavaScript disabled: every slide `img` exists, thumbnail links `#photo-n` scroll the strip, and the first slide is visible.
  - Only the first slide's image has `fetchpriority="high"` and the others `loading="lazy"`.
  - Axe in both locales.

  Update `tests/e2e/product.spec.ts` selectors that relied on thumbnail **buttons**, keeping its assertions.

### Implementation for User Story 3

- [X] T038 [US3] Add message keys to both files: `product.gallery.previous` ("Previous photo"), `product.gallery.next` ("Next photo"), `product.gallery.strip` ("Product photos, swipe or use the arrow keys"). Keep `label`, `showPhoto` and `position`. Run the parity test.
- [X] T039 [US3] Rebuild `src/components/catalog/product-gallery.tsx` per research R4/R5 and contracts/ui-product-extras.md. The props stay the same.
  - **Strip**: a `<div>` scroller with:
    - `role="region"` and `aria-label={t("strip")}` (don't set `aria-roledescription`), `tabIndex={0}`;
    - classes `flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`, `motion-safe:scroll-smooth` and `focus-visible:ring`.
  - **Slides**: one `<figure id={`photo-${n}`}>` per image, `w-full shrink-0 snap-center`, with a `relative aspect-[4/5] overflow-hidden rounded-sm bg-muted` box holding `next/image` `fill`:
    - `sizes="(min-width: 1024px) 50vw, 100vw"`, `object-cover`;
    - the first image `loading="eager" fetchPriority="high"`, the others default lazy.
  - **Thumbnails**: an `<ul>` of `<a href={`#photo-${n}`} aria-label={t("showPhoto", …)}>` with lazy `sizes="80px"` images, `aria-current="true"` on the current one. The row scrolls sideways when there are more than 5 (`overflow-x-auto`).
  - **After hydration** (a hydrated flag):
    - an `IntersectionObserver` (root = strip, `threshold: 0.6`) sets the current index;
    - thumbnail `onClick` calls `preventDefault()` and scrolls only the strip with `strip.scrollTo({ left: target, behavior: reducedMotion ? "auto" : "smooth" })`, where `target` is computed from `slide.offsetLeft` relative to the strip (this works in RTL in Chromium and Firefox, where `scrollLeft` runs from 0 down to negative values). Don't use `scrollIntoView`: it can scroll the page vertically.
    - previous/next `<button>`s (`ChevronLeft`/`ChevronRight` with `rtl:-scale-x-100`, translated `aria-label`, `size-11`, `bg-card/80`, absolutely positioned at `start-2`/`end-2` over the photo, `disabled` at the ends) scroll by one slide;
    - `role="status"` sr-only announces `t("position", …)` only after a visitor action.
  - **One image**: render a single figure with no strip behaviour, thumbnails or buttons.
  - No custom key handlers: the arrow keys are native to the focused scroller.
  - Update the doc comment (004 R12 → 010 R4).
- [X] T040 [US3] Check `src/app/[locale]/products/[productSlug]/page.tsx` still passes `images` in position order with the main photo first and still uses `images[0]` for link previews (no change expected). Confirm the page is still prerendered (`revalidate = 300`) and the server HTML contains every slide.
- [X] T041 [US3] Run `npx playwright test tests/e2e/product-gallery.spec.ts tests/e2e/product.spec.ts tests/e2e/responsive.spec.ts` and fix failures. Review `/en/products/{slug}` and `/ar/products/{slug}` at 360 px, 768 px and 1280 px (constitution VII).

**Checkpoint**: The gallery works by touch, mouse, keyboard and without JavaScript, in both
directions.

---

## Phase 6: User Story 4 - Admin chooses the main and hover photos (Priority: P2)

**Goal**: Staff mark the main photo (moves to the front) and a different hover photo, with and
without JavaScript, and can upload several files at once within the 8-photo limit.

**Independent Test**:
- Edit a product: upload three files at once, choose photo 4 as main and photo 2 as hover, save,
  and check the shop card, its hover and the gallery order.
- Repeat without JavaScript (quickstart scenarios 14–19).

### Tests for User Story 4

- [X] T042 [P] [US4] Write `tests/unit/photo-roles.test.ts` for `arrangePhotos` and `resolveHoverIndex` (research R2):
  - no choices → first is main, second is hover;
  - main = row 3 → it moves to the front, the others keep their relative order;
  - hover = row 2 → hover;
  - main and hover the same row → hover = the first row after the main;
  - hover removed (not among the kept rows) → fallback;
  - main removed → the first kept row is main;
  - an out-of-range index or `null` → fallback;
  - exactly one `isHover`, never at index 0, in every case;
  - typed positions sort first, then the main moves (no-JS order).
- [X] T043 [P] [US4] Extend `tests/unit/product-input.test.ts`:
  - `mainPhoto`/`hoverPhoto` in Latin and Arabic-Indic digits;
  - invalid values (`"x"`, `"-1"`, `"99"`) are treated as missing, with no field error;
  - the parsed `photos` carry `isHover` on exactly one non-first item;
  - the existing `photoCount` and alt-text errors are unchanged.
- [X] T044 [US4] Write `tests/e2e/admin-photos.spec.ts` and add `admin-photos` to `CATALOG_MUTATING` in `playwright.config.ts`. Using `signUpAdminAndLogIn` and a temporary product:
  - With JavaScript:
    - choose photo 3 as main → its card moves to position 1 at once and focus stays on its radio;
    - choose photo 2 as hover;
    - save → the shop card's main image is that photo, the `data-slot="product-card-hover-photo"` image is the hover, and the product gallery starts with the main;
    - choose the hover photo as main → the hover badge moves to the next photo and the polite announcement fires;
    - remove the hover → the badge moves.
  - Multi-select 10 files (`makePhoto`) on a 2-photo product → 6 added, and a line says 4 were not added.
  - JavaScript disabled: tick main = photo 2 and hover = photo 2, save → photo 2 is position 1, and the new second photo is the hover (check through `productBySlug`).
  - A product untouched since the migration keeps hover = position 2.
  - Stale save (FR-028): open the edit form in two tabs, change the hover and save in the first, then save in the second → the existing stale-write notice is shown and the first tab's hover is kept.
  - Axe on the form in both locales.

  Clean up in `afterAll`. Update `tests/e2e/admin-products.spec.ts` / `admin-no-js.spec.ts` if they rely on the fixed "Main"/"Hover" badges.

### Implementation for User Story 4

- [X] T045 [P] [US4] Create `src/lib/admin/photo-roles.ts` (pure), per data-model.md §3 "Admin photo input" and research R2:
  - `arrangePhotos(rows, mainIndex, hoverIndex)` → `{ photos, hoverAt }`. `rows` are the kept rows in typed-position order, each with its `submittedIndex`. Move the row whose `submittedIndex === mainIndex` to the front (stable for the rest). Then the hover is the row whose `submittedIndex === hoverIndex` if it isn't at index 0, otherwise index 1.
  - `resolveHoverIndex(count, hoverIndex)` (the browser preview): `hoverIndex` if `1 <= hoverIndex < count`, otherwise `1`.
  - Doc comment citing FR-021–FR-024.
- [X] T046 [US4] Update `src/lib/admin/product-input.ts`:
  - read `mainPhoto` and `hoverPhoto` from the form data (`readProductForm`);
  - parse each as an optional index (`toLatinDigits`, `/^\d{1,2}$/`, otherwise `null`);
  - keep each row's submitted index through the remove-filter and the typed-position sort;
  - call `arrangePhotos`, and output photos with `isHover: boolean` (exactly one true, never the first);
  - update the `ProductInput` type and the existing transform comment.
- [X] T047 [US4] Update `src/lib/admin/product-store.ts`:
  - `imageRows` copies `isHover` into each `ImageRow` (add `isHover: boolean` to the type), and `replaceChildren` writes it with `createMany`;
  - the edit view selects `isHover` and returns it on `AdminProductPhoto`;
  - a unique-index or CHECK violation on `product_images` maps to `photoUnavailable`, like the existing photo-file mapping (it should never happen after `arrangePhotos`).
- [X] T048 [US4] Pass `isHover` from the edit page to `PhotoManager` (`src/app/[locale]/admin/products/[id]/page.tsx` and wherever `PhotoItemInput[]` is built, including the error-state form values in `src/lib/admin/product-form-values.ts`), so a re-rendered form after an error keeps the admin's role choices (`mainPhoto`/`hoverPhoto` from the submitted form data).
- [X] T049 [US4] Add and change message keys in both files:
  - new: `admin.photos.mainChoice` ("Use photo {n} as the main photo"), `admin.photos.hoverChoice` ("Use photo {n} as the hover photo"), `admin.photos.rolesLegend` ("Main and hover photos"), `admin.photos.hoverMoved` ("Photo {n} is now the hover photo."), `admin.photos.skipped` (ICU plural: "{count, plural, one {# photo was not added} other {# photos were not added}}: a product can have at most {max}.");
  - changed: `admin.photos.countHint` → "{min}–{max} photos. The main photo comes first and shows on cards; choose another photo to show on hover. Photos are cropped to 4:5.";
  - Arabic for all of them. Run the parity test.
- [X] T050 [US4] Update `src/components/admin/photo-manager.tsx` (research R3):
  - `PhotoItemInput` gains `isHover?: boolean`, with state `hoverKey` initialised from the item with `isHover`, otherwise the second item.
  - Each card renders two native radios, both labelled with `t("mainChoice"/"hoverChoice", { n })`: `name="mainPhoto" value={index}`, checked for index 0, and `name="hoverPhoto" value={index}`, checked for the hover item and disabled for index 0 after hydration.
  - The "Main"/"Hover" badges come from state, not fixed indexes.
  - With JavaScript:
    - choosing a main moves that item to index 0 (other order kept) and keeps focus on its main radio;
    - after any move, remove or main change, if the hover item is now index 0 or gone, set the hover to the item at index 1 and announce `t("hoverMoved", { n: 2 })`.
  - In `addFiles`, compute `free = MAX_PRODUCT_IMAGES − items.length − uploads in progress`, process only the first `free` files, and add one summary line `t("skipped", { count, max })` for the rest.
  - In the `<noscript>` layout, keep typed positions and Remove boxes; the same radios work there. Put the two radio groups in `fieldset`s with `rolesLegend`.
  - Style the radios like the existing native controls (`accent-primary`, `size-5`, `min-h-11` labels).
- [X] T051 [US4] Run `npx vitest run tests/unit/photo-roles.test.ts tests/unit/product-input.test.ts tests/unit/localize-card.test.ts` and `npx playwright test --project=catalog-mutating tests/e2e/admin-photos.spec.ts tests/e2e/admin-products.spec.ts tests/e2e/admin-no-js.spec.ts`; fix failures.

**Checkpoint**: Staff control the main and hover photos, and the shop and gallery follow them.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T052 [P] Update `CLAUDE.md` (plan "Post-design re-check"):
  - add the 010 feature to the Project Overview list;
  - remove "storefront sorting or pagination" from the "There is no…" sentence;
  - **Catalog**: main = position 1, hover = `isHover` (partial unique index, CHECK), the scroll-snap gallery;
  - **Discovery**: `sort` and `page` in the query string, `getPopularity` (1 h, tag `popularity`), occasion pages dynamic from the cached catalog, `loadListing`;
  - **Admin panel**: the `mainPhoto`/`hoverPhoto` radios and `arrangePhotos`;
  - Folders: the new files.
- [X] T053 [P] Add the new pieces to `/style-guide` (`src/app/[locale]/style-guide/page.tsx`): a `ListingSort` (static query), a `ListingPagination` sample (`page 5 of 10`) and the gallery with sample images. Run `npx playwright test tests/e2e/style-guide.spec.ts`.
- [X] T054 Search for leftover users of `loadShopPage`, `getProductsByOccasion`, `position: { lte: 2 }` and fixed "photo 2 = hover" wording (`rg -n "lte: 2|loadShopPage|getProductsByOccasion" src tests`). Fix any comments that still say "photo 2 shows on hover".
- [X] T055 Run `npm run typecheck`, `npm run lint` and `npm run test`; fix every error.
- [ ] T056 Check SC-003: create 200 temporary products (T026's helper), run a Lighthouse mobile audit (default simulated 4G, mid-range phone) of `/en/shop` three times, then delete them and audit the 24-product baseline three times. Record the median LCP and total blocking time of each in the PR; the 200-product page must be within 10% of the baseline.
- [X] T057 Run the full `npm run test:e2e` (production build; the database must be running and migrated). Fix failures, then stop any server left on port 3000.
- [ ] T058 Walk through quickstart.md scenarios 1–19 by hand in `/en` and `/ar` at 360 px and 1280 px, with JavaScript on and off. Note anything off in the PR description.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (T001–T003)**: start immediately; T002 depends on T001; T003 on T002.
- **Foundational (T004–T011)**: depends on Setup. T004, T006, T007 and T010 can run in parallel. T008 depends on T005 and T006; T009 on T008; T011 on T008 and T010.
- **US1 (T012–T025)** and **US2 (T026–T036)**: both depend on Foundational. They touch the same files (`shop-page.ts`, `shop-view.tsx`, the listing pages), so do US1 then US2, or split the work carefully.
- **US3 (T037–T041)**: depends only on Setup and T004 (card photos). It doesn't touch listing files and can run in parallel with US1/US2.
- **US4 (T042–T051)**: depends on Setup and T004/T005 (card reads use `isHover`). It doesn't touch listing or gallery files and can run in parallel with US1–US3.
- **Polish (T052–T058)**: after the stories you ship.

### Shared files (do these in sequence)

- `src/lib/catalog/shop-page.ts`: T008 → T019 → T029
- `src/components/catalog/shop-view.tsx`: T011 → T023 → T034
- `src/app/[locale]/occasions/[occasionSlug]/page.tsx`: T009 → T023 → T024 → T030 → T034
- Shop pages: T008 → T024 → T030
- `src/lib/catalog/queries.ts`: T005 → T017
- T027's popularity check depends on T018
- `messages/*.json`: T020, T031, T038 and T049 each add a separate namespace. Run them in sequence to avoid edit conflicts.
- `playwright.config.ts`: T027 → T044

### Within each story

The unit tests for pure modules (T012–T013, T042–T043) can be written before or alongside their
module. Run them, see them fail, then implement. The e2e specs need the UI and come last in each
story's run task.

---

## Parallel Examples

```text
# Foundational
T004 localize.ts card photos      | T006 pagination.ts | T007 pagination tests | T010 results bar

# US1 start
T012 shop-sort tests | T013 shop-query tests | T014 shop-sort e2e | T015 shop-sort.ts

# Across stories, once Foundational is done
Developer A: US1 → US2 (listing files)
Developer B: US3 (product-gallery.tsx)
Developer C: US4 (photo-roles.ts, product-input.ts, product-store.ts, photo-manager.tsx)

# US4 start
T042 photo-roles tests | T043 product-input tests | T045 photo-roles.ts
```

---

## Implementation Strategy

### MVP first (User Story 1)

1. Setup (T001–T003) and Foundational (T004–T011): nothing visible changes, and occasion pages
   now render per request.
2. US1 (T012–T025): sorting everywhere. **Stop and validate** with quickstart scenarios 1–5 and
   10.

### Incremental delivery

1. US2: pagination (quickstart 6–9). Sorting and pagination together are the listing release.
2. US3: the swipe gallery (quickstart 11–13).
3. US4: main and hover photos (quickstart 14–19).
4. Polish: CLAUDE.md, the style guide, the full suite, a manual pass in both locales.

---

## Notes

- Commit after each task or logical group with Conventional Commits (`feat:`, `test:`,
  `refactor:`, `docs:`).
- The migration's hand-written SQL (T002) must stay in the migration file. Don't move the partial
  index into `schema.prisma`, which can't express it.
- The popularity counts must never reach a Client Component or the HTML (T017).
- Don't add a `loading.tsx` to any listing route, and don't make occasion pages static again
  (research R10).

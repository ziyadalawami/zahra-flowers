# Research: Product Extras (Photo Gallery, Main and Hover Photos, Sorting, Pagination)

**Feature**: `010-product-extras` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

Each decision lists what was chosen, why, and what was rejected. Spec references are to
`specs/010-product-extras/spec.md` unless another feature is named. Code references describe the
state of `main` at `dc0b347`.

---

## R1. Where the main and hover photos are stored

**Decision**:
- **Main photo** = the photo at `position = 1` (clarification Q3). No new column.
- **Hover photo** = a new `product_images.is_hover boolean NOT NULL DEFAULT false` column, with:
  - a partial unique index `product_images_one_hover ON product_images (product_id) WHERE is_hover`
    (at most one hover per product), and
  - `CHECK (NOT (is_hover AND position = 1))` (the main photo is never the hover).

  Both are added by hand in the migration, like 009's `saved_addresses_one_default`.
- The migration backfills `UPDATE product_images SET is_hover = true WHERE position = 2`, so every
  existing product keeps its current card (FR-027, SC-006).
- "Exactly one hover" (products always have at least 2 photos) is kept by the single write path,
  the admin save (R2), and by the seed. Reads tolerate a missing hover: the card shows no hover
  photo, as it does today for a one-photo product.

**Rationale**:
- Every reader of "the main photo" already takes the first photo by position: the product card
  (`localizeProductCard`), cart, checkout and order lines (`take: 1`), the admin product table,
  and link previews (`images[0]`). Keeping main = first means none of them change.
- The admin save deletes and re-creates all of a product's image rows in one transaction
  (`replaceChildren` in `product-store.ts`). A flag on the row is written in that same
  `createMany`. A foreign key from `products` to an image id would point at a row that every save
  deletes.
- The database guarantees "at most one" and "never the main". The pure rules in R2 decide the
  rest.

**Alternatives considered**:
- *`products.hover_image_id` (FK)*: breaks on every save (image rows are re-created), and needs
  `ON DELETE SET NULL` plus a second update after the insert.
- *`products.hover_position int`*: no database check can tie it to an existing photo. It also
  shifts silently when photos are reordered.
- *Separate `main` flag*: rejected by clarification Q3. Main and first position would be two
  facts that could disagree.

---

## R2. Turning the form into an ordered photo list with roles

**Decision**: One pure function, `arrangePhotos`, in `src/lib/admin/photo-roles.ts`, used by
`productInputSchema`'s `photos` transform. Unit tests cover it. Its input is the submitted rows in
form order, with `remove` and typed `position`, plus the `mainPhoto` and `hoverPhoto` radio values.
Each radio value is the row index of the submitted `photos[n]`. It works in this order:

1. Drop removed rows (as today).
2. Sort by typed position, stable (as today; only the no-JavaScript form sends positions).
3. **Main**: if `mainPhoto` names a kept row, move it to the front; the others keep their
   relative order (FR-021). If it is missing, invalid or removed, the first row stays main
   (FR-024).
4. **Hover**: if `hoverPhoto` names a kept row that is not the main photo, mark it. Otherwise,
   mark the first row after the main photo (FR-023, FR-024). That covers a removed hover, a hover
   chosen as main, a missing value, and both radios on the same photo.

The output is the list in final order with `isHover` on exactly one row, never the first. The
store writes `position = index + 1` and `isHover` as given. Radio values are parsed with Zod
(`/^\d{1,2}$/`, Latin or Arabic-Indic digits, like typed positions); anything else counts as
missing.

**Rationale**:
- Following FR-023 (as reworded during planning), an unusual combination is resolved, never
  refused. The admin never loses an upload or typed alt text because of a role choice.
- One function serves both the JavaScript form and the no-JavaScript form (FR-026), and the
  browser runs the same rules to preview the result (R3).
- Row indexes, not image ids, identify the choice, because new uploads have no image id until
  saved and are identified by `fileId`.

**Alternatives considered**:
- *Refuse "main = hover" with an error (the first draft of FR-023)*: it contradicted FR-024, and
  without JavaScript the admin would have to fix a radio they cannot see change. The spec was
  reworded.
- *Per-row checkboxes `photos[n].hover`*: allow several to be ticked, so they need an error
  case. A radio group is one choice by construction.

---

## R3. The admin photo manager

**Decision**: Extend `photo-manager.tsx`; there is no new component library.
- **Roles on each card**: two native radio groups, rendered the same with and without JavaScript
  (R2). "Main photo" uses `name="mainPhoto"` and "Hover photo" uses `name="hoverPhoto"`, each with
  `value={index}` and translated labels naming the photo number (for example "Use photo 3 as the
  main photo"). Each card shows a "Main" or "Hover" badge for its current role. Today's badges are
  fixed to indexes 0 and 1.
- **With JavaScript**:
  - Choosing a main radio moves that card to the front at once, and focus stays on its radio.
  - Removing, reordering or choosing roles re-runs the browser copy of the R2 rules
    (`resolveHoverIndex`), so the hover badge moves before saving (FR-024).
  - A polite announcement says when the hover moved ("Photo 2 is now the hover photo").
- **Without JavaScript**: the radios appear beside the existing typed positions and Remove boxes
  in the `<noscript>` layout. The server applies R2. No main radio starts checked (unless the
  form echoes a choice), so typed positions alone still decide the order until the admin picks a
  main photo.
- **Several files at once** (FR-025): the file input already has `multiple`, and `addFiles`
  already uploads files one after another with their own lines. The change is a cap:
  `free = MAX_PRODUCT_IMAGES − kept photos − uploads in progress`. Only the first `free` files are
  processed. The rest get one summary line: "2 photos were not added: a product can have at most
  8."
- The edit page loads `isHover` with each photo (`AdminProductPhoto.isHover`) so the hover radio
  starts on the stored hover.

**Rationale**: Native radios work before hydration and need no second implementation, as in 009
(the address picker) and 008 (R16). Moving the main photo to the front makes the order the admin
sees the same as the order customers get (clarification Q3).

**Alternatives considered**:
- *"Make main" buttons (JavaScript only) plus radios in `<noscript>`*: two code paths for one
  choice.
- *Drag-and-drop reordering*: out of scope (spec Assumptions). The move buttons stay.
- *Radix `RadioGroup`*: renders buttons that do nothing before hydration (see Complexity
  Tracking).

---

## R4. Swiping in the product gallery

**Decision**: Rebuild `product-gallery.tsx` around a **native CSS scroll-snap strip** and enhance
it with JavaScript:
- **Server HTML**:
  - The large photo area is a horizontal scroller (`overflow-x: auto`, `snap-x snap-mandatory`,
    `overscroll-behavior-x: contain`, scrollbar hidden). It holds one full-width `<figure>` per
    photo, each with `id="photo-{n}"` and `snap-center`.
  - The scroller is focusable (`tabIndex=0`, labelled "Product photos"), so the arrow keys scroll
    it natively and axe's `scrollable-region-focusable` rule passes.
  - Thumbnails are links to `#photo-{n}`. Without JavaScript, a tap scrolls the strip to that
    photo (FR-018).
- **Swipe** (FR-016): the browser handles it. Horizontal swipes snap one photo at a time and stop
  at both ends (no loop). Vertical swipes scroll the page. In `dir="rtl"` the strip runs right to
  left, so the direction is mirrored with no code.
- **With JavaScript** (FR-017):
  - An `IntersectionObserver` (root: the strip, threshold 0.6) tracks the current photo. That
    works the same in both directions, whereas `scrollLeft` is negative in RTL.
  - Thumbnail clicks call `preventDefault()` and scroll the strip with `scrollTo`, so the page
    itself doesn't jump to the anchor. The scroll is smooth unless `prefers-reduced-motion`.
  - Previous/next buttons with translated labels (icons flipped with `rtl:-scale-x-100`) are
    disabled at the ends.
  - The current thumbnail gets `aria-current="true"`.
  - The existing `role="status"` line announces "Photo 2 of 5" after a change made by the
    visitor.
  - The arrow keys are the scroller's own, so ArrowLeft goes to the next photo in RTL without
    custom handling.
- With one photo there are no thumbnails, buttons or snap (US3-7).

**Rationale**:
- It is the only approach where swiping, stopping at the ends, vertical scrolling, RTL and the
  no-JavaScript fallback all come from the browser. That leaves very little gallery code to get
  wrong.
- Without JavaScript, every photo is in the HTML and can be reached by swiping or by the
  thumbnail links (FR-018).
- No new dependency (constitution "Tech stack").

**Alternatives considered**:
- *Embla (already used by the hero slider)*: the slides sit in an `overflow: hidden` track that
  only moves with JavaScript, so without it only the first photo can be seen (fails FR-018). It
  also needs its own `direction: "rtl"` handling.
- *Custom pointer and touch handlers*: re-implement momentum, snapping and scroll-axis locking
  that the browser already does well.
- *Thumbnails as buttons (today)*: they do nothing before hydration.

---

## R5. Loading only what is shown

**Decision** (FR-019):
- The first photo keeps `loading="eager"` and `fetchPriority="high"` (it is the page's largest
  image).
- The other slides use `next/image`'s default `loading="lazy"`. Native lazy loading also works
  inside a horizontal scroller: the browser loads a slide as it comes within its margin of the
  strip's viewport.
- Thumbnails stay lazy at `sizes="80px"`.
- Each slide keeps `sizes="(min-width: 1024px) 50vw, 100vw"` and a muted background, so a slow
  or broken photo keeps its 4:5 box (spec edge case "Broken photo").

**Rationale**: Browsers already do this well; adding an observer would only repeat it.

**Alternatives considered**: *Rendering only the current slide*: it would break the no-JavaScript
fallback and native swiping.

---

## R6. The sort value in the address

**Decision**:
- A new query parameter: `sort`, with the values `price-asc`, `price-desc`, `newest` and
  `popular`. "Recommended" is the default and has **no** value: it is written as no `sort`
  parameter.
- `ShopQuery` gains a `sort: ShopSort` field (`"recommended" | "price-asc" | "price-desc" |
  "newest" | "popular"`). `parseShopQuery` reads it: an unknown value, or `recommended` spelled
  out, becomes `recommended` (FR-005). `toSearchParams` writes it after `max`, and only when it is
  not the default.
- `isActive` and `countActive` **ignore** the sort, so it does not count as a filter: it shows no
  chip, doesn't change the "Filters" badge, and doesn't trigger the "no results" wording.

**Rationale**:
- Every link builder in the shop goes through `toQueryString(query)`: filter forms, the phone
  sheet, chips, category links. So they all keep the sort with no extra code (FR-011).
- Putting it in `ShopQuery` keeps one parser (005 R2), shared by the server and the phone sheet.
- Short, readable values are easy to share.

**Alternatives considered**:
- *`sort=price&dir=asc`*: two parameters for one choice, and invalid combinations to handle.
- *Keeping the sort out of `ShopQuery`*: every builder would have to pass it along by hand.

---

## R7. Sorting and paging in memory

**Decision**: Keep 005's model. The cached catalog read (`getShopCatalog`, 5 minutes, tag
`catalog`) gives a whole scope's products. The request then filters (`matchesShopQuery`), sorts
and slices them in memory. Two new pure modules hold the logic:
- `src/lib/catalog/shop-sort.ts`: `sortListing(items, sort, popularity)`. Its comparators:
  - `price-asc` and `price-desc`: by `priceMinor`.
  - `newest`: by `createdAtMs`, descending.
  - `popular`: by units, descending; products with no sales count as 0.
  - Ties always fall back to `position` ascending, which is unique (spec edge case "Equal values").
  - `recommended` is `position` ascending.
- `src/lib/catalog/pagination.ts`: `paginate(total, requestedPage, pageSize)` returns `{ page,
  pageCount, start, end, outOfRange }`, and `pageItems(page, pageCount)` returns the page numbers
  and gaps to show (R9). `LISTING_PAGE_SIZE = 24`.
- The cached row gains `createdAtMs: number` (epoch milliseconds). `unstable_cache` stores JSON,
  so it can't carry a `Date` (005 note in `queries.ts`).

**Rationale**:
- The store has tens of products, hundreds at most: sorting a few hundred rows in memory takes
  microseconds. It also leaves one cached read per scope instead of one per combination of
  filter, sort and page.
- Unique positions make every sort a total order, so paging is stable (SC-002).
- Pure functions can be unit-tested without a database (constitution IV).

**Alternatives considered**:
- *A database query per request (`ORDER BY … LIMIT 24 OFFSET n`)*: the search uses
  `normalizeSearchText` (Arabic letter forms, diacritics), which SQL can't match without an extra
  column and index. It would also add a database round trip to every shop visit.
- *Cursor pagination*: page numbers are part of FR-009.

---

## R8. "Most popular"

**Decision**:
- A cached read, `getPopularity()` in `queries.ts`. It runs `prisma.orderItem.groupBy({ by:
  ["productId"], where: { productId: { not: null }, order: { status: { not: "CANCELLED" },
  placedAt: { gte: since } } }, _sum: { quantity: true } })`, where `since` is now minus 90 days.
- It returns a plain `Record<productId, units>`, wrapped in `unstable_cache` with `revalidate:
  3600` and tag `popularity`.
- It is loaded only when `sort === "popular"`, so other sorts never pay for it.
- The 90-day window is measured from when the cache is filled. That's precise enough, since the
  ranking may lag by up to an hour (FR-004).
- The two Server Actions that change what counts, placing an order
  (`src/app/[locale]/checkout/actions.ts`) and changing an order's status
  (`src/app/[locale]/admin/orders/actions.ts`), also call `updateTag("popularity")` after a
  successful write. The ranking is then usually fresh at once, and the hour is only a ceiling.
  This also lets the e2e test refresh the ranking without waiting an hour.

**Rationale**:
- This is the definition from clarification Q1: units, non-cancelled orders, 90 days.
  `orders(placed_at)` and `order_items(product_id)` are already indexed.
- Caching for an hour keeps the cost to about one aggregate query an hour.
- Lines whose product was deleted have a null `productId`, so they drop out naturally.
- The counts never leave the server. Only the order of the list shows anything (spec edge case
  "Popularity is private").

**Alternatives considered**:
- *A `units_sold` column updated when orders are placed or cancelled*: it would need to be kept
  in step with every status change, and the 90-day window would need a scheduled job.
- *A database view*: it can't be cached across requests any better than `unstable_cache`, and
  Prisma reads views only in preview mode.

---

## R9. Page links

**Decision**:
- A new query parameter `page` (a whole number of 2 or more; page 1 is written as no parameter).
  It is parsed by `parseListingPage`, which accepts 1–4 Latin or Arabic-Indic digits (so at most
  9999); anything else is page 1. It is **not** part of `ShopQuery`. Because of that, every link built from a query
  (filters, sort, chips, category links) leaves out `page` and returns to page 1 (FR-011).
- A page above the last one **redirects** (307) to the last page with the same query. A missing
  or invalid value is page 1, with no redirect (FR-010).
- `ListingPagination` (server component):
  - It is a `<nav>` labelled "Pages", with previous and next links (`rel="prev"`/`"next"`,
    chevrons flipped in RTL), the first and last page, and the pages one either side of the
    current one, with gaps shown as "…" (`pageItems`).
  - The current page is a `<span aria-current="page">`.
  - Numbers are formatted with the locale formatter and `numberingSystem: "latn"`: Western digits
    in both languages, the site's existing choice (004 research R3: prices, the footer year, the
    hero counter). Every link
    shows `PendingLinkIndicator`.
  - On phones, previous and next sit on their own row above the numbers; from `sm` up everything
    is on one row. Every target is at least 44 px.
- Links end in `#results`, the id of the results region.
  - Without JavaScript, the browser jumps to the list's top.
  - With JavaScript, next-intl's `Link` (a Next.js `Link`) scrolls to the hash after navigating
    (FR-012).
  - The range summary ("Showing 25–48 of 60") is a `role="status"` element that stays mounted
    across client navigations, so screen readers hear the new range.
- The phone sheet keeps counting all matches (FR-013), because it counts `facets`, not the page.

**Rationale**:
- Plain links work without JavaScript, can be shared, and keep the footer reachable (spec
  Assumptions).
- The redirect keeps the address and the content in agreement.
- The admin's `PaginationLinks` (008) has only previous and next and is typed to
  `/admin/orders`, so the shop gets its own component. It reuses the same link style and the
  `PendingLinkIndicator`.

**Alternatives considered**:
- *Showing an empty page past the end*: the address would point at nothing.
- *Silently rendering the last page under the wrong number*: the page links would disagree with
  the address.
- *Moving focus to the heading after paging*: focus would jump on every load. The hash scroll and
  the live summary are enough, and they match what happens without JavaScript.

---

## R10. Occasion pages

**Decision**:
- `/occasions/{slug}` becomes dynamic, like `/shop`: it drops `revalidate = 300` and
  `generateStaticParams`, and reads `searchParams`.
- Its products come from the **same cached catalog** as the shop: `getShopCatalog(null)` filtered
  to `occasionSlugs.includes(slug)`. The page then sorts and slices like the shop.
- The occasion itself comes from the cached `getShopOccasions()` list, not an uncached
  `findUnique`.
- An unknown slug still calls `notFound()` before anything renders, and the route still has no
  `loading.tsx`, so the status stays 404 (004 R15).
- `getProductsByOccasion` is removed (no other callers).

**Rationale**:
- Sort and page come from the address, and the page must work without JavaScript, so it can't be
  prerendered once per occasion.
- Reusing the shop's cached rows makes an occasion visit as cheap as a shop visit. That meets
  the spec's "must still load as quickly as the shop" with no new cache.

**Alternatives considered**:
- *Keeping the page prerendered and sorting in the browser*: fails without JavaScript, and the
  address wouldn't carry the sort.
- *A per-occasion cache entry*: duplicates rows the shop cache already holds.

---

## R11. Which links keep what

**Decision**: one rule set, applied through `toQueryString` (R6) and `page` being separate (R9):

| Action | Search and filters | Sort | Page |
|---|---|---|---|
| Change a filter (desktop, phone sheet, no-JS Apply) | new values | kept | reset to 1 |
| Remove a chip / "Clear all" | chip removed / all cleared | kept | reset to 1 |
| Category link | kept | kept | reset to 1 |
| Change the sort | kept | new value | reset to 1 |
| Page link | kept | kept | new page |
| Language switch | kept | kept | kept (it copies every query value) |
| Header search (new search) | new `q`, no filters (005 FR-011) | reset | reset |
| Back / forward | the address decides | | |

Code changes:
- `ShopFilters` sends the sort as a hidden `sort` field (no-JS submit), and `queryFrom` copies it
  (JavaScript path).
- "Clear all" links to `basePath + toQueryString({ ...EMPTY_QUERY, sort })`.
- The header search is unchanged.

**Rationale**: The filters and the sort answer different questions ("what" and "in which
order"), so clearing one shouldn't clear the other. A new search from the header starts fresh,
as 005 decided.

---

## R12. The sort control

**Decision**: `ListingSort`, a client component:
- It is a GET `<form>` to the current listing path, containing:
  - a **native `<select name="sort">`** styled with theme tokens (label "Sort by", five translated
    options);
  - hidden fields carrying the current query's `q`, `occasion`, `color`, `min` and `max`;
  - an "Apply" button that is hidden after hydration.
- After hydration, `onChange` builds the next address with `toQueryString({ ...query, sort })`
  and pushes it inside the shared shop transition (`useShopTransition`), so the results dim and
  show the progress bar (FR-007).
- It sits on the results' header row, beside the range summary. On phones it sits on its own row
  under the "Filters" button.
- On occasion pages, the results are wrapped in `ShopResultsShell` so the sort control and the
  page links share its pending state.

**Rationale**:
- A native select works without JavaScript, uses each platform's own picker on phones (the best
  touch experience), and is fully keyboard- and screen-reader-accessible.
- It follows the shop filters' pattern of a real form, enhanced after hydration (005 R5).

**Alternatives considered**:
- *shadcn/Radix `Select`*: a button that only works after hydration (see Complexity Tracking).
- *Sort links (one per option)*: five links take too much room on a phone and read like
  navigation, not a choice.

---

## R13. Search engines

**Decision**: `generateMetadata` on the shop, category and occasion pages treats a view as
`noIndexFollow` with a canonical link to the plain path when `isActive(query) || query.sort !==
"recommended" || page > 1` (FR-014). This extends 005's rule for filtered views. Occasion pages
pass the canonical `/occasions/{slug}`.

**Rationale**: Every product stays reachable for crawlers (`follow`), and sort or page variants
don't compete with the plain page. Products past the first page are still found through the
followed page links.

**Alternatives considered**: *Indexing page 2 and later with self-canonicals*: worth it for
catalogs of thousands. Here it would only add near-duplicate pages.

---

## R14. Testing

**Decision**:
- **Unit (Vitest)**:
  - `shop-sort.test.ts`: every sort, ties, missing popularity, stability.
  - `pagination.test.ts`: `paginate` edges (0 items, an exact multiple, out of range) and
    `pageItems` gaps.
  - `photo-roles.test.ts`: R2 rules, including removed main, removed hover, main = hover, invalid
    radio values, typed positions with main.
  - `shop-query.test.ts` extended: `sort` parsing, the canonical order, `isActive` ignoring the
    sort.
  - `parseListingPage` cases.
  - `product-input.test.ts` extended: `mainPhoto`/`hoverPhoto` fields.
  - A localize test that the card's hover photo is the `isHover` row, not the second one.
- **E2E (Playwright)**:
  - `shop-sort.spec.ts` (default project): each option on `/shop`, a category, a search and an
    occasion page, in both languages; sort kept by the language switch and filters; no-JS submit.
  - `shop-pagination.spec.ts` (**`catalog-mutating`** project): it creates temporary products,
    because the 14 sample products fit on one page. It checks:
    - the page links, the summary and the redirect past the last page;
    - page reset on a filter or sort change;
    - no duplicates across pages;
    - `noindex` on page 2;
    - no-JS links.

    The "most popular" checks also live here, because they insert temporary orders. Orders are
    inserted by SQL, then one is cancelled through the admin panel. That checks the CANCELLED rule
    and expires the `popularity` cache (R8) before the ranking is read.
  - `product-gallery.spec.ts` (default project): touch swipe (Playwright's touch-enabled
    context), buttons, thumbnails, arrow keys, RTL direction, no-JS reachability, one-photo
    product.
  - `admin-photos.spec.ts` (`catalog-mutating`): main and hover choice with and without
    JavaScript, the hover moving on remove or when it becomes main, multi-file upload with the
    limit, the shop card showing the chosen hover.
  - Axe in both locales on the shop with the sort and pages, on the gallery and on the admin form.

**Rationale**: The pure rules carry the logic (constitution IV); the e2e specs prove the
behaviour without JavaScript and in RTL, which unit tests can't.

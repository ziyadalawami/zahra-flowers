# Data Model: Product Extras

**Feature**: `010-product-extras` | **Date**: 2026-11-20 | **Research**: [research.md](./research.md)

One schema change (the hover flag). Everything else is derived data or view types.

## 1. Schema change

### `ProductImage` (table `product_images`), changed

| Field | Type | Notes |
|---|---|---|
| `isHover` (`is_hover`) | `Boolean @default(false)` | **New.** The card's hover ("view from above") photo (R1). |

Existing fields are unchanged. `position` (1-based, `@@unique([productId, position])`) still gives
the gallery order, and **position 1 is the main photo**.

**Constraints**, added by hand to the migration SQL:

```sql
ALTER TABLE product_images ADD COLUMN is_hover boolean NOT NULL DEFAULT false;
UPDATE product_images SET is_hover = true WHERE position = 2;          -- FR-027 backfill
ALTER TABLE product_images
  ADD CONSTRAINT product_images_hover_not_main CHECK (NOT (is_hover AND position = 1));
CREATE UNIQUE INDEX product_images_one_hover ON product_images (product_id) WHERE is_hover;
```

Prisma can't express the partial index. Record it in a `///` comment on the model, as 009 does
for `saved_addresses_one_default`.

**Migration**: `prisma/migrations/<timestamp>_product_photo_roles/`.

### Invariants

| # | Rule | Enforced by |
|---|---|---|
| I1 | A product has 2–8 photos with positions 1..n | existing input schema (`MIN/MAX_PRODUCT_IMAGES`) and seed schema |
| I2 | The main photo is the photo at position 1 | convention: every reader takes the first photo by position (unchanged) |
| I3 | At most one hover photo per product | partial unique index `product_images_one_hover` |
| I4 | The hover photo is never the main photo | `CHECK product_images_hover_not_main` |
| I5 | Every product has exactly one hover photo | `arrangePhotos` (the only admin write path), the seed (`isHover: index === 1`), the backfill |

Reads tolerate I5 being broken (for example a row edited by hand in psql): no hover photo means
the card never switches.

### Seed

`prisma/seed.ts` creates sample images with `isHover: index === 1`. The seed data files are
unchanged: their second photo is the view from above (constitution VII). The seed is still
create-only.

## 2. Derived data (not stored)

### Product popularity (R8)

```ts
/** Units ordered per product in non-cancelled orders placed in the last 90 days. */
type Popularity = Record<string /* productId */, number>;
```

- Source: `order_items` joined to `orders`, where `status <> 'CANCELLED'`, `placed_at >= now() -
  90 days` and `product_id IS NOT NULL`, summing `quantity`.
- Cached for 1 hour (`unstable_cache`, tag `popularity`), and expired early by placing an order and by an admin status change (research R8). Never sent to the browser.
- Constant: `POPULARITY_WINDOW_DAYS = 90` (in `shop-sort.ts`).

### Shop catalog row, extended

`ShopCatalogRow` in `queries.ts` gains:

| Field | Type | Notes |
|---|---|---|
| `createdAtMs` | `number` | `createdAt.getTime()`; a number because the cache stores JSON (R7) |
| `images[].isHover` | `boolean` | the card picks the main and hover photos with it |

The image filter for card reads changes from `position <= 2` to `position = 1 OR is_hover` in
`loadShopCatalog`, `getFeaturedProducts` and `getProducts`.

## 3. View and logic types

### Sorting (`src/lib/catalog/shop-sort.ts`, pure)

```ts
export const SHOP_SORTS = ["recommended", "price-asc", "price-desc", "newest", "popular"] as const;
export type ShopSort = (typeof SHOP_SORTS)[number];
export const DEFAULT_SORT: ShopSort = "recommended";
export function isShopSort(value: string): value is ShopSort;

/** What sorting needs to know about one product. */
export type SortFacts = { id: string; position: number; priceMinor: number; createdAtMs: number };

/** A new array in the chosen order; ties always fall back to `position` ascending. */
export function sortListing<T extends SortFacts>(
  items: readonly T[], sort: ShopSort, popularity: Popularity | null,
): T[];
```

| Sort | Primary key | Tie-break |
|---|---|---|
| `recommended` | `position` ↑ | (unique) |
| `price-asc` | `priceMinor` ↑ | `position` ↑ |
| `price-desc` | `priceMinor` ↓ | `position` ↑ |
| `newest` | `createdAtMs` ↓ | `position` ↑ |
| `popular` | `popularity[id] ?? 0` ↓ | `position` ↑ |

### Shop query, extended (`src/lib/catalog/shop-query.ts`)

- `ShopQuery` gains `sort: ShopSort`. `EMPTY_QUERY.sort = "recommended"`.
- `parseShopQuery` reads `sort` (unknown → `recommended`).
- `toSearchParams` writes the query in this order: `q`, `occasion…`, `color…`, `min`, `max`,
  `sort`. `sort` is written only when it isn't the default.
- `isActive` / `countActive` do not change; they don't look at `sort`.
- New: `isIndexableView(query, page) = !isActive(query) && query.sort === DEFAULT_SORT && page === 1`.

### Pagination (`src/lib/catalog/pagination.ts`, pure)

```ts
export const LISTING_PAGE_SIZE = 24;
export const MAX_PAGE_PARAM = 9999;

/** `page` from the address: 1–4 digits (Latin or Arabic-Indic), ≥ 1; anything else is 1. */
export function parseListingPage(params: SearchParamsInput): number;

export type PageWindow = {
  page: number;        // the page to show, clamped to 1..pageCount
  pageCount: number;   // ≥ 1 (an empty list has one, empty, page)
  start: number;       // 0-based slice start
  end: number;         // exclusive slice end
  total: number;
  outOfRange: boolean; // requested > pageCount → the page redirects to `page`
};
export function paginate(total: number, requested: number, pageSize?: number): PageWindow;

/** Page numbers and gaps to show: first, last, current ± 1. */
export type PageItem = { kind: "page"; page: number } | { kind: "gap"; key: string };
export function pageItems(page: number, pageCount: number): PageItem[];
```

Examples: `pageItems(1, 1) = []` (nothing is rendered). `pageItems(5, 10) = 1 … 4 5 6 … 10`. A gap is
used only for two or more hidden pages: a single hidden page is shown as its number, so the result is
`1 2 3`, never `1 … 3`.

### Listing loader (`src/lib/catalog/shop-page.ts`, server-only)

`loadShopPage` becomes `loadListing(locale, scope, searchParams)`:

```ts
type ListingScope =
  | { kind: "shop"; categorySlug: string | null }
  | { kind: "occasion"; occasionSlug: OccasionSlug };

type ListingData = {
  query: ShopQuery;
  facets: ProductFacets[];       // whole scope, unfiltered (phone sheet count, FR-013)
  products: ProductCardView[];   // this page only, sorted
  window: PageWindow;            // total = all matches
  currency: string;
};
```

The steps:
1. Read the cached catalog. Occasion scope uses `getShopCatalog(null)`, kept to products whose
   `occasionSlugs` include the slug.
2. Filter with `matchesShopQuery`. An occasion page has no filter controls, but any `q`,
   `occasion`, `color`, `min` or `max` in its address is ignored there: the occasion loader parses
   only `sort` and `page`.
3. Sort with `sortListing`, loading popularity only for `popular`.
4. Run `paginate` and slice, then `localizeProductCard`.

The page calls `redirect` when `window.outOfRange`.

### Card photos (`src/lib/catalog/localize.ts`)

`BilingualImage` gains an optional `isHover?: boolean`. `localizeProductCard` takes:
- `mainImage` = the first image in position order (unchanged);
- `hoverImage` = the image with `isHover`, otherwise `null`. It is no longer "the second image".

`ProductDetailView.images` is unchanged: every photo in position order, main first.

### Admin photo input (`src/lib/admin/product-input.ts`, `src/lib/admin/photo-roles.ts`)

New form fields: `mainPhoto` and `hoverPhoto`, each a row index as text (radio values).

```ts
/** Pure (R2). `rows` are kept rows in typed-position order, each with its submitted index. */
export function arrangePhotos<T extends { submittedIndex: number }>(
  rows: readonly T[], mainIndex: number | null, hoverIndex: number | null,
): { photos: T[]; hoverAt: number };   // photos[0] is main; hoverAt ≥ 1

/** The browser's copy of the hover fallback, for the live preview (R3). */
export function resolveHoverIndex(count: number, hoverIndex: number | null): number;
```

`ProductInput.photos` items gain `isHover: boolean`, true on exactly one item, never the first.
`imageRows` in `product-store.ts` copies it into each `ImageRow`.

`AdminProductPhoto` gains `isHover: boolean`, and the edit page passes it to `PhotoManager`
(`PhotoItemInput.isHover`).

## 4. State transitions

None. Photos have no lifecycle beyond 008's upload → attach → sweep. Roles change only when an
admin saves the product, which is version-guarded as before (008 R9).

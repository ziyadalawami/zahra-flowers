# Quickstart: Validating Product Extras

**Feature**: `010-product-extras` | Details: [data-model.md](./data-model.md),
[contracts/routes.md](./contracts/routes.md), [contracts/ui-product-extras.md](./contracts/ui-product-extras.md)

## Setup

```bash
docker compose up -d db
npm run db:migrate        # applies <timestamp>_product_photo_roles (backfills the hover flag)
npm run db:seed           # unchanged; new sample images get isHover on photo 2
npm run dev               # or: npm run build && npm run start
```

Check the backfill in psql. Each query should return 0 rows:

```sql
SELECT product_id FROM product_images GROUP BY product_id HAVING count(*) FILTER (WHERE is_hover) <> 1;
SELECT id FROM product_images WHERE is_hover AND position <> 2;   -- before any admin edit
```

The 14 sample products fit on one page. To see pagination by hand, add products in the admin
panel until there are more than 24. The e2e spec creates its own temporary products. Reset the catalog
afterwards as described in `specs/008-admin-panel/quickstart.md`.

## Scenarios

| # | Do | Expect | Spec |
|---|---|---|---|
| 1 | `/en/shop` | "Recommended" is selected; same order as before this feature | US1-1 |
| 2 | Choose each sort | Prices go up / down; newest first; most popular first, unsold products afterwards in store order | US1-2..5 |
| 3 | `/en/shop?color=pink`, then choose "Price: high to low" | The same products, reordered; the color chip stays; the address has `color=pink&sort=price-desc` | US1-6, FR-006 |
| 4 | Switch to Arabic | Same sort and page; select and labels in Arabic, page numbers in Western digits, as everywhere on the site | US1-7, US2-6 |
| 5 | `/en/shop?sort=nonsense` | Default order, no error | US1-9 |
| 6 | With more than 24 products: page 2 | "Showing 25–48 of N"; no product from page 1; view starts at the results; `noindex, follow` and canonical `/en/shop` in the head | US2-1, FR-014 |
| 7 | On page 2, change a filter or the sort | Back on page 1 (`page` gone from the address) | US2-3 |
| 8 | `/en/shop?page=999` | 307 to the last page; `?page=abc` shows page 1 | US2-4 |
| 9 | Phone width, open "Filters", tick a color | "Show N products" counts every match, not 24 | US2-8 |
| 10 | `/en/occasions/wedding?sort=price-asc` | Sorted occasion products; unknown occasion is still 404 | FR-001, R10 |
| 11 | Product page on a phone (touch emulation), swipe left; in Arabic swipe right | Next photo; stops at the last; thumbnail follows; "Photo 2 of N" announced | US3-1..3 |
| 12 | Desktop: focus the photo strip, press the arrow keys; click previous/next | Photo changes; buttons disabled at the ends | US3-4, FR-017 |
| 13 | JavaScript off: product page | Main photo first; thumbnails jump to each photo; strip scrolls sideways | US3-6, FR-018 |
| 14 | Admin: edit a product, choose photo 3 as main | Card moves to the front at once; save; the shop card and gallery start with it | US4-2 |
| 15 | Admin: choose photo 4 as hover, save; hover a shop card | Photo 4 opens over the card | US4-3 |
| 16 | Admin: choose the hover photo as main (or remove it) | The hover badge moves to the next photo before saving, announced | US4-4..6, FR-024 |
| 17 | Admin: select 10 files on a product with 2 photos | 6 upload; one line says 4 were not added | US4-1, FR-025 |
| 18 | Admin, JavaScript off: tick "main" on photo 2 and "hover" on the same photo, save | Photo 2 is main; photo 1 (now second) is hover | FR-023, FR-026 |
| 19 | A product untouched since before the migration | The card looks the same as before | FR-027, SC-006 |

## Automated checks

```bash
npm run typecheck
npm run lint
npm run test                                   # incl. shop-sort, pagination, photo-roles, shop-query
npx playwright test tests/e2e/shop-sort.spec.ts tests/e2e/product-gallery.spec.ts
npx playwright test --project=catalog-mutating # shop-pagination, admin-photos, and the existing ones
npm run test:e2e                               # everything, before merging
```

Stop any server left on port 3000 after the e2e run.

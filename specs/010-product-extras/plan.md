# Implementation Plan: Product Extras (Photo Gallery, Main and Hover Photos, Sorting, Pagination)

**Branch**: `010-product-extras` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/010-product-extras/spec.md`

## Summary

Four additions to the existing catalog:
- **Sorting** on the shop, category, search and occasion pages: Recommended (the default, the
  store's order), price low to high, price high to low, newest, most popular.
- **Pagination**: 24 products per page, numbered page links and a "Showing 25–48 of 60" summary.
- **A swipeable product gallery** that also works without JavaScript.
- **Main and hover photo choice** in the admin product form, plus several uploads at once.

Technical approach:
- **Photo roles** (R1–R3):
  - Main = position 1 (clarification Q3), so every existing reader stays correct.
  - Hover = a new `product_images.is_hover` flag, guarded by a partial unique index and a CHECK,
    and backfilled from position 2.
  - One pure `arrangePhotos` turns the form (with or without JavaScript) into the final order
    and hover. Unusual combinations are resolved, never refused.
  - The photo manager gets native radio groups, a live hover preview and a cap on multi-file
    uploads.
- **Gallery** (R4, R5): a native CSS scroll-snap strip with anchor thumbnails. The browser
  handles swiping, stopping at the ends, vertical scrolling, RTL and the no-JavaScript case.
  JavaScript adds previous/next buttons, smooth thumbnail scrolling, the current-photo highlight
  and announcements. Photos after the first load lazily.
- **Sorting and pagination** (R6–R13):
  - The address gains `sort` (part of `ShopQuery`, so every existing link builder keeps it) and
    `page` (kept separate, so every filter, sort or category change returns to page 1).
  - Each request filters, sorts and slices the same cached catalog read in memory.
  - "Most popular" comes from one aggregate over the last 90 days of non-cancelled order lines,
    cached for an hour.
  - Occasion pages become dynamic and reuse the shop's cached rows.
  - A page past the end redirects to the last page. Non-default views are `noindex, follow`.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: all existing:
- Next.js 16.4.6 (App Router, `unstable_cache`, `redirect`) and React 19.3.0
- next-intl 4 (`Link` with `hash`, `useFormatter`)
- Prisma 7.10 (`groupBy` with a relation filter)
- Zod 4, Tailwind CSS 4.3.3, shadcn/ui, lucide-react

The gallery uses browser scroll-snap and `IntersectionObserver`; Embla is not used for it (R4).
**No new runtime dependency.**

**Storage**: PostgreSQL 17 through Prisma. One migration, `product_photo_roles`
([data-model.md](./data-model.md) §1): the `is_hover` column, its backfill, a CHECK and a partial
unique index.

**Testing**:
- **Vitest**:
  - new `shop-sort`, `pagination` and `photo-roles` tests;
  - extended `shop-query`, `product-input`, `catalog-seed` (the seed sets the hover) and a
    card-localizing case.
- **Playwright**:
  - Default project: `shop-sort`, `product-gallery`.
  - `catalog-mutating` (temporary products and orders): `shop-pagination`, `admin-photos`, added
    to `CATALOG_MUTATING` in `playwright.config.ts`.
  - Axe runs in both locales.
  - The existing `shop`, `filters`, `search`, `occasions`, `product` and `admin-products` specs
    must still pass. Selectors that depended on the gallery's buttons or on result counts will
    need updating.

**Target Platform**: modern evergreen browsers (e2e on Chromium, with touch emulation for
swipes), phones from 360 px up, a Node server on Vercel.

**Project Type**: web application (one Next.js app).

**Performance Goals**:
- SC-003: a listing renders at most 24 cards, whatever the catalog size. Its server work is one
  cached catalog read plus filtering, sorting and slicing in memory (microseconds for hundreds of
  rows). The popularity read is one cached aggregate, refreshed at most hourly.
- The product page's first photo loads eagerly; the others load lazily (FR-019).

**Constraints**:
- Everything works without JavaScript: sort form, page links, gallery, admin radios.
- No `loading.tsx` in listing routes (004 R15).
- No `.bind()` on Server Actions.
- Logical (RTL-safe) classes only.
- Prices only through `Price`.
- Popularity numbers never reach the browser.
- The seed stays create-only.
- Read `node_modules/next/dist/docs/` before relying on `Link` hash scrolling, `redirect` from
  pages with `searchParams`, and `unstable_cache` (AGENTS.md).

**Scale/Scope**:
- Catalog of tens to a few hundred products; page size 24.
- Changed routes: `/shop`, `/shop/{category}`, `/occasions/{slug}` (now dynamic), the product
  page (gallery) and the admin product new/edit pages.
- 4 new components and 3 new pure modules. Changes to `shop-query.ts`, `shop-page.ts`,
  `queries.ts`, `localize.ts`, `product-input.ts`, `product-store.ts`, `photo-manager.tsx`,
  `product-gallery.tsx`, `shop-view.tsx`, `shop-filters.tsx`, `active-filters.tsx` and the seed.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | New text goes under `listing.*`, `product.gallery.*` and `admin.photos.*`, in both files (contracts/ui-product-extras.md). Page numbers and ranges use the locale-aware formatter. Swiping, arrow keys, chevrons and the page links are mirrored in Arabic: the gallery's direction comes from `dir`. Pages are axe-checked in both locales. | ✅ |
| II. Type safety & validation | No `any`. `sort` and `page` are parsed with pure parsers that never throw; unknown values fall back to defaults. `mainPhoto` and `hoverPhoto` are validated with Zod in `productInputSchema`, and the result is guaranteed by `arrangePhotos` plus database constraints. Sorting by price uses stored integer `priceMinor`; no client-sent value is trusted. | ✅ |
| III. Mobile-first UX | Phone layouts first (results bar, two-row page links, full-width swipe strip). Pending states come from the shared shop transition (sort) and `PendingLinkIndicator` (page links). The gallery has a native, instant swipe. Errors: none are new for customers (invalid values fall back), and admin role choices are resolved rather than refused. Every control is native, keyboard-usable and labelled in both languages. | ✅ |
| IV. Tested commerce logic | Sorting (including price order and ties), paging windows, popularity ranking and photo roles are pure functions with unit tests. Each is checked end to end in both locales and without JavaScript. | ✅ |
| V. Built only when needed | No 360° view, video, zoom or lightbox, drag-and-drop, infinite scroll, page-size choice or rating sort. The constitution asks that product media be modelled so more than one image can be attached; that already exists and is used here. Nothing speculative is added: one column, no new tables. | ✅ |
| VI. Secure by default | No new secrets. Admin role changes go through the existing `authorizeAdminAction`, version check and ids-only log. Customer pages expose no sales numbers: popularity only orders the list. The new query uses Prisma (`groupBy`) with no raw SQL; the migration's hand-written SQL is static. | ✅ |
| VII. Garden design & content | Product photos keep the house style. The hover photo is still meant to be the view from above (the admin hint says so). New UI uses theme tokens and the existing button style. The sort `<select>` and admin radios are native (Complexity Tracking). No religious-occasion text. | ✅ |
| VIII. Single currency & integer prices | Price sorting compares integer minor units. Prices are shown only through `Price`. No new amounts. | ✅ |
| Tech stack | Existing stack only; the schema change is a committed migration. | ✅ |

**Post-design re-check (after Phase 1)**: ✅ No violations. Points to carry into tasks and review:
- **Spec wording (R2)**: during planning, FR-023 and US4-4 were reworded. Main = hover, a removed
  role photo or a missing choice are now resolved by FR-024's rules instead of shown as an error.
  The old wording contradicted FR-024, and it would have left the no-JS admin with an error they
  couldn't see coming.
- **Occasion pages (R10)** stop being prerendered. Like `/shop`, they now render per request
  from the cached catalog. `getProductsByOccasion` is removed.
- **Card reads**: the `position <= 2` image filter becomes `position = 1 OR is_hover` in every
  card query, and `localizeProductCard` takes the hover from the flag.
- **Existing tests**: the gallery's thumbnails change from buttons to links, and result counts
  change on paged views. Update `product.spec.ts`, `shop.spec.ts`, `filters.spec.ts` and
  `occasions.spec.ts` selectors as needed, without weakening what they check.
- **CLAUDE.md**:
  - Add feature 010 to the overview.
  - Update **Discovery**: `sort` and `page` in the query string, and occasion pages now dynamic.
  - Update **Catalog**: main = position 1, hover = `isHover`, the scroll-snap gallery.
  - Update **Admin panel**: the main/hover radios.
  - Remove "storefront sorting or pagination" from the "There is no…" sentence.

## Project Structure

### Documentation (this feature)

```text
specs/010-product-extras/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R14
├── data-model.md        # Phase 1: schema change, invariants, derived data, pure modules
├── quickstart.md        # Phase 1: validation guide
├── contracts/
│   ├── routes.md        # Query string, responses, metadata, admin form fields, caching
│   └── ui-product-extras.md  # Components, layout, message keys, accessibility checks
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 (/speckit-tasks; not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                # + ProductImage.isHover (+ /// note on the partial index)
├── migrations/<timestamp>_product_photo_roles/  # new: column, backfill, CHECK, partial unique index
└── seed.ts                                      # sample images: isHover on the second photo

src/
├── app/[locale]/
│   ├── shop/page.tsx                            # loadListing, redirect past the end, noindex rule
│   ├── shop/[categorySlug]/page.tsx             # same
│   ├── occasions/[occasionSlug]/page.tsx        # now dynamic: sort, pages, results shell
│   └── admin/products/actions.ts                # unchanged API; input now carries roles
├── components/
│   ├── catalog/
│   │   ├── listing-sort.tsx                     # new (client)
│   │   ├── listing-summary.tsx                  # new
│   │   ├── listing-pagination.tsx               # new
│   │   ├── listing-results-bar.tsx              # new
│   │   ├── shop-view.tsx                        # + results bar, pagination, #results
│   │   ├── shop-filters.tsx                     # + hidden sort, queryFrom keeps sort
│   │   ├── active-filters.tsx                   # total prop; "Clear all" keeps sort
│   │   └── product-gallery.tsx                  # rebuilt: scroll-snap strip (R4)
│   └── admin/photo-manager.tsx                  # role radios, hover preview, upload cap
├── lib/
│   ├── catalog/
│   │   ├── shop-sort.ts                         # new, pure: SHOP_SORTS, sortListing
│   │   ├── pagination.ts                        # new, pure: parseListingPage, paginate, pageItems
│   │   ├── shop-query.ts                        # + sort, isIndexableView
│   │   ├── shop-page.ts                         # loadShopPage → loadListing(scope)
│   │   ├── queries.ts                           # + createdAtMs, isHover, getPopularity; − getProductsByOccasion
│   │   └── localize.ts                          # hover from isHover
│   └── admin/
│       ├── photo-roles.ts                       # new, pure: arrangePhotos, resolveHoverIndex
│       ├── product-input.ts                     # + mainPhoto, hoverPhoto → arrangePhotos
│       └── product-store.ts                     # write isHover; edit view reads it
messages/en.json, messages/ar.json               # keys in contracts/ui-product-extras.md
playwright.config.ts                             # + new specs in CATALOG_MUTATING
CLAUDE.md                                        # see the post-design re-check

tests/
├── unit/{shop-sort,pagination,photo-roles}.test.ts
│        (+ shop-query, product-input, catalog-seed and localize cases)
└── e2e/
    ├── shop-sort.spec.ts
    ├── shop-pagination.spec.ts                  # catalog-mutating
    ├── product-gallery.spec.ts
    ├── admin-photos.spec.ts                     # catalog-mutating
    └── helpers/                                 # + create temporary products and orders by SQL
```

**Structure Decision**: the existing single Next.js app. Listing logic stays in
`src/lib/catalog/` next to `shop-query.ts`, which it extends, and photo-role logic sits next to
the other admin photo rules in `src/lib/admin/`. The new listing components live in
`src/components/catalog/`, because the shop and occasion pages share them.

## Complexity Tracking

| Deviation | Why it's needed | Simpler alternative rejected because |
|-----------|-----------------|--------------------------------------|
| A native `<select>` (sort) and native radios (admin main/hover) styled with theme tokens, instead of shadcn/ui's Radix `Select`/`RadioGroup` (Principle VII "UI components MUST use shadcn/ui") | Sorting and the admin form must work without JavaScript (FR-007, FR-026). Radix renders these controls as buttons that do nothing before hydration. 007, 008 (R16) and 009 made the same choice for their radios and checkboxes. | Radix controls with hidden-input fallbacks would need two implementations and still fail before hydration. On phones, the native select also opens the platform's own picker, which works better for touch. |
| Occasion pages no longer prerendered (a change to 004/005's rendering choice) | Sort and page come from the address and must work without JavaScript (FR-005, FR-010). | Prerendering one variant and sorting in the browser fails without JavaScript and doesn't put the sort in the address. Every combination can't be prerendered. |

# Implementation Plan: Shop Discovery (Occasions, Search, Filters, Home Page)

**Branch**: `005-shop-discovery` | **Date**: 2026-11-16 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/005-shop-discovery/spec.md`

## Summary

Visitors get four new ways to find flowers:
- **Occasions**: the constitution's eight occasions, each with its own page and a garden-style
  illustration.
- **Search**: a header search on product names in both languages.
- **Filters**: category, occasion, color and price on the shop pages.
- **Home page**: featured bouquets and occasion tiles under the hero slider.

Technical approach:
- **Data**: two new tables (`occasions` and the `product_occasions` link), a `ProductColor`
  enum array and a `featured` flag on products, all filled by the existing idempotent seed.
- **Rendering**: the shop pages become dynamic so the server can filter from the query string,
  which keeps filters and search working without JavaScript and as shareable links. Catalog data
  stays cached for five minutes (research R1).
- **Matching**: one pure function (`matchesShopQuery`, with `normalizeSearchText` for Arabic)
  decides matches on the server and counts them for the phone filter panel (R2, R4).
- **Progressive enhancement**: the controls are native form elements, the phone pieces fall back
  to `details`/`summary` without JavaScript, and hydration adds instant desktop updates and a
  Radix sheet on phones (R6–R8).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**:
- Existing: Next.js 16.4.6 (App Router), React 19.3.0, next-intl 4, Prisma 7.10, Zod 4, Tailwind
  CSS 4.3.3, shadcn/ui on `radix-ui` (Dialog, for the new `sheet`), lucide-react.
- New dev dependency: `@axe-core/playwright`.
- No new runtime dependency.

**Storage**: PostgreSQL 17 through Prisma. One new migration, `discovery`
([data-model.md](./data-model.md)).

**Testing**:
- Vitest unit tests: `search-text`, `shop-query`, `price-input`, `money`, an extended
  `catalog-seed`, and `content-rules`.
- Playwright e2e: `occasions`, `search`, `filters` (including a no-JavaScript context), and
  `home`, with axe checks.

**Target Platform**: Modern evergreen browsers (e2e on Chromium), phones from 360 px up, and a
Node server.

**Project Type**: Web application (one Next.js app).

**Performance Goals**: Search and filter results within one second (SC-004). Shop requests run
from cached data with no database query (R1).

**Constraints**:
- Filters and search work without JavaScript (FR-026).
- No `loading.tsx` on catalog routes (004 R15).
- Arabic is right-to-left and gets no letter-spacing.
- Literal UI text is a lint error.

**Scale/Scope**:
- Tens of products (13 in the sample data), 8 occasions, 8 colors, 4 categories.
- New routes: `/occasions` and `/occasions/{slug}`.
- About 17 new components and 5 new pure modules, plus `majorToMinor` in `money.ts`.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | Occasion names and descriptions are stored in both languages in the database. Color names, filter, search and home text are in both message files. `localizeOccasion` is the only reader of `*En`/`*Ar` occasion fields. Search matches both names in any locale. The sheet slides from the inline end, and only logical utilities are used | ✅ |
| II. Type safety & validation | No `any`. Every query parameter is parsed on the server by `parseShopQuery`, which rejects nothing loudly and drops unknown values (FR-028). Route slugs are validated before lookup. Seed data passes Zod schemas. Price limits are parsed and converted to integer minor units on the server; client values are never trusted for results | ✅ |
| III. Mobile-first UX | The phone layout comes first: filter sheet, search toggle, two-column occasion grid. Pending states cover every wait: filter transitions (dimmed results with `aria-busy`), links into the dynamic shop (`useLinkStatus` indicator), and the search button (R6, R18). Pages are server-rendered, not skeletons (004 R15). All empty and no-results states are translated with a "Clear all" or shop link. Native controls are labelled and keyboard-usable; Radix handles focus in the sheet | ✅ |
| IV. Tested commerce logic | Price range conversion (`majorToMinor`, `parseWholeAmount`) and matching are pure functions with unit tests. The seed rules and content rule are tested. E2e covers each story | ✅ |
| V. Built only when needed | No sorting, pagination, wishlist, reviews, suggestions or admin. Nothing is built for future phases. The join table has no extra columns | ✅ |
| VI. Secure by default | No new secrets, endpoints or Server Actions; search is a GET to an existing page. Prisma only; the migration's CHECK and default changes are schema SQL. Query text is never used as a pattern or HTML. Filtered views are `noindex` | ✅ |
| VII. Garden design & content | Exactly the eight allowed occasions; birthday text is removed from the slider and the seed, and a unit test guards against religious and birthday words in both languages. Illustrations are delicate simple shapes in theme colors, with no people, faces or religious symbols, and they only support photos: the overview and each occasion page open with a large real flower photo, and the home page leads with the hero slider (R14, analysis C1). Components use shadcn/ui and theme tokens; swatch colors live in one constant (R13) | ✅ |
| VIII. Single currency & integer prices | Price limits are entered in major units of `STORE_CURRENCY` and converted with integer arithmetic to `priceMinor` for comparison. Displayed prices, including the price chip, go through `Price` | ✅ |
| Tech stack | Uses the existing stack. Schema change is a committed migration. The one dev dependency is justified in R17. No runtime dependency | ✅ |

**Post-design re-check (after Phase 1)**: ✅ No violations.
- Turning `/shop` dynamic changes 004's rendering decision (004 R6) for these two routes only.
  This is a design choice recorded in R1, not a constitution deviation. 004 R15's reason for
  avoiding `loading.tsx` still holds and is kept.
- The migration's temporary color default is dropped in the same migration, so no placeholder
  value is part of the schema.

## Project Structure

### Documentation (this feature)

```text
specs/005-shop-discovery/
├── plan.md              # This file
├── research.md          # Phase 0: decisions R1–R18
├── data-model.md        # Phase 1: schema, seed and read models
├── quickstart.md        # Phase 1: validation guide
├── contracts/
│   ├── routes.md        # Routes, query string, metadata, navigation
│   └── ui-discovery.md  # Components, slots, message keys
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 (/speckit-tasks; not created here)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                         # + ProductColor, Occasion, ProductOccasion; Product.colors/featured
├── migrations/<timestamp>_discovery/     # new
├── seed.ts                               # + occasions, links, colors, featured
└── seed-data/
    ├── occasions.ts                      # new
    └── products.ts                       # + colors, occasionSlugs, featured; tulip text rewritten

src/
├── app/[locale]/
│   ├── page.tsx                          # + featured + occasions sections, revalidate 300
│   ├── occasions/
│   │   ├── page.tsx                      # new: overview
│   │   └── [occasionSlug]/page.tsx       # new: occasion page
│   └── shop/
│       ├── page.tsx                      # dynamic: searchParams → parse, filter, metadata
│       └── [categorySlug]/page.tsx       # dynamic: same
├── components/
│   ├── catalog/
│   │   ├── shop-view.tsx                 # + filters, active filters, results states
│   │   ├── category-nav.tsx              # + preserve query
│   │   ├── shop-filters.tsx              # new (client)
│   │   ├── mobile-filters.tsx            # new (client)
│   │   ├── active-filters.tsx            # new
│   │   ├── shop-results-shell.tsx        # new (client): pending state around results
│   │   └── color-swatch.tsx              # new
│   ├── occasions/
│   │   ├── occasion-tile.tsx             # new
│   │   ├── occasion-grid.tsx             # new
│   │   └── occasion-hero.tsx             # new: large photo opening occasion pages
│   ├── decor/occasions/                  # new: 8 SVG illustrations + index registry
│   ├── home/
│   │   ├── featured-products.tsx         # new
│   │   └── shop-by-occasion.tsx          # new
│   ├── layout/
│   │   ├── nav-link.tsx                  # + pending indicator (R18)
│   │   ├── pending-link-indicator.tsx    # new (client, useLinkStatus)
│   │   ├── site-header.tsx               # + search box / toggle
│   │   ├── search-box.tsx                # new (client)
│   │   ├── header-search-toggle.tsx      # new
│   │   └── language-switch.tsx           # + keep query (Suspense)
│   └── ui/sheet.tsx                      # new (shadcn, Radix Dialog)
├── lib/
│   ├── nav-items.ts                      # + /occasions
│   ├── page-metadata.ts                  # + canonical, noindex-follow
│   ├── money.ts                          # + majorToMinor
│   └── catalog/
│       ├── queries.ts                    # + occasion, featured, shop catalog reads
│       ├── localize.ts                   # + localizeOccasion
│       ├── product-schema.ts             # + colors, occasionSlugs, featured, occasion schema
│       ├── search-text.ts                # new
│       ├── shop-query.ts                 # new
│       ├── price-input.ts                # new
│       ├── colors.ts                     # new
│       └── occasions.ts                  # new
messages/en.json, messages/ar.json        # new keys (contracts/ui-discovery.md)

tests/
├── unit/
│   ├── search-text.test.ts               # new
│   ├── shop-query.test.ts                # new
│   ├── search-coverage.test.ts           # new: every seeded name word is findable (SC-002)
│   ├── price-input.test.ts               # new
│   ├── content-rules.test.ts             # new
│   ├── money.test.ts                     # + majorToMinor
│   └── catalog-seed.test.ts              # + occasion, color, featured rules
└── e2e/
    ├── occasions.spec.ts                 # new
    ├── search.spec.ts                    # new
    ├── filters.spec.ts                   # new (includes javaScriptEnabled: false)
    ├── home.spec.ts                      # new (featured + occasions; hero stays in home-hero.spec.ts)
    └── helpers/axe.ts                    # new
```

**Structure Decision**: The existing single Next.js app layout. New catalog logic sits beside the
004 modules in `src/lib/catalog/`, and occasion UI gets its own `src/components/occasions/`
folder. `CLAUDE.md` gets a short "Discovery" entry under Architecture during implementation.

## Complexity Tracking

No constitution violations to justify.

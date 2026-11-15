# Implementation Plan: Product Catalog and Flower Info

**Branch**: `004-product-catalog` | **Date**: 2026-11-15 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/004-product-catalog/spec.md`

## Summary

Replace the shop placeholder with a real catalog. Three new tables (categories, products, product
photos) hold every product in English and Arabic, with flower info and an integer price in
cents. The shop page lists all products and has one address per category; each product has its
own page with a photo gallery, price, description, flower info, and an add-to-cart button that
only says ordering is not available yet. Pages are prerendered from the database and refreshed
every five minutes. Cards switch to a second photo on hover with CSS only. An idempotent seed
loads four categories and at least 12 sample products with freely licensed photos. The store
currency is one validated environment variable, `STORE_CURRENCY`, defaulting to USD.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Next.js 16.4.6 (App Router), React 19.3.0, next-intl ^4.15.1, Tailwind
CSS 4.3.3, shadcn/ui components, Prisma 7.10 with `@prisma/adapter-pg`, Zod 4. No new runtime
dependency; one new dev dependency (below).

**Storage**: PostgreSQL 17 through Prisma. One new migration: tables `categories`, `products`,
`product_images`; enums `ScentLevel`, `LifespanUnit`. Photo files in `public/images/products/`.

**Testing**: Vitest (unit), Playwright Chromium (e2e)

**Target Platform**: Modern evergreen browsers, mobile first; deployed on Vercel

**Project Type**: Web application (Next.js App Router, single project)

**Performance Goals**: Main content of the shop and product pages visible within 2.5 s on a
typical mobile connection (SC-007); no layout shift from photos; hover photo visible within
250 ms once loaded (SC-008); no JavaScript added to the shop page beyond what the layout
already ships.

**Constraints**: All text translated (lint-enforced); logical direction utilities only
(test-enforced); money as integer minor units, one configured currency (Principle VIII); product
data read only through Prisma; pages stay statically rendered; 44 px touch targets; no images of
people, hands, or faces.

**Scale/Scope**: 4 categories, 12 to 20 sample products, 24+ photos; 3 routes in 2 locales; about
8 new components; catalog expected to stay in the tens of products (no pagination).

### New dependencies

| Package | Kind | Why |
|---------|------|-----|
| `tsx` | dev | Runs the TypeScript seed script (`prisma db seed`). The generated Prisma client uses extensionless imports that Node's built-in type stripping cannot resolve (research R10). |

The constitution requires justification for runtime dependencies only; there are none. The
shadcn `skeleton` component is copied source with no package.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | Product, category, flower info, and photo alt text stored in both languages as required columns; UI text in both message files; one `localize` helper so pages never mix languages; prices and lifespans through locale-aware formatting; logical utilities only | ✅ |
| II. Type safety & validation | Strict TS, no `any`; route slugs validated on the server before querying; seed data validated with a Zod schema that is the source of the `ProductSeed` type; prices are database integers, never client input | ✅ |
| III. Mobile-first UX | Two-column grid from 360 px; `loading.tsx` skeletons; existing translated error (with retry) and 404 pages; translated empty states; keyboard-reachable category links, cards, thumbnails, and button, each with a translated name | ✅ |
| IV. Tested commerce logic | Price conversion lives in pure `src/lib/money.ts` with unit tests; lifespan and seed validation are also pure and tested; e2e covers the pages | ✅ |
| V. Built only when needed | No search, filters, sorting, pagination, stock, reviews, 360°, video, cart logic, or admin; no unused tables or columns. Photos are a child table so more media can attach later; the product page keeps gallery and info as separate regions. The add-to-cart button is the one piece the spec explicitly requests | ✅ |
| VI. Secure by default | No secrets added; `STORE_CURRENCY` is validated config, not a secret; all access through Prisma, no raw SQL in app code; no new endpoints or Server Actions; photos served from the site itself | ✅ |
| VII. Garden design & content | shadcn/ui pieces and theme tokens; photos are the main element of cards and product pages; no people, hands, faces, or religious occasions (strict). **Sample photos may fall short of "one consistent style" and "bouquets in flat-lay"** (spec FR-046) | ⚠️ justified below |
| VIII. Single currency & integer prices | One env value `STORE_CURRENCY` (default USD), named nowhere else; `priceMinor` is an `Int`; one `Price` component formats through next-intl | ✅ |
| Tech stack | Uses the stack as is; schema change through a committed Prisma migration; no new runtime dependency | ✅ |

**Post-design re-check (after Phase 1)**: ✅ with the one justified deviation. The design adds no
further tension: the hand-written `CHECK (price_minor > 0)` in the migration is schema SQL, not
application raw SQL, so Principle VI holds; building against the database (research R6) keeps
configuration in environment variables as the stack section requires.

## Project Structure

### Documentation (this feature)

```text
specs/004-product-catalog/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── routes.md
│   └── ui-catalog.md
├── checklists/requirements.md
└── tasks.md            # /speckit-tasks
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                         # + Category, Product, ProductImage, 2 enums
├── migrations/<timestamp>_catalog_init/  # NEW (with CHECK price_minor > 0)
├── seed.ts                               # NEW idempotent seed
└── seed-data/                            # NEW categories.ts, products.ts
prisma.config.ts                          # + migrations.seed
package.json                              # + db:seed script, tsx (dev)
public/images/products/*.jpg              # NEW sample photos, 4:5
src/
├── app/[locale]/
│   ├── shop/
│   │   ├── page.tsx                      # all products (replaces placeholder)
│   │   ├── loading.tsx                   # NEW
│   │   └── [categorySlug]/page.tsx       # NEW
│   ├── products/[productSlug]/
│   │   ├── page.tsx                      # NEW
│   │   └── loading.tsx                   # NEW
│   ├── layout.tsx                        # + metadataBase from BETTER_AUTH_URL
│   └── style-guide/page.tsx              # + product card and flower info samples
├── assets/images/CREDITS.md              # + product photo rows, "Falls short of" column
├── components/
│   ├── catalog/                          # NEW
│   │   ├── shop-view.tsx                 # heading + CategoryNav + ProductGrid (both shop routes)
│   │   ├── category-nav.tsx
│   │   ├── product-grid.tsx
│   │   ├── product-card.tsx
│   │   ├── price.tsx
│   │   ├── product-gallery.tsx           # client
│   │   ├── add-to-cart-button.tsx        # client
│   │   └── flower-info.tsx
│   ├── layout/nav-link.tsx               # Shop also current on /products/*
│   └── ui/skeleton.tsx                   # NEW shadcn component
└── lib/
    ├── env.ts                            # + STORE_CURRENCY
    ├── money.ts                          # NEW minorUnitDigits, minorToMajor
    ├── page-metadata.ts                  # + optional preview image (research R17)
    ├── nav-items.ts                      # + extra active prefix for Shop
    └── catalog/                          # NEW
        ├── product-schema.ts             # Zod schema shared by seed and tests
        ├── queries.ts                    # server-only Prisma reads, React cache()
        ├── localize.ts                   # rows → single-language view types
        ├── lifespan.ts                   # message key + values for a lifespan
        └── slug.ts                       # slug format check for route params
messages/en.json, messages/ar.json        # shop.*, product.*, flowerInfo.*, styleGuide.*
.env.example                              # + STORE_CURRENCY
playwright.config.ts                      # webServer: migrate → seed → build → start
tests/
├── unit/money.test.ts, lifespan.test.ts, product-schema.test.ts, catalog-seed.test.ts   # NEW
└── e2e/shop.spec.ts, product.spec.ts     # NEW; global-setup.ts also seeds
CLAUDE.md                                 # catalog section, db:seed, STORE_CURRENCY
```

**Structure Decision**: Single Next.js project as before. Catalog UI goes in
`src/components/catalog/`, catalog data access and pure helpers in `src/lib/catalog/`, following
how `auth` is split between `src/components/auth/` and `src/lib/auth/`. Seed code stays under
`prisma/` and imports only the shared Zod schema from `src/lib/catalog/`.

## Implementation notes for task planning

- **Order**: schema and migration → env and money helper → Zod schema, seed data, photos, seed
  script → queries and localize → shop pages and card (User Story 1) → product page, gallery,
  button (User Story 2) → flower info (User Story 3) → style guide samples, e2e, docs.
- **Photos are the long pole** (research R11): finding 24+ suitable, matching, freely licensed
  photos and recording them is manual work and should start early, in parallel with the code.
- **Deployments do not seed** (research R10): the sample products reach a deployed database by
  running `npm run db:seed` by hand once; this is documented in CLAUDE.md and the quickstart.
- **Build needs the database** (research R6): local `npm run build` and CI must have PostgreSQL
  migrated and seeded first; the Playwright server command is changed to do this.
- **Read the Next.js 16 docs before coding** (`AGENTS.md`): in particular
  `02-guides/incremental-static-regeneration.md`, `03-api-reference/04-functions/generate-static-params.md`,
  and `03-api-reference/02-components/image.md` (`priority` is deprecated; use `loading="eager"`
  with `fetchPriority="high"`).

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Principle VII: sample product photos may not all share one style, show bouquets in flat-lay, or show the same arrangement in both photos (spec FR-046) | The shop must not be empty, and the store has no photography of its own yet. Freely licensed stock photos that meet every style rule in matching pairs for 12+ products do not reliably exist. The rule against people, hands, and faces stays strict. | Strict compliance (fewer than 12 products, or none) was offered in clarification and declined, as were generated and owner-supplied photos. The deviation is temporary and tracked: each photo that falls short is flagged in `CREDITS.md`, and the store's own photography must meet Principle VII in full. |

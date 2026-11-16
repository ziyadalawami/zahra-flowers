# Data Model: Shop Discovery

Phase 1 output for [plan.md](./plan.md). This extends the 004 catalog model
([../004-product-catalog/data-model.md](../004-product-catalog/data-model.md)); unchanged fields
are not repeated. Decisions are in [research.md](./research.md) R12–R13.

## Schema changes (one migration: `discovery`)

### New enum `ProductColor`

`WHITE`, `PINK`, `RED`, `ORANGE`, `YELLOW`, `PURPLE`, `BLUE`, `GREEN`, in this display order
(FR-020, FR-021). In the address and in message keys, colors use lowercase keys (`white`, …).
Translated names are `catalog.colors.{key}` in both message files.

### New model `Occasion` → table `occasions`

| Field | Type | Rules |
|-------|------|-------|
| `id` | String (cuid) | primary key |
| `slug` | String, unique | lowercase Latin kebab-case (`isValidSlug`); one of the eight in FR-001 |
| `position` | Int, unique | 1–8, fixed display order |
| `nameEn` / `nameAr` | String | required, 1–60 characters |
| `descriptionEn` / `descriptionAr` | String | required, 1–240 characters (one or two sentences) |
| `createdAt` / `updatedAt` | DateTime | as in other tables |

Relations: `products ProductOccasion[]`.

The illustration is not stored. It is code, looked up by slug (research R14).

### New model `ProductOccasion` → table `product_occasions`

| Field | Type | Rules |
|-------|------|-------|
| `productId` | String | FK → `products.id`, `onDelete: Cascade` |
| `occasionId` | String | FK → `occasions.id`, `onDelete: Cascade` |

Primary key `(productId, occasionId)`, so each pair appears at most once. Index on
`occasionId` for occasion pages.

### `Product` (changed)

| Field | Type | Rules |
|-------|------|-------|
| `colors` | `ProductColor[]` | at least one value, no duplicates (seed schema); the migration adds `CHECK (cardinality(colors) >= 1)` |
| `featured` | Boolean, default `false` | marks home page candidates (FR-031) |
| `occasions` | `ProductOccasion[]` | relation; zero or more |

New index: `@@index([featured, position])`.

### Migration notes

- Existing rows get `featured = false`. The `colors` column is added as `NOT NULL` with a
  temporary default of `'{GREEN}'`, so the CHECK holds for existing rows. Check the SQL Prisma
  generates: if the column is not `NOT NULL`, write the CHECK as
  `CHECK (colors IS NOT NULL AND cardinality(colors) >= 1)`, because a CHECK on a missing value
  passes. The default is then dropped, and the next
  `db:seed` writes real colors. Because builds and e2e runs seed before building (CLAUDE.md),
  no environment is left with the placeholder.
- Hand-written SQL in the migration (CHECK constraint, default drop) is schema SQL, not
  application raw SQL (constitution VI, as in 004).

## Seed data

### `prisma/seed-data/occasions.ts`

Eight entries, validated by a Zod `occasionSeedSchema`:
`{ position, slug, nameEn, nameAr, descriptionEn, descriptionAr }`.

| Position | Slug | English | Arabic |
|---------:|------|---------|--------|
| 1 | `anniversary` | Anniversary | ذكرى سنوية |
| 2 | `graduation` | Graduation | تخرّج |
| 3 | `new-baby` | New baby | مولود جديد |
| 4 | `get-well-soon` | Get well soon | تمنيات بالشفاء |
| 5 | `thank-you` | Thank you | شكراً |
| 6 | `congratulations` | Congratulations | تهانينا |
| 7 | `sympathy` | Sympathy | مواساة |
| 8 | `just-because` | Just because | بلا مناسبة |

Descriptions are written during implementation and checked by the content rule test (R16).

### `prisma/seed-data/products.ts` (each product gains three fields)

- `colors`: one or more color keys.
- `occasionSlugs`: one or more occasion slugs.
- `featured`: boolean.

Proposed assignments (check colors against each product's photos when implementing):

| Product | Colors | Occasions | Featured |
|---------|--------|-----------|----------|
| tulip-carnival | pink, red, yellow, purple, white | congratulations, graduation, thank-you, just-because | ✓ |
| vintage-rose-garden | pink, white | anniversary, get-well-soon | ✓ |
| blush-rose-posy | pink, white | new-baby, sympathy, anniversary | ✓ |
| sunset-tulips | orange, yellow | just-because, get-well-soon | ✓ |
| coral-garden-rose | orange, pink | anniversary, just-because | |
| flame-tulip | red, yellow | congratulations | |
| ranunculus-stems | (from photo) | new-baby, just-because | |
| keepsake-flower-box | (from photo) | anniversary, thank-you | |
| ranunculus-harvest-basket | orange, yellow, pink | thank-you, get-well-soon | |
| crimson-bloom-basket | red | anniversary, congratulations | |
| zebra-haworthia-pot | green | get-well-soon, thank-you | |
| evergreen-desk-plant | green | graduation, congratulations | |
| blooming-pincushion-cactus | green, pink | graduation, new-baby | |

**Seed schema rules** (enforced by `product-schema.ts` and `catalog-seed.test.ts`):
- Every product has at least one color and at least one occasion, with no duplicates.
- Every occasion slug used exists in `occasions.ts`, and every occasion has at least one product
  (FR-034).
- Exactly four products are featured, all in `bouquets` (FR-034).
- The `tulip-carnival` description is rewritten in both languages without birthdays (FR-035).

**Seed writes** (stays safe to repeat, FR-036):
- Occasions are upserted by slug, using the same park-on-negative-positions step as categories.
- Products are upserted with their `colors` and `featured` values.
- Each product's `product_occasions` rows are replaced (delete, then create) inside the existing
  transaction.

## Read models (`src/lib/catalog/queries.ts`, server-only)

| Function | Returns | Cache |
|----------|---------|-------|
| `getOccasions()` | 8 occasions by `position` | React `cache` (pages are prerendered) |
| `getOccasionBySlug(slug)` | one occasion or `null` | React `cache` |
| `getOccasionSlugs()` | slugs, for `generateStaticParams` | — |
| `getProductsByOccasion(slug)` | card rows (main and hover photos) by `position`; the first row's main photo is the page's header photo (R14) | React `cache` |
| `getFeaturedProducts(limit = 4)` | card rows, `featured = true`, by `position` | React `cache` |
| `getShopCatalog(categorySlug?)` | card rows plus `colors`, occasion slugs and `categorySlug` | `unstable_cache`, `revalidate: 300`, tag `catalog` (R1) |

`getShopCatalog` selects only plain fields (no `Date` columns), because `unstable_cache` stores
results as JSON.

## View and logic types (`src/lib/catalog/`)

- **`OccasionView`** (`localize.ts`): `{ slug, name, description }`, in one language.
  `localizeOccasion(row, locale)` is the only reader of the `*En`/`*Ar` fields.
- **`ProductFacets`** (`shop-query.ts`): `{ id, categorySlug, occasionSlugs: OccasionSlug[],
  colors: ColorKey[], priceMinor: number, searchKey: string }`. Built on the server by
  `toFacets(row)`; passed to the client for the panel count (R2).
- **`ShopQuery`** (`shop-query.ts`), parsed from the address and never stored:

  ```text
  {
    q: string                 // normalized for matching; "" means no search
    qDisplay: string          // trimmed original, shown back to the visitor
    occasions: OccasionSlug[] // unique, in display order
    colors: ColorKey[]        // unique, in display order
    minMajor: number | null
    maxMajor: number | null   // swapped with minMajor if min > max
    problems: { min: boolean, max: boolean }  // a value was given but not a whole number
  }
  ```

- **Matching rule** (`matchesShopQuery`): a product matches when all of these hold.
  - `q` is empty, or `searchKey` includes `q`.
  - `occasions` is empty, or the product has at least one of them.
  - `colors` is empty, or the product has at least one of them.
  - `priceMinor` is at least `majorToMinor(minMajor)` and at most `majorToMinor(maxMajor)`,
    for whichever ends are set.

  The category comes from the path and is applied before matching.
- **`isActive(query)`**: true when any of `q`, `occasions`, `colors`, `minMajor` or `maxMajor` is
  set. It drives the count, the chips, "Clear all" and `noindex`.

## Validation summary

| Input | Where validated | On invalid |
|-------|-----------------|-----------|
| `occasionSlug` route parameter | `isValidSlug`, then a lookup | 404 (FR-008) |
| `q` | `parseShopQuery`: trim, cut to 100 characters | never invalid (FR-015) |
| `occasion`, `color` | checked against the known lists | value dropped (FR-028) |
| `min`, `max` | `parseWholeAmount` (R5) | end ignored, hint shown (FR-022) |
| Seed data | Zod schemas in `product-schema.ts` | seed aborts before writing |

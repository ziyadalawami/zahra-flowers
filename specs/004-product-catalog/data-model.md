# Data Model: Product Catalog and Flower Info

One new Prisma migration (`catalog_init`) adds three tables and two enums. Models are
PascalCase, fields camelCase, tables and columns snake_case through `@@map`/`@map`
(constitution naming table). Decisions are explained in [research.md](./research.md).

Terms: the spec says "photo"; in the schema and code that is a `ProductImage` ("image"). The
spec's "Flower info" entity is stored as columns on `Product` (research R3), and the spec's
"Photo credit record" is a row in `src/assets/images/CREDITS.md`, not a table.

## Enums

| Enum | Values | Used by |
|------|--------|---------|
| `ScentLevel` | `NONE`, `LIGHT`, `MEDIUM`, `STRONG` | `Product.scentLevel` (FR-023) |
| `LifespanUnit` | `DAY`, `WEEK`, `MONTH`, `YEAR` | `Product.lifespanUnit` (FR-026) |

## Category (`categories`)

| Field | Type | Rules |
|-------|------|-------|
| `id` | `String` `@id @default(cuid())` | |
| `slug` | `String` `@unique` | Lowercase kebab-case; used in `/shop/{slug}` |
| `nameEn` | `String` | Required, trimmed, 1–60 characters |
| `nameAr` | `String` | Required, trimmed, 1–60 characters |
| `position` | `Int` `@unique` | Fixed display order, 1–4 (FR-003) |
| `createdAt`, `updatedAt` | `DateTime` | |

Exactly four rows, created by the seed (FR-001):

| position | slug | nameEn | nameAr |
|----------|------|--------|--------|
| 1 | `bouquets` | Bouquets | باقات |
| 2 | `single-flowers` | Single flowers | زهور مفردة |
| 3 | `plants` | Plants | نباتات |
| 4 | `gift-boxes` | Gift boxes | صناديق هدايا |

Relation: `products Product[]`.

## Product (`products`)

| Field | Type | Rules |
|-------|------|-------|
| `id` | `String` `@id @default(cuid())` | |
| `slug` | `String` `@unique` | Lowercase Latin kebab-case, 3–80 characters; used in `/products/{slug}` (FR-015) |
| `categoryId` | `String` | FK to `Category`, `onDelete: Restrict` (FR-002) |
| `position` | `Int` `@unique` | Store display order across the whole catalog (FR-007) |
| `nameEn`, `nameAr` | `String` | Required, trimmed, 1–80 characters |
| `descriptionEn`, `descriptionAr` | `String` | Required, 1–2000 characters; plain text, paragraphs separated by a blank line |
| `priceMinor` | `Int` | Price in the smallest currency unit (cents); `> 0` (FR-028, FR-030; DB `CHECK`) |
| `scentLevel` | `ScentLevel` | Required |
| `meaningEn`, `meaningAr` | `String` | Required, 1–300 characters; no religious occasions (FR-024) |
| `careTipsEn`, `careTipsAr` | `String[]` | 1–6 tips each, each tip 1–160 characters; both languages have the same number of tips (FR-025) |
| `lifespanMin`, `lifespanMax` | `Int` | `1 <= lifespanMin <= lifespanMax`; equal for a single duration (FR-026; DB `CHECK`) |
| `lifespanUnit` | `LifespanUnit` | Required |
| `createdAt`, `updatedAt` | `DateTime` | |

Relations: `category Category`, `images ProductImage[]`.
Indexes: `@@index([categoryId, position])` for category listings.

Both `CHECK` constraints (price and lifespan) are written by hand in the migration SQL, because
Prisma's schema language cannot express them.

Not stored, on purpose: currency (one store-wide value, `STORE_CURRENCY`), stock, status,
options, or occasions (out of scope; Principle V).

## ProductImage (`product_images`)

| Field | Type | Rules |
|-------|------|-------|
| `id` | `String` `@id @default(cuid())` | |
| `productId` | `String` | FK to `Product`, `onDelete: Cascade` |
| `position` | `Int` | Starts at 1; 1 is the main photo, 2 is the hover photo (FR-034) |
| `path` | `String` | Public path beginning `/images/products/` and ending `.jpg` |
| `altEn`, `altAr` | `String` | Required, 1–160 characters (FR-035) |
| `createdAt` | `DateTime` | |

Constraints: `@@unique([productId, position])`. Every product has at least two images; this is
enforced by the seed schema (a database cannot express "at least two children" simply).

## Validation (src/lib/catalog/product-schema.ts)

`productSeedSchema` (Zod) is the single source of truth for a complete product: every rule in
the tables above, plus at least two images with positions `1..n` and no gaps. `ProductSeed` is
`z.infer` of it. The seed refuses to write anything if any product fails, and
`catalog-seed.test.ts` runs the same schema over the seed data.

## Read models (src/lib/catalog/)

Pages never receive raw rows. `queries.ts` returns rows; `localize.ts` turns them into
single-language shapes for the page's locale:

| Type | Fields |
|------|--------|
| `CategoryView` | `slug`, `name` |
| `ProductCardView` | `slug`, `name`, `priceMinor`, `mainImage { path, alt }`, `hoverImage { path, alt }` |
| `ProductDetailView` | `slug`, `name`, `description` (paragraphs), `priceMinor`, `category: CategoryView`, `images { path, alt }[]`, `flowerInfo { scentLevel, meaning, careTips[], lifespan { min, max, unit } }` |

Queries:

| Function | Returns | Order |
|----------|---------|-------|
| `getCategories()` | all categories | `position` |
| `getProducts(categorySlug?)` | products with their first two images | `position` |
| `getProductBySlug(slug)` | one product with category and all images, or `null` | images by `position` |
| `getProductSlugs()`, `getCategorySlugs()` | slugs for `generateStaticParams` | |

## Configuration

| Variable | Rules | Default |
|----------|-------|---------|
| `STORE_CURRENCY` | Three uppercase letters; must be a currency `Intl.NumberFormat` accepts | `USD` |

Added to `src/lib/env.ts` and `.env.example`. It is the only place the currency is named
(Principle VIII).

## Seed data (prisma/seed-data/)

At least 12 products, at least 3 per category, each with at least 2 photos (FR-039). Prices are
written for USD in cents. Photo files are in `public/images/products/`, and each has a row in
`src/assets/images/CREDITS.md` with source, license, and a "Falls short of" note (FR-041,
FR-046). Running the seed again updates the same rows (matched by `slug`) and never duplicates
(FR-040).

## Not in this feature

No cart, order, stock, review, occasion, or media-kind tables or columns. `ProductImage` can
take a `kind` column later without changing existing rows (research R8).

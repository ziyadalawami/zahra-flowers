# Research: Product Catalog and Flower Info

**Feature**: `004-product-catalog` | **Date**: 2026-11-15

Each entry: Decision, Rationale, Alternatives considered. Next.js behaviour was checked against
the bundled docs for 16.4.6 (`node_modules/next/dist/docs/`), as `AGENTS.md` requires.

## R1. How bilingual product data is stored

- **Decision**: Paired columns on the same row: `nameEn`/`nameAr`, `descriptionEn`/
  `descriptionAr`, `meaningEn`/`meaningAr`, `careTipsEn`/`careTipsAr`, `altEn`/`altAr`. All are
  required (`NOT NULL`). One helper, `localizeProduct(product, locale)`, picks the fields for
  the page's language, so no component ever reads an `*En`/`*Ar` field directly.
- **Rationale**: The store has exactly two languages, fixed by the constitution. Paired
  required columns make a half-translated product impossible at the database level (FR-031),
  need no joins, and are fully typed by Prisma. Reading through one helper guarantees a page
  never mixes languages (FR-032).
- **Alternatives considered**: A `product_translations` table keyed by locale (flexible for many
  languages, but cannot enforce "both languages exist" with a simple constraint, and adds a join
  to every query); a JSON column `{ en, ar }` (untyped, no `NOT NULL` per language).

## R2. Categories: table or enum

- **Decision**: A `Category` table with `slug`, `nameEn`, `nameAr`, and `position`, holding
  exactly four rows created by the seed. The "all" choice is not a category; it is a UI label in
  the message files.
- **Rationale**: The constitution (Principle I) requires category names to be stored in both
  languages in the database. A table satisfies that and gives the fixed order (FR-003) a home.
- **Alternatives considered**: A Prisma enum with names in the message files (simpler, but puts
  category names outside the database, against Principle I).

## R3. Flower info: where it lives

- **Decision**: Columns on `Product`: `scentLevel` (enum `NONE | LIGHT | MEDIUM | STRONG`),
  `meaningEn`/`meaningAr`, `careTipsEn`/`careTipsAr` (PostgreSQL `text[]`), and
  `lifespanMin`, `lifespanMax`, `lifespanUnit` (enum `DAY | WEEK | MONTH | YEAR`). A single
  duration is stored as `lifespanMin = lifespanMax`.
- **Rationale**: Clarification (2026-11-15) made all four facts required on every product, so the
  relation is strictly one-to-one and a separate table would only add a join. Structured lifespan
  numbers let the page format them per language (FR-026) instead of storing pre-written text
  twice. Scent level labels are fixed UI text, so they live in the message files, keyed by the
  enum value.
- **Alternatives considered**: A `FlowerInfo` table (needed only if facts were optional or
  shared between products); lifespan as free bilingual text (cannot be formatted or validated).

## R4. Prices and currency (constitution Principle VIII)

- **Decision**:
  - `Product.priceMinor` is an `Int`: the price in the currency's smallest unit (cents). A
    `CHECK (price_minor > 0)` constraint is added by hand to the migration SQL (as is a
    lifespan check, `lifespan_min >= 1 AND lifespan_min <= lifespan_max`).
  - The currency is one environment variable, `STORE_CURRENCY`, validated in `src/lib/env.ts` as
    a three-letter ISO 4217 code that `Intl.NumberFormat` accepts, defaulting to `USD`.
  - `src/lib/money.ts` holds two pure functions: `minorUnitDigits(currency)` (from
    `Intl.NumberFormat(...).resolvedOptions().maximumFractionDigits`) and
    `minorToMajor(amountMinor, currency)`. Display goes through next-intl's
    `format.number(major, { style: "currency", currency, numberingSystem: "latn" })`.
  - One server component, `Price`, is the only place a price is rendered, used by both the card
    and the product page (FR-029, SC-005).
- **Rationale**: Integer minor units remove rounding error (FR-030). Deriving the number of
  decimal places from `Intl` keeps the single config value truly single: switching to a
  zero-decimal or three-decimal currency needs no code change. Dividing by a power of ten
  happens only at display time, never in stored or computed amounts. `numberingSystem: "latn"`
  follows the site's existing choice (footer year, hero slide counter): Western digits in both
  languages, with the currency placed as Arabic expects.
- **Alternatives considered**: Prisma `Decimal` (now ruled out by Principle VIII); a currency
  column per product (the store has one currency; a per-row value invites mixed currencies); a
  constant in source code instead of an env var (works, but "default USD" implies it can be set
  per deployment without a code change).

## R5. Routes

- **Decision**:
  - `/{locale}/shop`: all products.
  - `/{locale}/shop/{categorySlug}`: one category (`bouquets`, `single-flowers`, `plants`,
    `gift-boxes`).
  - `/{locale}/products/{productSlug}`: product detail.
  - Slugs are lowercase Latin kebab-case, shared by both languages (spec assumption).
  - The Shop navigation item is also marked current on `/products/*`.
- **Rationale**: Path segments, not `?category=`, keep every view statically renderable (reading
  `searchParams` would make the shop page dynamic) and give each category a clean shareable
  address (FR-006). Product addresses do not include the category, so a product keeps its
  address if it is ever moved to another category (FR-015 "stable").
- **Alternatives considered**: `?category=` query string (forces dynamic rendering, weaker for
  hreflang); `/shop/{category}/{product}` (address changes with the category); client-side
  filtering of one list (no shareable address without extra work, more JavaScript).

## R6. Rendering and caching

- **Decision**: The three routes are prerendered and refreshed with time-based ISR:
  `export const revalidate = 300` on each page, and `generateStaticParams` returning the
  category slugs and product slugs read from the database at build time. `dynamicParams` stays
  at its default (`true`), so a product added after the build is rendered on first visit; an
  unknown slug calls `notFound()`. Queries go through `src/lib/catalog/queries.ts`, wrapped in
  React `cache()` so `generateMetadata` and the page share one query per render.
- **Rationale**: The project does not enable `cacheComponents`, so the "previous model" applies
  (`02-guides/caching-without-cache-components.md`, `02-guides/incremental-static-regeneration.md`):
  a route with `generateStaticParams` and `revalidate` is served from cache and regenerated in
  the background. This matches the site's existing "pages stay static" approach, meets SC-007
  easily, and means a temporary database fault serves the last good page instead of an error.
  Five minutes is short enough that re-running the seed on a live site shows up without a
  rebuild. The layout's daily `revalidate` is unaffected (the lowest value on a route wins).
- **Consequences to handle**:
  - `next build` now reads the database, so PostgreSQL must be running and migrated for a local
    build (it already is on Vercel, where `vercel-build` migrates first).
  - If the database has no products at build time, the shop is prerendered empty and fills in
    after the first revalidation. The Playwright `webServer` command therefore migrates and
    seeds before it builds (R10).
- **Alternatives considered**: `force-dynamic` (always fresh, but a database round trip on every
  view and an error page whenever the database blips); enabling `cacheComponents` and
  `"use cache"` (a project-wide switch that changes how the existing auth pages render; out of
  proportion for this feature); `unstable_cache` with tags (nothing inside the app changes
  products yet, so there is nothing to call `revalidateTag`).

## R7. Product photos: storage and delivery

- **Decision**: Photo files live in `public/images/products/`, named
  `{productSlug}-{position}.jpg`. `ProductImage.path` stores the public path
  (`/images/products/peony-cloud-1.jpg`). They are rendered with `next/image` using `fill`
  inside a fixed 4:5 box with a `bg-muted` background and a `sizes` attribute. Files are
  prepared at 1600 x 2000 px (4:5), JPEG quality 80, metadata removed. No `images.localPatterns`
  is added to `next.config.ts`.
- **Rationale**: Product photos are referenced from database rows, so they cannot be static
  imports like the hero photos. A path under `public/` plus `fill` in a fixed-ratio box gives
  responsive sizes (FR-037), an even grid whatever the source dimensions (FR-014), no layout
  shift, and a soft theme-coloured box if a file fails to load. The proxy matcher already skips
  any path containing a dot, so these files are never locale-redirected. `localPatterns` is left
  unset on purpose: setting it blocks every local path not listed, which would include the
  statically imported hero photos.
- **Alternatives considered**: Static imports through a slug-to-import manifest (keeps blur
  placeholders, but every new product needs a code change, which defeats database-driven
  products); remote storage (a new service and `remotePatterns` for sample data; the spec says
  photos are stored with the site); storing width and height per photo (unneeded with a fixed
  box).

## R8. Media model that can grow (Principle V)

- **Decision**: A `ProductImage` table (`productId`, `position`, `path`, `altEn`, `altAr`) with
  `(productId, position)` unique. Position 1 is the main photo, position 2 the hover photo. No
  `kind` column and no video or 360° fields are added now.
- **Rationale**: A child table already allows any number of photos (FR-034, FR-038). When 360°
  sets or videos get their own spec, a `kind` column with a default of `IMAGE` is a
  non-breaking migration; adding it today would be an unused field, which Principle V forbids.
- **Alternatives considered**: `mainImage`/`hoverImage` columns on `Product` (caps photos at
  two); a generic `ProductMedia` table with `kind` now (speculative).

## R9. Card photo switch on hover

- **Decision**: CSS only, in a Server Component. Both photos are stacked in the card's 4:5 box;
  the second sits on top with `opacity-0` and becomes `opacity-100` on `group-hover` and
  `group-focus-visible` of the card link, with a 200 ms opacity transition and
  `motion-reduce:transition-none`. The second photo is `hidden` and shown only inside
  `@media (hover: hover)`, and uses `loading="lazy"`. The first two cards load their main photo
  eagerly with `fetchPriority="high"`.
- **Rationale**: Tailwind 4 already applies `hover:` styles only on devices that can hover, so
  touch devices never get a "sticky" first tap (FR-012). Keeping the second photo `display: none`
  on touch devices means a lazy image is never fetched there, so phones do not download photos
  they cannot show. Because the second photo fades in over the first, the main photo stays
  visible until the second has loaded (edge case), and nothing changes size (FR-013). No
  JavaScript is needed, so the grid works before hydration.
- **Alternatives considered**: Swapping `src` in a Client Component (a blank flash while the
  second photo loads, plus hydration cost for every card); a `<picture>` element (cannot react
  to hover).

## R10. Seed data

- **Decision**:
  - Data is a typed array in `prisma/seed-data/` (categories and products), validated by a Zod
    schema in `src/lib/catalog/product-schema.ts` before anything is written.
  - `prisma/seed.ts` creates its own Prisma client (it cannot import `src/lib/db.ts`, which is
    `server-only`), upserts categories and products by `slug`, and replaces each product's
    photos inside one transaction per product. Products not in the seed are left alone.
  - It is wired as `migrations.seed` in `prisma.config.ts` and as `npm run db:seed`
    (`prisma db seed`). It runs with `tsx`, a new **dev** dependency.
  - Playwright's `webServer` command becomes
    `npx prisma migrate deploy && npm run db:seed && npm run build && npm run start`, and
    `global-setup.ts` also runs the seed so a reused dev server has products.
  - Deployments do not seed. `vercel-build` stays `prisma migrate deploy && next build`; the
    sample products are loaded into a deployed database by running `npm run db:seed` once by
    hand with `DATABASE_URL` set to that database. The shop shows them within five minutes (R6).
- **Rationale**: Upsert by slug makes the seed safe to run any number of times (FR-040).
  Seeding on every deploy would silently overwrite products once the store edits them, so it is
  a deliberate manual step. Sharing
  the Zod schema between the seed and a unit test means incomplete data fails in `npm run test`
  before it reaches a database (FR-031, FR-039). `tsx` is needed because the generated Prisma
  client uses extensionless TypeScript imports, which Node 24's built-in type stripping cannot
  resolve. Playwright starts the web server before global setup, so the seed has to be part of
  the server command for the prerendered pages to contain products (R6).
- **Alternatives considered**: `createMany` after deleting everything (destroys data once real
  products exist); a SQL seed file (no validation, no types); running the seed through Vitest
  (misuses the test runner); changing the Prisma generator's import extension so Node can run
  the seed directly (touches every import of the client in the app).

## R11. Sample photos (FR-041, FR-046)

- **Decision**: At least 24 freely licensed stock photos (CC0 or equivalent, commercial use
  allowed without attribution), downloaded from Wikimedia Commons/Unsplash-origin sources as for
  the hero, cropped to 4:5 and given the same gentle grade so the set looks consistent. Each is
  checked by eye for people, hands, and faces before it is added (strict). Each gets a row in
  `src/assets/images/CREDITS.md` with a new "Falls short of" column naming any style rule it
  misses (not the same arrangement as its pair, not flat-lay, style differs).
- **Rationale**: This is the answer chosen in clarification. Recording the shortfall per photo
  makes the temporary departure from Principle VII visible and tells the store which photos to
  replace first. A unit test checks that every seed photo file exists and has a credits row.
- **Alternatives considered**: Generated images or owner-supplied photos (both declined in
  clarification).

## R12. Product page gallery

- **Decision**: A small Client Component, `ProductGallery`: one large photo and a row of
  thumbnail buttons. Selecting a thumbnail shows that photo; the current thumbnail has
  `aria-current="true"`; a polite live region announces "Photo 2 of 3". The main photo is
  rendered on the server, so it is visible before hydration. No carousel library is used.
- **Rationale**: Buttons work with touch, mouse, and keyboard with no extra code (FR-017), and
  two to four photos do not need swipe physics. The layout leaves the gallery in its own column
  so a richer media gallery can replace it later (Principle V) without touching the rest of the
  page.
- **Alternatives considered**: Reusing the hero's Embla carousel (swipe is pleasant, but it
  brings autoplay-style complexity and more JavaScript to every product page for two photos);
  showing all photos stacked (very long page on phones).

## R13. Add-to-cart button (FR-019)

- **Decision**: A Client Component, `AddToCartButton`, using the existing `Button` (default
  variant, large). On press it reveals a line of text under the button in a `role="status"`
  region: "Ordering isn't available yet" (translated). The message stays visible. It calls no
  Server Action and touches no storage.
- **Rationale**: This is the behaviour confirmed in clarification. An inline status line needs
  no toast component or new dependency and is announced by screen readers. Keeping it free of
  any cart call makes "the cart never changes" (SC-010) true by construction; the cart feature
  later replaces this one component.
- **Alternatives considered**: A toast (new component for one message); a disabled button
  (declined in clarification).

## R14. Lifespan and scent text

- **Decision**: Lifespan is formatted with ICU plural messages, one per unit and shape:
  `flowerInfo.lifespan.single.{day,week,month,year}` (`{count}`) and
  `flowerInfo.lifespan.range.{day,week,month,year}` (`{min}`, `{max}`, plural chosen by `max`).
  A pure helper, `lifespanMessage(min, max, unit)`, returns the key and values. Scent level is
  `flowerInfo.scent.{none,light,medium,strong}`; a row of four small dots (filled up to the
  level, `aria-hidden`) accompanies the word.
- **Rationale**: Arabic has six plural forms and its own range wording ("من 5 إلى 7 أيام"),
  which only real messages can express; `Intl` unit formatting cannot produce a natural range.
  The word carries the meaning and the dots are decoration, so the level never depends on
  colour or shape alone (FR-023).
- **Alternatives considered**: `Intl.NumberFormat` with `style: "unit"` and `formatRange`
  (awkward Arabic output, and not exposed by next-intl's formatter).

## R15. Loading, error, and empty states (FR-044)

- **Decision (revised 2026-11-16 during implementation)**: no `loading.tsx` on the catalog
  routes. The pages are prerendered, so their content arrives complete in the first response
  and the browser's own page-load indicator is the loading state; links are prefetched, so
  moving between them is immediate. The first version added `loading.tsx` skeletons, and the
  e2e tests showed two regressions: the prerendered HTML then carried the page content hidden
  until JavaScript ran (the shop no longer worked before hydration), and unknown category and
  product addresses answered with status 200 instead of 404, because a streamed response fixes
  its status before `notFound()` runs (Next docs, `loading.md` "Status codes"). Errors fall through to the existing translated `[locale]/error.tsx`,
  which already offers "retry". Unknown slugs use the existing translated 404 page, which
  already links to the shop. Empty lists render a translated message through `PageSection`-style
  text inside the shop layout.
- **Rationale**: A real 404 status and a page that works without JavaScript matter more than a
  skeleton that prerendered pages would almost never show. The one case left without a
  skeleton is a product first visited after the build, which waits on the server once. The
  existing error and 404 pages already meet the spec, so nothing new is needed there.
- **Alternatives considered**: A catalog-specific error page (duplicates the existing one).

## R16. Tests

- **Decision**:
  - Unit (Vitest): `money.test.ts` (USD, a zero-decimal and a three-decimal currency),
    `lifespan.test.ts`, `product-schema.test.ts` (rejects missing languages, zero price, one
    photo, seven tips, min greater than max), `catalog-seed.test.ts` (seed data passes the
    schema; at least 12 products and 3 per category; unique slugs and positions; every photo
    file exists and has a credits row). The existing parity and direction-class tests cover the
    new messages and components automatically.
  - E2E (Playwright): `shop.spec.ts` and `product.spec.ts`, covering the acceptance scenarios in
    both languages, the hover switch, keyboard paths, 360 px and 1280 px widths, 404s, and the
    seed running twice without duplicates. Touch behaviour is tested with a mobile device
    profile (`hasTouch` alone does not make Chromium report `hover: none`); reduced motion and
    JavaScript-disabled rendering are tested on the shop page.
  - Manual (quickstart): the error page with the database stopped, and a Lighthouse run for
    SC-007. Neither is stable enough to automate in this project's e2e setup.
- **Rationale**: Principle IV asks for tests on price logic; `money.ts` is the first of it. The
  seed-data test turns the bilingual and photo rules into something that fails fast.
- **Alternatives considered**: Component tests with a DOM (the project has none; e2e covers the
  UI).

## R17. Link previews (FR-021)

- **Decision**: Product pages add their main photo as the link preview image. `buildPageMetadata`
  gets an optional `image: { path, alt }` input that sets `openGraph.images` and a large Twitter
  card. The locale layout sets `metadataBase` from `BETTER_AUTH_URL` (the public site origin), so
  the image URL is absolute. Shop and category pages keep text-only previews.
- **Rationale**: A shared product link without a photo undersells a store whose main asset is
  its photos, and preview crawlers require absolute image URLs. `BETTER_AUTH_URL` is already the
  validated public origin; adding a second variable for the same value would invite mismatch.
- **Alternatives considered**: Generated preview images with `opengraph-image.tsx` (more work
  than reusing the photo); a new `SITE_URL` variable (duplicates `BETTER_AUTH_URL`).

## Dependencies

| Package | Kind | Why |
|---------|------|-----|
| `tsx` | dev | Runs `prisma/seed.ts` (R10). Not shipped to the browser or the server bundle. |

No new runtime dependency. The shadcn `skeleton` component is copied source with no package.

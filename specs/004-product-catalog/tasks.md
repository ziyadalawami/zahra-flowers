# Tasks: Product Catalog and Flower Info

**Input**: Design documents from `specs/004-product-catalog/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/routes.md, contracts/ui-catalog.md, quickstart.md

**Tests**: Included. The plan adds unit tests for price conversion (constitution Principle IV),
lifespan text, the product schema, and the seed data, plus e2e tests for the shop and product
pages (research R16). Existing suites must keep passing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on unfinished tasks)
- **[Story]**: US1 = browse the shop, US2 = product page, US3 = flower info, US4 = sample products

## Path Conventions

Single Next.js project: `src/`, `prisma/`, `public/`, `messages/`, `tests/` at the repository
root. Before writing code, read the Next.js 16 docs named in plan.md "Implementation notes"
(`AGENTS.md`).

---

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Create the git branch `004-product-catalog` from `main` (Conventional Commits from here on)
- [X] T002 Install `tsx` as a dev dependency and add the script `"db:seed": "prisma db seed"` in package.json (research R10)
- [X] T003 [P] Add `seed: "tsx prisma/seed.ts"` under `migrations` in prisma.config.ts
- [X] T004 [P] Add the shadcn skeleton component with `npx shadcn@4.23.0 add skeleton` into src/components/ui/skeleton.tsx and restyle it with theme tokens (`bg-muted`, `rounded-sm`, pulse disabled under `motion-reduce`) — **Superseded during implementation:** the skeletons were built, then removed with their messages, because `loading.tsx` hid prerendered content until JavaScript ran and turned 404s into status 200 (research R15, revised)
- [X] T005 [P] Add optional `STORE_CURRENCY` to src/lib/env.ts ("Three uppercase letters; must be a currency `Intl.NumberFormat` accepts", default `USD`, with a clear error message) and document it in .env.example (data-model.md "Configuration", Principle VIII)

---

## Phase 2: Foundational (Blocking Prerequisites)

**⚠️ CRITICAL**: The schema, the shared helpers, and a small seeded catalog block every story.

- [X] T006 Add enums `ScentLevel` (`NONE`, `LIGHT`, `MEDIUM`, `STRONG`) and `LifespanUnit` (`DAY`, `WEEK`, `MONTH`, `YEAR`) and models `Category`, `Product`, `ProductImage` to prisma/schema.prisma exactly as in data-model.md: `Category.slug @unique`, `Category.position Int @unique`; `Product.slug @unique`, `Product.position Int @unique`, `categoryId` FK `onDelete: Restrict`, `priceMinor Int`, `careTipsEn`/`careTipsAr String[]`, `lifespanMin`/`lifespanMax Int`, `@@index([categoryId, position])`; `ProductImage` FK `onDelete: Cascade`, `@@unique([productId, position])`; all bilingual fields required; snake_case `@map`/`@@map` (`categories`, `products`, `product_images`)
- [X] T007 Create the migration with `npx prisma migrate dev --name catalog_init --create-only`, add by hand `ALTER TABLE "products" ADD CONSTRAINT "products_price_minor_positive" CHECK ("price_minor" > 0);` and `CHECK ("lifespan_min" >= 1 AND "lifespan_min" <= "lifespan_max")` to prisma/migrations/<timestamp>_catalog_init/migration.sql, then apply it with `npm run db:migrate`
- [X] T008 [P] Write tests/unit/money.test.ts first: `minorUnitDigits` is 2 for USD, 0 for JPY, 3 for KWD; `minorToMajor(6500, "USD")` is 65, `minorToMajor(1999, "USD")` is 19.99, `minorToMajor(500, "JPY")` is 500, `minorToMajor(20500, "KWD")` is 20.5; non-integer or negative input throws
- [X] T009 Implement pure `minorUnitDigits(currency)` and `minorToMajor(amountMinor, currency)` in src/lib/money.ts (no `server-only`, no env import) so T008 passes (research R4)
- [X] T010 [P] Write tests/unit/product-schema.test.ts first: a complete product passes; it fails when any `*En`/`*Ar` field is missing or blank, `priceMinor` is 0 or not an integer, there is only one image, image positions have a gap, there are 0 or 7 care tips, the two languages have different numbers of tips, `lifespanMin > lifespanMax`, or the slug is not lowercase kebab-case
- [X] T011 Implement `categorySeedSchema`, `productSeedSchema`, and the `ProductSeed` type (`z.infer`) in src/lib/catalog/product-schema.ts with the rules quoted from data-model.md: slug "Lowercase Latin kebab-case, 3–80 characters"; names "Required, trimmed, 1–80 characters" (category names 1–60); descriptions "Required, 1–2000 characters"; `priceMinor` integer `> 0`; meaning "Required, 1–300 characters"; care tips "1–6 tips each, each tip 1–160 characters; both languages have the same number of tips"; `1 <= lifespanMin <= lifespanMax`; images at least two, positions `1..n` with no gaps, `path` "beginning `/images/products/` and ending `.jpg`", alt "Required, 1–160 characters"
- [X] T012 [P] Implement `isValidSlug(value)` (`^[a-z0-9]+(-[a-z0-9]+)*$`, at most 80 characters) in src/lib/catalog/slug.ts (contracts/routes.md "Responses")
- [X] T013 [P] Create the four categories in prisma/seed-data/categories.ts with the exact slugs, English and Arabic names, and positions from the table in data-model.md
- [X] T014 Source the starter photos: for 4 products (one per category) download 2 freely licensed photos each, crop to 4:5 at 1600 x 2000 px, JPEG quality 80, metadata removed, save as public/images/products/{productSlug}-{position}.jpg; check each by eye for people, hands, and faces (strict); add a "Product photos" table to src/assets/images/CREDITS.md with columns File, Subject, Author, License, Source, Falls short of (research R7, R11; FR-041, FR-046)
- [X] T015 Create prisma/seed-data/products.ts with the 4 starter products (one per category) typed as `ProductSeed[]`: slug, category slug, position, names, descriptions, `priceMinor` in US cents, scent level, meaning, care tips, lifespan, and two images with alt text, all in English and Arabic; no religious occasions in any text (FR-024)
- [X] T016 Implement prisma/seed.ts: load `.env.local`/`.env` like prisma.config.ts, create its own `PrismaClient` with `PrismaPg` (do not import src/lib/db.ts), validate all data with the schemas from src/lib/catalog/product-schema.ts and write nothing if any item fails, upsert categories by `slug`, then for each product run one transaction that upserts the product by `slug` and replaces its images; leave products not in the seed alone; print a one-line summary; disconnect at the end (research R10, FR-040)
- [X] T017 Change the Playwright `webServer.command` to `npx prisma migrate deploy && npm run db:seed && npm run build && npm run start` in playwright.config.ts, and run the seed after `migrate deploy` in tests/e2e/global-setup.ts so a reused dev server also has products (research R6, R10)
- [X] T018 [P] Implement server-only queries in src/lib/catalog/queries.ts, each wrapped in React `cache()`: `getCategories()` ordered by `position`; `getProducts(categorySlug?)` ordered by `position` with images at positions 1 and 2; `getProductBySlug(slug)` with category and all images ordered by `position`, returning `null` when missing; `getProductSlugs()`; `getCategorySlugs()` (data-model.md "Read models")
- [X] T019 [P] Implement `localizeCategory`, `localizeProductCard`, and `localizeProductDetail` plus the types `CategoryView`, `ProductCardView`, `ProductDetailView` in src/lib/catalog/localize.ts; split descriptions into paragraphs on blank lines; these are the only functions that read `*En`/`*Ar` fields (research R1, FR-032)
- [X] T020 [P] Build server component `Price` in src/components/catalog/price.tsx: takes `amountMinor`, reads `env.STORE_CURRENCY`, converts with `minorToMajor`, and formats with next-intl `getFormatter` (`style: "currency"`, `numberingSystem: "latn"`) (contracts/ui-catalog.md, FR-029)
- [X] T021 Mark the Shop navigation item current on `/products/*` too: add an optional extra active prefix to the shop entry in src/lib/nav-items.ts and use it in src/components/layout/nav-link.tsx (contracts/routes.md "Navigation")

**Checkpoint**: `npm run db:seed` loads 4 categories and 4 products; `npm run typecheck`, `npm run lint`, `npm run test` pass.

---

## Phase 3: User Story 1 - Browse the shop and narrow it by category (Priority: P1) 🎯 MVP

**Goal**: The shop page lists every product as a card (photo, name, price), has one address per category, and cards switch to a second photo on hover or keyboard focus.

**Independent Test**: Open `/en/shop` and `/ar/shop` at 360 px and 1280 px: every seeded product appears with a photo, name, and price; each category choice lists exactly its products; hovering a card on desktop swaps its photo (spec US1).

### Tests for User Story 1

- [X] T022 [P] [US1] E2E tests in tests/e2e/shop.spec.ts: every seeded product shows a photo, name, and price on `/en/shop`; category links appear in the order All, Bouquets, Single flowers, Plants, Gift boxes with "All" `aria-current="page"`; choosing a category changes the address to `/en/shop/{slug}`, lists only that category's products (compare against a database query through `sql` in tests/e2e/helpers/users.ts), and survives a reload; "All" restores the full list; hovering a card makes the second photo visible and moving away hides it, with the card's bounding box unchanged; Tab to a card does the same; in a mobile device profile (`devices["Pixel 7"]`: touch, `hover: none`) the second photo stays hidden (`display: none`) and each card is a single link (no first tap spent on the photo); with `reducedMotion: "reduce"` the second photo has no transition; with JavaScript disabled the grid, category links, and card links are present and the category links navigate; `/ar/shop` has `dir="rtl"` and Arabic names; no horizontal scroll at 360 px and 1280 px in both locales; `/en/shop/nothing` returns 404 with the translated page; each card's link points to `/en/products/{slug}`

### Implementation for User Story 1

- [X] T023 [P] [US1] Add `shop.categoriesLabel`, `shop.allProducts`, `shop.categoryDescription` (`{category}`), `shop.empty`, `shop.emptyCategory`, `shop.backToAll` to messages/en.json and messages/ar.json, and remove the placeholder key `shop.body` from both
- [X] T024 [P] [US1] Build `ProductCard` in src/components/catalog/product-card.tsx per contracts/ui-catalog.md: one `Link` (from `@/i18n/navigation`) with class `group` wrapping a 4:5 `bg-muted` photo box, main photo (`next/image` `fill`, `object-cover`, `sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"`, eager with `fetchPriority="high"` when `eager`), hover photo stacked on top (`alt=""`, `aria-hidden`, lazy, `hidden` unless `@media (hover: hover)`, `opacity-0` to `opacity-100` on `group-hover` and `group-focus-visible`, 200 ms, `motion-reduce:transition-none`), name in `font-display` with `break-words`, `Price`, and a visible focus ring (research R9, FR-010 to FR-014)
- [X] T025 [P] [US1] Build `CategoryNav` in src/components/catalog/category-nav.tsx: `<nav>` with translated `aria-label`, a wrapping row (`flex-wrap`, no sideways scroll) of `Link`s for "all" then categories by position, `aria-current="page"` and a non-colour marker on the current one, each at least 44 px tall in `label-caps` (FR-005, FR-008)
- [X] T026 [P] [US1] Build `ProductGrid` in src/components/catalog/product-grid.tsx: a `<ul>` with 2 columns from 360 px, 3 from `sm`, 4 from `lg`; `eager` for the first two cards; when empty show `shop.empty`, or `shop.emptyCategory` with a `shop.backToAll` link to `/shop` when a category is selected (FR-009)
- [X] T027 [US1] Build `ShopView` in src/components/catalog/shop-view.tsx: the page heading (shop title or category name), `CategoryNav`, and `ProductGrid`, taking already-localized categories and products and the current category slug
- [X] T028 [US1] Replace the placeholder in src/app/[locale]/shop/page.tsx: `export const revalidate = 300`, `resolveLocale`, load and localize categories and all products, render `ShopView`, keep `generateMetadata` with `buildPageMetadata` (`href: "/shop"`) (research R6)
- [X] T029 [US1] Create src/app/[locale]/shop/[categorySlug]/page.tsx: `revalidate = 300`, `generateStaticParams` from `getCategorySlugs()`, await `params`, call `notFound()` when `isValidSlug` fails or the category is unknown, render `ShopView` for that category, and `generateMetadata` with the category name as title, `shop.categoryDescription` as description, and `href: "/shop/{slug}"` (contracts/routes.md)
- [X] T030 [P] [US1] Create the loading skeleton in src/app/[locale]/shop/loading.tsx: heading, category row, and eight 4:5 card boxes using `Skeleton` (research R15) — **Superseded during implementation:** the skeletons were built, then removed with their messages, because `loading.tsx` hid prerendered content until JavaScript ran and turned 404s into status 200 (research R15, revised)

**Checkpoint**: US1 is demoable on its own with the starter products; T022 passes.

---

## Phase 4: User Story 2 - View a product in detail (Priority: P1)

**Goal**: Each product has its own page with a photo gallery, name, price, category link, description, and an add-to-cart button that only says ordering is not available yet.

**Independent Test**: Open `/en/products/{slug}` and `/ar/products/{slug}` directly: photos, name, price, category, description, and the button appear; every photo can be viewed; pressing the button leaves the cart unchanged (spec US2).

### Tests for User Story 2

- [X] T031 [P] [US2] E2E tests in tests/e2e/product.spec.ts: selecting a card on `/en/shop` opens that product's page; a product page shows its name as the only `h1`, the same price text as its card on `/en/shop`, its category link, its description, and one thumbnail per photo; selecting each thumbnail by click and by keyboard (Tab, Enter) changes the large photo and sets `aria-current="true"`; the category link opens `/en/shop/{categorySlug}`; pressing "Add to cart" shows the translated unavailable message, sends no network request, and `/en/cart` is unchanged; the language switch on `/en/products/{slug}` opens `/ar/products/{slug}` with Arabic name and `dir="rtl"`; `/en/products/nothing` and `/en/products/Bad_Slug` return 404 with the translated page; the header Shop link has `aria-current="page"` on a product page; no horizontal scroll at 360 px and 1280 px in both locales; the page has hreflang links for `en` and `ar` and an `og:image` meta tag whose absolute URL ends with the product's main photo path

### Implementation for User Story 2

- [X] T032 [P] [US2] Add `product.addToCart`, `product.addToCartUnavailable`, `product.backToCategory` (`{category}`), `product.gallery.label`, `product.gallery.showPhoto` (`{number}`, `{total}`), `product.gallery.position` (`{current}`, `{total}`), and `product.descriptionHeading` to messages/en.json and messages/ar.json
- [X] T033 [P] [US2] Build client component `ProductGallery` in src/components/catalog/product-gallery.tsx: large photo in a 4:5 `bg-muted` box (`next/image` `fill`, `sizes="(min-width: 1024px) 50vw, 100vw"`, first photo eager with `fetchPriority="high"`), a `<ul>` of thumbnail `<button>`s at least 44 px with translated `aria-label` and `aria-current="true"` on the selected one, a visually hidden `role="status"` line announcing the position on change, thumbnails hidden when there is only one photo; labels come in as props (research R12, FR-017)
- [X] T034 [P] [US2] Build client component `AddToCartButton` in src/components/catalog/add-to-cart-button.tsx: `Button` (default variant, `lg`) that on press reveals the unavailable message in a `role="status"` line under it and does nothing else (no request, no storage); label and message come in as props (research R13, FR-019)
- [X] T035 [US2] Create src/app/[locale]/products/[productSlug]/page.tsx: `revalidate = 300`, `generateStaticParams` from `getProductSlugs()`, await `params`, `notFound()` when `isValidSlug` fails or the product is missing, layout per contracts/ui-catalog.md (back link to `/shop/{categorySlug}` with an arrow flipped by `rtl:-scale-x-100`, gallery column, then `h1` name, `Price`, `AddToCartButton`, description paragraphs; stacked on phones with the gallery first), and `generateMetadata` with the product name, the first 160 characters of the description cut at a word boundary, `href: "/products/{slug}"`, and the main photo as the link preview image; for that, add an optional `image: { path, alt }` input to `buildPageMetadata` in src/lib/page-metadata.ts (sets `openGraph.images` and `twitter.card: "summary_large_image"`) and set `metadataBase` from `env.BETTER_AUTH_URL` in `generateMetadata` of src/app/[locale]/layout.tsx so the image URL is absolute (research R17, FR-021)
- [X] T036 [P] [US2] Create the loading skeleton in src/app/[locale]/products/[productSlug]/loading.tsx: 4:5 photo box and text lines using `Skeleton` — **Superseded during implementation:** the skeletons were built, then removed with their messages, because `loading.tsx` hid prerendered content until JavaScript ran and turned 404s into status 200 (research R15, revised)

**Checkpoint**: US1 and US2 both work; T031 passes.

---

## Phase 5: User Story 3 - Learn about the flowers before choosing (Priority: P2)

**Goal**: Every product page shows scent level, meaning, care tips, and how long it lasts, in the same order and layout, in the page's language.

**Independent Test**: Open products from different categories in both languages: each shows all four facts in the same order with translated labels (spec US3).

### Tests for User Story 3

- [X] T037 [P] [US3] Write tests/unit/lifespan.test.ts first: `lifespanMessage(5, 7, "DAY")` returns the range key for days with `{ min: 5, max: 7 }`; `lifespanMessage(2, 2, "WEEK")` returns the single key for weeks with `{ count: 2 }`; every unit maps to its own key; `min > max` throws
- [X] T038 [P] [US3] Add flower info checks to tests/e2e/product.spec.ts: on one product per category, in `/en` and `/ar`, the flower info section has a heading and four terms in the order scent, meaning, care tips, how long it lasts; the scent value is one of the four translated words; the care tips are a list with the seeded number of items; the lifespan text matches the seeded numbers (for example "5–7 days")

### Implementation for User Story 3

- [X] T039 [US3] Implement pure `lifespanMessage(min, max, unit)` in src/lib/catalog/lifespan.ts returning the message key and values (research R14)
- [X] T040 [P] [US3] Add `flowerInfo.title`, `flowerInfo.scentLabel`, `flowerInfo.scent.{none,light,medium,strong}`, `flowerInfo.meaningLabel`, `flowerInfo.careLabel`, `flowerInfo.lifespanLabel`, `flowerInfo.lifespan.single.{day,week,month,year}` (`{count}` plural), and `flowerInfo.lifespan.range.{day,week,month,year}` (`{min}`, `{max}`, plural chosen by `max`) to messages/en.json and messages/ar.json; the Arabic messages cover all six plural forms
- [X] T041 [US3] Build `FlowerInfo` in src/components/catalog/flower-info.tsx: a section with an `h2` and a `<dl>` of four entries always in the order scent, meaning, care tips, lifespan; scent as the translated word plus four decorative dots (`aria-hidden`); care tips as a `<ul>`; lifespan through `lifespanMessage`; a Lucide icon at `strokeWidth={1.25}` (`aria-hidden`) per entry; one column on phones, two from `sm` (contracts/ui-catalog.md, FR-022 to FR-027)
- [X] T042 [US3] Render `FlowerInfo` as the last full-width section of src/app/[locale]/products/[productSlug]/page.tsx

**Checkpoint**: Product pages are complete; T037 and T038 pass.

---

## Phase 6: User Story 4 - Open a shop that already has products in it (Priority: P2)

**Goal**: One step loads at least 12 believable products, at least 3 per category, complete in both languages with at least two photos each, and running it again changes nothing.

**Independent Test**: From an empty database run `npm run db:seed`: the shop lists the products in every category in both languages; run it again and the count is the same (spec US4).

### Tests for User Story 4

- [X] T043 [P] [US4] Write tests/unit/catalog-seed.test.ts: every item in prisma/seed-data/ passes its schema; exactly the four categories from data-model.md; at least 12 products and at least 3 per category; slugs and positions are unique; every image file exists under public/; every image file name appears in src/assets/images/CREDITS.md; no file in public/images/products/ is unused
- [X] T044 [P] [US4] Add a test to tests/e2e/shop.spec.ts that runs `npm run db:seed` again (child process) and checks, through `sql`, that the numbers of categories, products, and product images are unchanged and equal the seed data (FR-040, SC-012); and that `/en/shop` lists at least 12 cards and each category page at least 3 (SC-001)

### Implementation for User Story 4

- [X] T045 [US4] Source photos for at least 8 more products (2 or more each) into public/images/products/ with the same preparation and by-eye check as T014, and add their rows to src/assets/images/CREDITS.md, filling "Falls short of" for any photo that is not the same arrangement as its pair, not flat-lay (bouquets), or off-style (FR-046)
- [X] T046 [US4] Extend prisma/seed-data/products.ts to at least 12 products with at least 3 per category, in a deliberate display order (`position`), with varied scent levels and lifespans (days for cut flowers, months or years for plants), full English and Arabic text, and prices in US cents
- [X] T047 [US4] Run `npm run db:seed` twice against a fresh database and confirm T043 and T044 pass

**Checkpoint**: All four stories work together with the full sample catalog.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T048 [P] Add "Product card" and "Flower info" samples (static sample data, no database read) with translated headings to src/app/[locale]/style-guide/page.tsx and the `styleGuide.*` keys in messages/en.json and messages/ar.json; extend tests/e2e/style-guide.spec.ts to check both samples render in both locales
- [X] T049 [P] Update CLAUDE.md: add the catalog to Project Overview and Architecture (routes, ISR with the database needed at build time, `src/lib/catalog/`, `src/components/catalog/`, photos in `public/images/products/`), `npm run db:seed` under Commands (including that deployments do not seed: after the first production deploy, run `npm run db:seed` once with `DATABASE_URL` pointing at the production database, and again whenever the sample data changes; the shop updates within five minutes), `STORE_CURRENCY` under Environment, and the Principle VIII money rules under Conventions
- [X] T050 Review every new page in `/en` and `/ar` at 360 px and 1280 px for spacing, alignment, image cropping, long names wrapping, and focus rings (Principle VII), and fix what is found
- [X] T051 Run `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run test:e2e`; all must pass, including the existing auth, hero, and style guide suites
- [ ] T052 Walk through specs/004-product-catalog/quickstart.md steps 1 to 15, including the `STORE_CURRENCY=EUR` check, the photo review against CREDITS.md, the error-page check, and the Lighthouse check (SC-007: Largest Contentful Paint at most 2.5 s and Cumulative Layout Shift at most 0.1 on `/en/shop` and one product page, mobile profile, production build); fix anything that misses — **Open:** steps 1 to 9 and 11 to 13 are covered by the e2e tests and a screenshot review; step 10 (EUR) and step 14 (database stopped) were not run by hand; step 15 fails on the development machine (Lighthouse mobile LCP about 5 to 6 s with zero layout shift), and the untouched About page scores the same, so the cause is site-wide script time, not the catalog

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: no dependencies.
- **Foundational (Phase 2)**: needs Setup; blocks every story.
- **US1 (Phase 3)** and **US2 (Phase 4)**: each needs only Foundational; they can run in parallel and each is testable alone.
- **US3 (Phase 5)**: needs US2's product page (T035) to render into.
- **US4 (Phase 6)**: needs only Foundational; its photo sourcing (T045) can start as soon as T014 has set the pattern, alongside any other phase.
- **Polish (Phase 7)**: needs all stories.

### Within Foundational

- T006 → T007 → T016 (schema before migration before seed).
- T011 before T015 and T016; T013, T014, T015 before T016; T016 before T017.
- T009 before T020; T007 before T018 and T019 (they need the generated client types).

### Within Each Story

- Tests are written first and fail before the implementation.
- Messages and components before the page that uses them.

### Parallel Opportunities

- Phase 1: T003, T004, T005 together.
- Phase 2: T008, T010, T012, T013 together once T006 is drafted (T009 follows T008, T011 follows T010); T018, T019, T020 together after T007.
- US1: T022–T026 and T030 together, then T027 → T028 → T029.
- US2: T031–T034 and T036 together, then T035.
- US3: T037, T038, T040 together (T039 follows T037), then T041 → T042.
- US4: T043 and T044 together; T045 in parallel with any code work.

---

## Parallel Example: User Story 1

```bash
# Together:
Task: "E2E tests in tests/e2e/shop.spec.ts"
Task: "Add shop.* keys to messages/en.json and messages/ar.json"
Task: "Build ProductCard in src/components/catalog/product-card.tsx"
Task: "Build CategoryNav in src/components/catalog/category-nav.tsx"
Task: "Build ProductGrid in src/components/catalog/product-grid.tsx"
Task: "Create the loading skeleton in src/app/[locale]/shop/loading.tsx"

# Then in order:
Task: "Build ShopView in src/components/catalog/shop-view.tsx"
Task: "Replace the placeholder in src/app/[locale]/shop/page.tsx"
Task: "Create src/app/[locale]/shop/[categorySlug]/page.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 and Phase 2: schema, helpers, and four starter products.
2. Phase 3: the shop page with categories and the hover photo.
3. Stop and validate US1 with T022 and quickstart steps 1 to 4. Cards link to product pages that do not exist yet, so do not ship before US2.

### Incremental Delivery

1. Setup + Foundational → a seeded database.
2. US1 → browsable shop.
3. US2 → product pages; first shippable catalog.
4. US3 → flower info on every product page.
5. US4 → the full sample catalog (photo sourcing can run alongside steps 2 to 4).
6. Polish → style guide samples, docs, full checks.

---

## Notes

- Messages files are edited by several tasks (T023, T032, T040, T048); when working in parallel, merge those edits carefully and run `npx vitest run tests/unit/messages-parity.test.ts`.
- `npm run build` and `npm run test:e2e` need PostgreSQL running (`docker compose up -d db`).
- No task adds search, filters, sorting, pagination, stock, reviews, cart logic, or admin screens (FR-045).
- Commit after each task or logical group.

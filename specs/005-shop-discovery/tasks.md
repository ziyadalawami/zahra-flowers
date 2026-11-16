# Tasks: Shop Discovery (Occasions, Search, Filters, Home Page)

**Input**: Design documents from `specs/005-shop-discovery/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/routes.md,
contracts/ui-discovery.md, quickstart.md

**Tests**: Included. The plan calls for unit tests on the pure matching, search, price and seed
logic (constitution Principle IV), a content-rule test (SC-008), and e2e specs per story with axe
checks (SC-006, research R17). Existing suites must keep passing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on unfinished tasks)
- **[Story]**: US1 = shop by occasion, US2 = search, US3 = filters, US4 = home page

## Path Conventions

Single Next.js project: `src/`, `prisma/`, `messages/`, `tests/` at the repository root.
- Before writing code, read the Next 16 docs named in research.md (`AGENTS.md`):
  `02-guides/caching-without-cache-components.md`, `03-api-reference/04-functions/unstable_cache.md`
  and `03-api-reference/02-components/form.md` under `node_modules/next/dist/docs/01-app/`.
- Every new message key goes in **both** `messages/en.json` and `messages/ar.json`.
- No literal text in JSX; logical Tailwind utilities only.

---

## Phase 1: Setup (Shared Infrastructure)

- [X] T001 Install `@axe-core/playwright` as a dev dependency in package.json (research R17; no runtime dependency is added)
- [X] T002 [P] Create tests/e2e/helpers/axe.ts exporting `expectNoSeriousA11yIssues(page)`, which runs `AxeBuilder` and fails on violations with impact `serious` or `critical` (SC-006)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Schema, seed data and the shared pure logic every story uses. The shop pages become
dynamic here (research R1), so US2 and US3 only add UI.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Schema and seed

- [X] T003 Extend prisma/schema.prisma (data-model.md):
  - enum `ProductColor { WHITE PINK RED ORANGE YELLOW PURPLE BLUE GREEN }` in that order;
  - model `Occasion` (`@@map("occasions")`): `slug String @unique`, `position Int @unique` ("1–8, fixed display order"), `nameEn`/`nameAr`, `descriptionEn`/`descriptionAr` with snake_case `@map`s, `createdAt`/`updatedAt`, and `products ProductOccasion[]`;
  - model `ProductOccasion` (`@@map("product_occasions")`): `productId` and `occasionId`, both `onDelete: Cascade`, `@@id([productId, occasionId])`, `@@index([occasionId])`;
  - on `Product`: `colors ProductColor[]`, `featured Boolean @default(false)`, `occasions ProductOccasion[]`, `@@index([featured, position])`.
- [X] T004 Create the migration with `npx prisma migrate dev --create-only --name discovery`, then edit its SQL in prisma/migrations/<timestamp>_discovery/migration.sql (data-model.md "Migration notes"):
  1. add `colors` with `DEFAULT '{GREEN}'`;
  2. add `CHECK (cardinality(colors) >= 1)`. If the generated column is not `NOT NULL`, use `CHECK (colors IS NOT NULL AND cardinality(colors) >= 1)` instead, because a CHECK on a missing value passes;
  3. then `ALTER COLUMN colors DROP DEFAULT`.

  Apply it with `npm run db:migrate`.
- [X] T005 [P] Create src/lib/catalog/colors.ts (research R13):
  - `PRODUCT_COLORS`: an ordered readonly array of `{ key, swatch }` for `white, pink, red, orange, yellow, purple, blue, green`;
  - `type ColorKey`, `isColorKey(value)`;
  - `toColorEnum(key)` / `fromColorEnum(value)` mapping to Prisma's `ProductColor`.

  Swatch hex values live only here.
- [X] T006 [P] Create src/lib/catalog/occasions.ts with `OCCASION_SLUGS = ["anniversary", "graduation", "new-baby", "get-well-soon", "thank-you", "congratulations", "sympathy", "just-because"] as const`, `type OccasionSlug` and `isOccasionSlug(value)` (FR-001)
- [X] T007 Extend src/lib/catalog/product-schema.ts:
  - add `occasionSeedSchema`: `position` "1–8", `slug` matching the shared slug rule and one of `OCCASION_SLUGS`, `nameEn`/`nameAr` "required, 1–60 characters", `descriptionEn`/`descriptionAr` "required, 1–240 characters";
  - add to `productSeedSchema`: `colors` (an array of color keys, at least one, no duplicates), `occasionSlugs` (an array of `OCCASION_SLUGS` values, at least one, no duplicates), `featured: z.boolean()`;
  - export the `OccasionSeed` type.
- [X] T008 [P] Create prisma/seed-data/occasions.ts with the eight occasions:
  - positions, slugs and English/Arabic names exactly as in data-model.md "Seed data";
  - a one- or two-sentence description in each language (no birthday or religious wording; Arabic without letter-spacing concerns).
- [X] T009 Add `colors`, `occasionSlugs` and `featured` to every product in prisma/seed-data/products.ts, following the data-model.md assignment table:
  - read `ranunculus-stems` and `keepsake-flower-box` colors from their photos in public/images/products/;
  - exactly the four bouquets are featured;
  - rewrite the `tulip-carnival` English and Arabic descriptions to drop "birthdays" / "أعياد الميلاد" (FR-035).
- [X] T010 Extend prisma/seed.ts (FR-036):
  - parse occasions with `occasionSeedSchema` and assert unique positions and slugs;
  - park existing occasion positions on negative values, then upsert occasions by slug, as categories do;
  - upsert products with `colors` (via `toColorEnum`) and `featured`;
  - inside the same transaction, replace each product's `productOccasion` rows (`deleteMany` by `productId`, then `createMany`);
  - fail if a product references an unknown occasion slug.
- [X] T011 Extend tests/unit/catalog-seed.test.ts:
  - every occasion passes `occasionSeedSchema`, and there are exactly 8 in `OCCASION_SLUGS` order;
  - every product has ≥ 1 color and ≥ 1 occasion;
  - every occasion has ≥ 1 product;
  - exactly 4 products are featured, all with `categorySlug === "bouquets"` (FR-034);
  - Arabic occasion fields contain Arabic script.
- [X] T012 Rewrite `home.hero.slides.peoniesGreen.body` in messages/en.json and messages/ar.json without birthdays (for example "Thank-yous, new beginnings, or just because."), so T015 passes (FR-033)

### Shared pure logic

- [X] T013 [P] Create src/lib/catalog/search-text.ts exporting `normalizeSearchText(text)` (research R4), in this order:
  1. NFKC, then lowercase;
  2. strip U+064B–U+065F, U+0670 and tatweel U+0640;
  3. map `أ إ آ ٱ` → `ا`, `ة` → `ه`, `ى` → `ي`;
  4. collapse whitespace and trim.
- [X] T014 [P] Create tests/unit/search-text.test.ts:
  - case folding ("TULIP" → "tulip");
  - vowel marks: `تُولِيب` ≡ `توليب`;
  - alef forms: `أزهار` ≡ `ازهار`;
  - `وردة` ≡ `ورده`, `زهرى` ≡ `زهري`;
  - tatweel removal;
  - whitespace collapse.
- [X] T015 [P] Create tests/unit/content-rules.test.ts (research R16):
  - scan every string in messages/en.json and messages/ar.json and every text field in prisma/seed-data/*.ts;
  - English forbidden words, matched on word boundaries: `birthday`, `christmas`, `easter`, `halloween`, `eid`, `ramadan`, `hanukkah`, `diwali`, `valentine`;
  - Arabic forbidden phrases, matched on `normalizeSearchText` output: `عيد الميلاد`, `أعياد الميلاد`, `ميلاد`, `رمضان`, `الفصح`, `الكريسماس`, `عيد الفطر`, `عيد الأضحى`, `هالوين`, `عيد الحب`;
  - never match a bare `عيد` (it occurs inside `سعيد`).
- [X] T016 [P] Add `majorToMinor(amountMajor, currency)` to src/lib/money.ts (a non-negative safe integer times `10 ** minorUnitDigits(currency)`, integer-only, throws `RangeError` otherwise), with cases for USD, JPY and KWD in tests/unit/money.test.ts (research R5)
- [X] T017 [P] Create src/lib/catalog/price-input.ts exporting `parseWholeAmount(raw: string | null | undefined): { value: number } | { invalid: true } | null`:
  - `null` for empty or whitespace input;
  - maps Arabic-Indic U+0660–U+0669 and U+06F0–U+06F9 digits to Latin;
  - accepts only `^\d{1,7}$`; anything else is `{ invalid: true }`.

  Write tests/unit/price-input.test.ts covering `"100"`, `"١٠٠"`, `"۱۰۰"`, `" 40 "`, `""`, `"abc"`, `"-5"`, `"9.99"`, `"12345678"`.
- [X] T018 Create src/lib/catalog/shop-query.ts (data-model.md "View and logic types", contracts/routes.md "Shop query string"):
  - types `ShopQuery` and `ProductFacets`, and `EMPTY_QUERY`;
  - `parseShopQuery(params: Record<string, string | string[] | undefined>)`. It never throws, trims `q` and cuts it to 100 characters (`qDisplay`), stores `q` normalized, drops unknown `occasion`/`color` values, de-duplicates them in display order, parses `min`/`max` via `parseWholeAmount` and sets `problems`, and swaps them when `min > max`;
  - `toSearchParams(query)`, writing canonical order `q, occasion, color, min, max`;
  - `isActive(query)` and `countActive(query)`;
  - `toFacets(row)`, where `searchKey = normalize(nameEn) + "\n" + normalize(nameAr)`;
  - `matchesShopQuery(facets, query, currency)`: AND across kinds, OR within occasions and within colors, inclusive price bounds through `majorToMinor`.
- [X] T019 Create tests/unit/shop-query.test.ts:
  - parsing (repeated keys, unknown values dropped, 101-character `q` cut, `min > max` swap, invalid `min` flagged while `max` still applies);
  - `toSearchParams` round trip and canonical order;
  - matching for each kind alone and combined;
  - an Arabic query matching on an English-name product and vice versa;
  - `%`, `_` and `<script>` treated as plain text;
  - a product with no colors never matching a color filter.
- [X] T020 [P] Create tests/unit/search-coverage.test.ts (SC-002): for every product in prisma/seed-data/products.ts, build its facets with `toFacets`, then check that every whole word of `nameEn` (as a query) and every whole word of `nameAr` (as a query) matches that product through `matchesShopQuery`

### Shared data, metadata and shop rendering

- [X] T021 Extend src/lib/catalog/queries.ts (data-model.md "Read models"):
  - add `getShopCatalog(categorySlug?)`, wrapped in `unstable_cache` with key parts including the category, `revalidate: 300` and `tags: ["catalog"]`. It selects only plain fields: `id, slug, position, nameEn, nameAr, priceMinor, colors`, the `category.slug`, `occasions.occasion.slug`, and images with `position <= 2` (`path, altEn, altAr, position`), with no `Date` columns;
  - wrap `getCategories` for the shop in an `unstable_cache` variant the same way.
- [X] T022 [P] Extend src/lib/catalog/localize.ts:
  - add `OccasionView` (`{ slug, name, description }`) and `localizeOccasion(row, locale)`;
  - make `localizeProductCard` accept the `getShopCatalog` row shape as well. Only localize.ts reads `*En`/`*Ar`.
- [X] T023 [P] Extend src/lib/page-metadata.ts with an optional `canonical?: string` (a locale-less path, resolved through `getPathname`) and `robots?: "noindex-follow"`, which produces `robots: { index: false, follow: true }` (research R11). Existing callers are unchanged.
- [X] T024 Make src/app/[locale]/shop/page.tsx dynamic (research R1):
  - remove `revalidate`;
  - accept `searchParams: Promise<…>` and `parseShopQuery` it;
  - load `getShopCatalog()`, build facets, keep the products matching `matchesShopQuery` (currency from `env.STORE_CURRENCY`), and pass `query`, `facets` and `resultCount` to `ShopView`;
  - in `generateMetadata`, when `isActive(query)`, add `robots: "noindex-follow"` and `canonical: "/shop"`.
- [X] T025 Make src/app/[locale]/shop/[categorySlug]/page.tsx dynamic the same way:
  - remove `generateStaticParams` and `revalidate`;
  - keep the slug validation and 404;
  - use `getShopCatalog(slug)`;
  - canonical `/shop/{slug}` when the query is active.
- [X] T026 Update src/components/catalog/shop-view.tsx to take `query: ShopQuery`, `facets: ProductFacets[]` and `resultCount: number`, and to render `data-slot="shop-results"` around the grid. When `isActive(query)` and there are no products, show `data-slot="shop-no-results"` (wording added in US2 and US3); keep `shop-empty` for an empty catalog or category. Do not add filter UI yet.
- [X] T027 Create src/components/catalog/shop-results-shell.tsx (client, `data-slot="shop-results"`; contracts/ui-discovery.md `ShopResultsShell`):
  - a React context exposing `startShopTransition(fn)` and `isPending`, from `useTransition`;
  - it wraps the server-rendered results passed in as `children` and, while pending, sets `aria-busy="true"`, dims them and shows a thin progress bar (150–200 ms fade, none under `motion-reduce`).

  Make `ShopView` render the results through it, replacing the plain `shop-results` wrapper from T026.
- [X] T028 Create src/components/layout/pending-link-indicator.tsx (client; research R18): reads `useLinkStatus()` from `next/link`; after a 100 ms delay it shows a thin animated bar under the link text (`aria-hidden`, no animation under `motion-reduce`). Render it inside the link in src/components/layout/nav-link.tsx, so header and mobile menu links show it while a dynamic page loads (constitution III).
- [ ] T029 Run `npx playwright test tests/e2e/shop.spec.ts tests/e2e/product.spec.ts` and fix any regression caused by the dynamic shop routes (404 status for unknown categories must stay)

**Checkpoint**:
- `npm run db:seed` fills occasions, colors, links and featured marks.
- `/en/shop?q=tulip&color=pink` returns correctly filtered HTML with no UI changes.
- Unit tests pass.
i
---

## Phase 3: User Story 1 - Shop by occasion (Priority: P1) 🎯 MVP

**Goal**: An "Occasions" item in the navigation leads to an overview of eight illustrated
occasions, each with its own page of products.

**Independent Test**: In both languages, open Occasions from the header, open every occasion, and
check it lists exactly its sample products. `tulip-carnival` appears under thank you and under
congratulations. `/en/occasions/birthday` returns 404.

### Tests for User Story 1

- [ ] T030 [P] [US1] Create tests/e2e/occasions.spec.ts covering Story 1's acceptance scenarios 1–6 and the edge cases:
  - the nav item between Shop and About on desktop and in the mobile menu;
  - 8 tiles in fixed order, in en and ar;
  - each occasion page's product slugs equal the seed assignments (import from prisma/seed-data);
  - `aria-current` on "Occasions" on the overview and occasion pages;
  - the language switch keeps the occasion;
  - a 404 status for `/en/occasions/birthday` and `/en/occasions/Bad_Slug`;
  - hreflang links present;
  - `occasion-hero` is the first visual on the overview and on each occasion page, and on an occasion page it shows the first product's main photo;
  - `expectNoSeriousA11yIssues` on the overview and one occasion page in both locales.
- [ ] T031 [P] [US1] Add a test to tests/unit/catalog-seed.test.ts asserting every seeded occasion slug has an entry in `OCCASION_ILLUSTRATIONS` (import from src/components/decor/occasions/index.ts)

### Implementation for User Story 1

- [ ] T032 [US1] Add `getOccasions()`, `getOccasionBySlug(slug)`, `getOccasionSlugs()` and `getProductsByOccasion(slug)` to src/lib/catalog/queries.ts. Use React `cache`, order by `position`, and for products include images with `position <= 2`, as `getProducts` does.
- [ ] T033 [P] [US1] Create the illustrations in src/components/decor/occasions/, drawn per research R14:
  - one file per slug, all on a 160×120 viewBox, built from simple shapes;
  - theme utilities only (`fill-primary`, `fill-leaf`, `fill-accent`, `fill-secondary`, `stroke-foreground/70`), no hex values;
  - `aria-hidden`, and nothing that depends on reading direction;
  - no people, hands, faces or religious symbols (sympathy uses a lily with leaves, never a candle).

  Files: anniversary.tsx (two interlinked rings wrapped in a rose stem), graduation.tsx (a mortarboard resting on a bouquet), new-baby.tsx (a rattle among small blossoms).
- [ ] T034 [P] [US1] In the same style as T033, create get-well-soon.tsx (a teacup with a sprig), thank-you.tsx (a ribbon-tied posy) and congratulations.tsx (confetti petals around a star-shaped bloom) in src/components/decor/occasions/
- [ ] T035 [P] [US1] In the same style as T033, create sympathy.tsx (a single white lily with leaves) and just-because.tsx (a daisy in a small pot) in src/components/decor/occasions/
- [ ] T036 [US1] Create src/components/decor/occasions/index.ts exporting `OCCASION_ILLUSTRATIONS: Record<OccasionSlug, ComponentType<{ className?: string }>>`, and src/components/decor/occasions/occasion-illustration.tsx (`{ slug, className? }`)
- [ ] T037 [P] [US1] Create src/components/occasions/occasion-tile.tsx (`data-slot="occasion-tile"`):
  - one `Link` to `/occasions/{slug}` with a card background;
  - the illustration above the name, which uses `font-display` in Latin and Amiri heading through `:lang(ar)`;
  - a hover and focus-visible lift at 150–200 ms, disabled under `motion-reduce`;
  - the accessible name is the occasion name.
- [ ] T038 [P] [US1] Create src/components/occasions/occasion-hero.tsx (`data-slot="occasion-hero"`; research R14, constitution VII): a large `next/image`, full width, `aspect-[16/9] lg:aspect-[21/8]`, `object-cover`, `priority`, with props `{ src: StaticImageData | string, alt: string }`. It is the main visual of the overview and of every occasion page.
- [ ] T039 [US1] Create src/components/occasions/occasion-grid.tsx (`data-slot="occasion-grid"`): a list of `OccasionTile`, two columns from 360 px, four from `lg`
- [ ] T040 [US1] Add the message keys to messages/en.json and messages/ar.json:
  - `nav.occasions`;
  - `occasions.title`, `occasions.description`, `occasions.intro`, `occasions.bannerAlt` (describes `hero/dark-bouquet.jpg`: chrysanthemums, dahlias and roses on dark fabric);
  - `occasions.pageDescription` (with `{occasion}`);
  - `occasions.empty`, `occasions.backToShop` (contracts/ui-discovery.md "Message keys").
- [ ] T041 [US1] Create src/app/[locale]/occasions/page.tsx: `revalidate = 300`, `resolveLocale`, then `OccasionHero` with the statically imported `@/assets/images/hero/dark-bouquet.jpg` and `occasions.bannerAlt`, a `PageSection` heading with intro, then `OccasionGrid` from `getOccasions()` mapped through `localizeOccasion`, and `generateMetadata` via `buildPageMetadata({ href: "/occasions" })`
- [ ] T042 [US1] Create src/app/[locale]/occasions/[occasionSlug]/page.tsx:
  - `revalidate = 300` and `generateStaticParams` from `getOccasionSlugs()`;
  - `isValidSlug` plus a lookup, else `notFound()` (FR-008);
  - it opens with `OccasionHero` showing the first product's main photo and its alt text, or the overview banner when the occasion has no products (FR-006);
  - the heading is the occasion name and the description sits below it;
  - `ProductGrid` of `getProductsByOccasion`, or `data-slot="occasion-empty"` with `occasions.empty` and a link to `/shop`;
  - metadata titled with the occasion name, description from `occasions.pageDescription`, href `/occasions/{slug}`;
  - no `loading.tsx`.
- [ ] T043 [US1] Add `{ href: "/occasions", labelKey: "occasions" }` between Shop and About in `NAV_ITEMS` in src/lib/nav-items.ts, and confirm the mobile menu and `isNavItemActive` pick it up (FR-007)
- [ ] T044 [US1] Run tests/e2e/occasions.spec.ts and tests/e2e/layout.spec.ts (the nav item count changed) and fix any failures

**Checkpoint**: US1 is fully usable and testable on its own; this is the MVP.

---

## Phase 4: User Story 2 - Find a product by name (Priority: P1)

**Goal**: A search box in the header (an icon toggle on phones) leads to the shop showing name
matches in either language, with the query, a count, and a no-results state.

**Independent Test**: Search an English name word on `/en` and an Arabic name word on `/ar`;
both find the product. A nonsense query shows the no-results message.

### Tests for User Story 2

- [ ] T045 [P] [US2] Create tests/e2e/search.spec.ts covering Story 2's scenarios 1–7 and the edge cases:
  - desktop box and phone toggle (390 px viewport);
  - `tulip` on /en and `توليب` on /ar;
  - `تُوليب` and `التوليب` variants;
  - an Arabic query on /en finding the product with its English card name;
  - no-results text repeating the query, plus a "Clear all" link;
  - the box keeps the query on /shop;
  - an empty query shows all products;
  - a 150-character query doesn't break the page;
  - `<script>` is shown as text;
  - the copied URL reproduces the results;
  - in a `javaScriptEnabled: false` context, the search still works (desktop box and phone `details` toggle);
  - `expectNoSeriousA11yIssues` on `/en/shop?q=tulip` and `/ar/shop?q=توليب`.

### Implementation for User Story 2

- [ ] T046 [US2] Add the message keys `search.label`, `search.placeholder`, `search.submit`, `search.open`, `search.chip` (with `{query}`), `search.noResults` (with `{query}`), `filters.resultCount` (ICU plural), `filters.clearAll` and `filters.remove` (with `{label}`) to messages/en.json and messages/ar.json (Arabic plural forms for zero, one, two, few, many and other)
- [ ] T047 [P] [US2] Create src/components/layout/search-box.tsx (client, `data-slot="search-box"`, research R8):
  - a plain GET `<form action={getPathname({ locale, href: "/shop" })}>` (research R8). Before hydration it submits natively; after hydration, `onSubmit` prevents the default and calls `router.push` from `@/i18n/navigation` inside `startTransition`;
  - an input `name="q"`, `type="search"`, `maxLength={100}`, `enterKeyHint="search"`, with `aria-label` and placeholder from messages;
  - a lucide `Search` icon submit button at `strokeWidth={1.25}` with a translated `aria-label`; while the transition is pending, it shows a spinner and `aria-busy="true"` (R18);
  - prefilled from `useSearchParams().get("q")` only when `usePathname()` is `/shop` or starts with `/shop/`;
  - `variant: "inline" | "panel"`.
- [ ] T048 [P] [US2] Create src/components/layout/header-search-toggle.tsx (`data-slot="search-toggle"`):
  - a `<details>` whose `<summary>` is a 44 px icon button named `search.open`;
  - when open, a full-width row under the header containing `SearchBox variant="panel"`;
  - a tiny client child that focuses the input on toggle open;
  - hide the default marker; logical utilities only.
- [ ] T049 [US2] Update src/components/layout/site-header.tsx:
  - at `lg+`, render `SearchBox variant="inline"` in the header row, inside `<Suspense>` with an identical empty search form as the fallback;
  - below `lg`, render `HeaderSearchToggle` before the cart link;
  - keep the header height and RTL mirroring.
- [ ] T050 [US2] Create src/components/catalog/active-filters.tsx (server, `data-slot="active-filters"`), shown when `isActive(query)`:
  - the translated result count in an `aria-live="polite"` region;
  - a removable search chip (`search.chip`) linking to the same path without `q`;
  - a `data-slot="filters-clear"` link labelled `filters.clearAll` to `basePath`.

  Chips and "Clear all" render `PendingLinkIndicator` inside their links.

  Chips are built from `toSearchParams` so later filter chips plug in.
- [ ] T051 [US2] Wire `ActiveFilters` into src/components/catalog/shop-view.tsx, and fill `shop-no-results` with `search.noResults` (when `q` is set) plus the "Clear all" link
- [ ] T052 [US2] Make src/components/layout/language-switch.tsx keep the current query string (research R10): read it with `useSearchParams` in a child inside `<Suspense>`, whose fallback is the same switch without the query
- [ ] T053 [US2] Run tests/e2e/search.spec.ts, tests/e2e/language.spec.ts and tests/e2e/responsive.spec.ts, and fix any failures

**Checkpoint**: US1 and US2 work independently.

---

## Phase 5: User Story 3 - Narrow the shop with filters (Priority: P2)

**Goal**: Filters for category, occasion, color and price on the shop and category pages.
Instant on desktop; a "Show N products" sheet on phones; everything works without JavaScript.

**Independent Test**: On `/en/shop` and `/ar/shop`, at desktop and phone sizes and with
JavaScript off, apply each filter alone and in combination, and confirm the exact matching
products, the chips, "Clear all", and Back and Forward.

### Tests for User Story 3

- [ ] T054 [P] [US3] Create tests/e2e/filters.spec.ts covering Story 3's scenarios 1–10 and the edge cases. Compute expected product slugs from prisma/seed-data with `matchesShopQuery` rather than hard-coding them.
  - Desktop:
    - ticking a color updates the URL and the grid without a full reload (assert no `load` event);
    - occasion OR, color OR, AND across kinds, inclusive price;
    - `min > max` swapped;
    - an `abc` price shows `filters.priceInvalid` while the other filters still apply;
    - Arabic-Indic digits accepted;
    - unknown values in the URL ignored;
    - category links keep the other filters;
    - chip removal and "Clear all" (keeping the category on a category page);
    - Back and Forward restore states.
  - Phone (390 px):
    - the sheet draft doesn't change the page behind it;
    - "Show N products" equals the resulting count;
    - Escape and the overlay discard the draft;
    - focus returns to the "Filters" trigger.
  - Without JavaScript: the inline `details` panel and "Apply" give correct results.
  - SEO: a filtered page has `noindex,follow` and a canonical link to the plain path.
  - Hand-written expectations: besides the computed ones, at least three combinations list their expected product slugs literally, so a wrong matcher cannot pass (for example `color=green` gives exactly the three plants, and `occasion=sympathy` gives exactly `blush-rose-posy`; take the final values from data-model.md's assignment table).
  - Timing (SC-004): on the production build, filtered results appear within 1 s of a change (a loose check measured from the click to the grid update).
  - Accessibility: `expectNoSeriousA11yIssues` with filters active and with the sheet open, in en and ar.

### Implementation for User Story 3

- [ ] T055 [P] [US3] Add src/components/ui/sheet.tsx: the shadcn sheet on `radix-ui` Dialog, restyled with theme tokens. Its side prop is `"end"`, implemented with `inset-y-0 end-0` and a slide-in from the inline end that respects RTL and `motion-reduce`. The close button's label comes in as a prop. Add an example to the style guide in src/components/style-guide/ with translated `styleGuide.*` keys.
- [ ] T056 [P] [US3] Create src/components/catalog/color-swatch.tsx: a 1.25rem circle using `PRODUCT_COLORS[key].swatch` through an inline `style` background, with a `border-border` outline, `aria-hidden`
- [ ] T057 [US3] Add the message keys to messages/en.json and messages/ar.json:
  - `filters.open`, `filters.title`, `filters.close`, `filters.apply`;
  - `filters.showCount` (ICU plural);
  - `filters.occasion`, `filters.color`;
  - `filters.price`, `filters.priceMin`, `filters.priceMax`;
  - `filters.priceHint` ("Whole amounts in {currency}"), `filters.priceInvalid`, `filters.noResults`;
  - `catalog.colors.{white,pink,red,orange,yellow,purple,blue,green}`.
- [ ] T058 [US3] Create src/components/catalog/shop-filters.tsx (client, `data-slot="shop-filters"`; contracts/ui-discovery.md and research R5–R6). Props: `{ query, facets, occasions, currency, basePath, mode: "instant" | "draft", onDraftChange?, idPrefix }`. It is a GET `<form action={basePath}>` containing:
  - a hidden `q` when set;
  - an occasion fieldset with native checkboxes `name="occasion"`;
  - a color fieldset with native checkboxes `name="color"`, each label holding a `ColorSwatch` and the translated name;
  - a price fieldset with `min`/`max` `<input type="text" inputMode="numeric" maxLength={7} autoComplete="off">`, with `aria-describedby` hint, and `aria-invalid` plus the `filters.priceInvalid` text when `query.problems` flags it;
  - a `data-slot="filters-apply"` submit button.

  Behaviour:
  - `instant` mode after hydration: hide Apply; on checkbox change, or price Enter or blur, call `router.push(\`${pathname}?${toSearchParams(next)}\`, { scroll: false })` from `@/i18n/navigation` inside `startTransition`, and start that transition through `startShopTransition` from the `ShopResultsShell` context, so the results get the pending state.
  - `draft` mode: only update local state through `onDraftChange`.
  - Unique ids come from `idPrefix`.
- [ ] T059 [US3] Create src/components/catalog/mobile-filters.tsx (client, `data-slot="mobile-filters"`; research R7).
  - Before hydration (`useSyncExternalStore` hydration flag): render a `<details>` whose `<summary>` is the trigger, labelled `filters.open` with a `countActive` badge, wrapping `ShopFilters mode="instant"`.
  - After hydration: render the identical trigger as `SheetTrigger`, and a `Sheet` (`side="end"`, title `filters.title`) holding `ShopFilters mode="draft"` seeded from `query`.
  - The footer button `data-slot="filters-show"` reads `filters.showCount` with the count from `facets.filter(f => matchesShopQuery(f, draft, currency)).length`; pressing it pushes `toSearchParams(draft)` and closes the sheet.
  - Every other close (button, Escape, overlay) resets the draft to `query`.
  - Radix returns focus to the trigger.
- [ ] T060 [US3] Update src/components/catalog/category-nav.tsx to take `preserveQuery: string` and append it to every category link and to "all" (research R9); render `PendingLinkIndicator` inside each link (R18)
- [ ] T061 [US3] Extend src/components/catalog/active-filters.tsx with chips for each occasion (translated name), each color (swatch plus name), and the price range (formatted through `Price` with major-to-minor conversion; "from", "up to" or "between" wording via new `filters.priceFrom`, `filters.priceUpTo` and `filters.priceBetween` keys in both message files). Each chip is a link without that value.
- [ ] T062 [US3] Update src/components/catalog/shop-view.tsx layout:
  - at `lg+`, a 16rem filter column at the inline start (`ShopFilters mode="instant"`), with results beside it;
  - below `lg`, `MobileFilters` and `ActiveFilters` above the grid;
  - the filters and results all sit inside `ShopResultsShell`, so both modes share its pending state;
  - pass `preserveQuery` to `CategoryNav`;
  - fill `shop-no-results` with `filters.noResults` when no search is active.

  Pass occasions (from `getOccasions` plus `localizeOccasion`) and `env.STORE_CURRENCY` down from both shop pages in src/app/[locale]/shop/page.tsx and src/app/[locale]/shop/[categorySlug]/page.tsx.
- [ ] T063 [US3] Run tests/e2e/filters.spec.ts and tests/e2e/shop.spec.ts and fix any failures

**Checkpoint**: US1–US3 work independently.

---

## Phase 6: User Story 4 - A home page that sells (Priority: P2)

**Goal**: The home page shows the hero slider, then up to four featured products, then the eight
occasion tiles.

**Independent Test**: In both languages, at phone and desktop sizes, `/` shows the three
sections in order. The featured products are exactly the four seeded bouquets, and every card
and tile links correctly.

### Tests for User Story 4

- [ ] T064 [P] [US4] Create tests/e2e/home.spec.ts covering Story 4's scenarios 1–5:
  - section order: hero, `home-featured`, `home-occasions`;
  - featured slugs equal the seeded featured products in position order (at most 4);
  - the "view all" links go to /shop and /occasions;
  - 8 tiles linking to their pages;
  - no slide text matching /birthday/i or `ميلاد` in either locale;
  - `expectNoSeriousA11yIssues` in en and ar.

### Implementation for User Story 4

- [ ] T065 [US4] Add `getFeaturedProducts(limit = 4)` (`featured: true`, ordered by `position`, `take: limit`, images with `position <= 2`, React `cache`) to src/lib/catalog/queries.ts
- [ ] T066 [US4] Add the message keys `home.featured.title` ("Featured bouquets" / Arabic equivalent), `home.featured.viewAll`, `home.occasions.title` and `home.occasions.viewAll` to messages/en.json and messages/ar.json
- [ ] T067 [P] [US4] Create src/components/home/featured-products.tsx (`data-slot="home-featured"`): returns `null` for an empty list; otherwise a section heading, `ProductGrid`, and an outline `Button asChild` link to `/shop` with `PendingLinkIndicator` inside
- [ ] T068 [P] [US4] Create src/components/home/shop-by-occasion.tsx (`data-slot="home-occasions"`): a section heading, `OccasionGrid`, and a link to `/occasions`
- [ ] T069 [US4] Update src/app/[locale]/page.tsx:
  - `export const revalidate = 300`;
  - load `getFeaturedProducts()` and `getOccasions()`;
  - render `HeroSlider`, `FeaturedProducts` and `ShopByOccasion` in that order, localized with `localizeProductCard` and `localizeOccasion`.
- [ ] T070 [US4] Run tests/e2e/home.spec.ts and tests/e2e/home-hero.spec.ts and fix any failures

**Checkpoint**: All four stories work.

---

## Phase 7: Polish & Cross-Cutting Concerns

- [ ] T071 [P] Update CLAUDE.md:
  - Project Overview: add the discovery feature (005) and remove "no search, filters" from the "not yet" list;
  - Architecture: a "Discovery" entry covering `/occasions`, the dynamic shop routes with `unstable_cache` (replacing the claim that the shop pages are prerendered), `shop-query.ts` as the single matcher, search normalization, and filter progressive enhancement;
  - Folders: add `src/components/occasions/` and `src/components/decor/occasions/`;
  - the production `db:seed` reminder for this feature.
- [ ] T072 [P] Check `/en/style-guide` and `/ar/style-guide` show the sheet example correctly, and run tests/e2e/style-guide.spec.ts
- [ ] T073 Remove the temporary Sync Impact Report comment from the top of .specify/memory/constitution.md before committing (constitution v1.3.0 amendment)
- [ ] T074 Run `npm run typecheck`, `npm run lint` and `npm run test`, and fix every failure (including messages-parity and no-physical-direction-classes)
- [ ] T075 Run the full `npm run test:e2e` against a production build and fix every failure
- [ ] T076 Walk through specs/005-shop-discovery/quickstart.md by hand in both languages at 390 px and 1280 px, including the no-JavaScript steps, and confirm SC-001 (any occasion in ≤ 2 clicks from home) and SC-004 (results in < 1 s)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none.
- **Foundational (Phase 2)**: after Setup; blocks every story.
- **US1 (Phase 3)**: after Foundational.
- **US2 (Phase 4)**: after Foundational. Independent of US1.
- **US3 (Phase 5)**: after Foundational. It extends `active-filters.tsx` from US2 (T050), so do US2 first, or create that file in US3 if working on US3 alone. It uses `getOccasions` from US1 (T032).
- **US4 (Phase 6)**: after Foundational. It reuses `OccasionGrid` (T039) and `getOccasions` (T032) from US1.
- **Polish (Phase 7)**: after the stories you ship.

### Within Foundational

T003 → T004 → (T005, T006 in parallel) → T007 → (T008, T009) → T010 → T011.
T013, T016 and T017 can run in parallel. T014 and T015 need T013. T018 needs T005, T006, T013,
T016 and T017. T019 and T020 need T018. T021 needs T004. T024 and T025 need T018, T021, T022 and
T023. T026 needs T018, and T027 needs T026. T028 is independent. T029 comes last.

### Within Each Story

Write the e2e spec first and see it fail, then queries → messages → components → pages → run
the specs.

### Parallel Opportunities

- Setup: T002 alongside T001's install.
- Foundational: T005, T006, T008, T013, T014 and T015 (after T013), T016, T017, T020 (after T018), T022, T023 and T028.
- US1: T030, T031, the three illustration batches T033–T035, T037 and T038.
- US2: T045, T047 and T048.
- US3: T054, T055 and T056.
- US4: T064, T067 and T068.
- With two developers after Foundational: one takes US1 then US4, the other US2 then US3.

---

## Parallel Example: User Story 1

```text
Task: "T030 [US1] Create tests/e2e/occasions.spec.ts"
Task: "T033 [US1] Illustrations anniversary, graduation, new-baby in src/components/decor/occasions/"
Task: "T034 [US1] Illustrations get-well-soon, thank-you, congratulations in src/components/decor/occasions/"
Task: "T035 [US1] Illustrations sympathy, just-because in src/components/decor/occasions/"
Task: "T037 [US1] OccasionTile in src/components/occasions/occasion-tile.tsx"
```

## Parallel Example: User Story 3

```text
Task: "T054 [US3] Create tests/e2e/filters.spec.ts"
Task: "T055 [US3] Add src/components/ui/sheet.tsx"
Task: "T056 [US3] Create src/components/catalog/color-swatch.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1 only)

1. Phase 1 Setup, then Phase 2 Foundational (schema, seed, shared logic, dynamic shop).
2. Phase 3: occasions overview, occasion pages and the nav item.
3. **Stop and validate**: run tests/e2e/occasions.spec.ts and quickstart step 1.

### Incremental Delivery

1. Foundation, then US1 (occasions): demo.
2. Add US2 (search): demo. Search already works through the URL from Foundational; US2 adds the box.
3. Add US3 (filters): demo on phone and desktop, with and without JavaScript.
4. Add US4 (home page): the storefront is complete.
5. Polish, then merge.

---

## Notes

- Commit after each task or logical group with Conventional Commits (`feat:`, `test:`,
  `docs:` …).
- After deploying, run `npm run db:seed` once against production (quickstart "Production note").
- Don't add `loading.tsx` to `/shop`, `/occasions` or `/products` (004 research R15).
- Keep Arabic free of letter-spacing; occasion names in tiles use the Arabic heading font through
  `:lang(ar)`.

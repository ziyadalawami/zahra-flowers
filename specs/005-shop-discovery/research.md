# Research: Shop Discovery (Occasions, Search, Filters, Home Page)

Phase 0 output for [plan.md](./plan.md). Each entry records a decision, why it was made, and what
else was considered. Sources checked: Next 16.4.6 docs in `node_modules/next/dist/docs/`
(`02-guides/caching-without-cache-components.md`, `03-api-reference/04-functions/unstable_cache.md`,
`03-api-reference/02-components/form.md`), the existing catalog code (`src/lib/catalog/`,
`src/app/[locale]/shop/`), and 004 research R6 and R15.

## R1. Rendering the shop with filters in the address

**Decision**: `/shop` and `/shop/{categorySlug}` become dynamic pages: they read `searchParams`
and filter on the server for every request. Their catalog reads go through `unstable_cache`
(five-minute `revalidate`, tag `catalog`), so a request costs one in-memory filter, not a database
query. `generateStaticParams` and `export const revalidate` are removed from these two routes.
Occasion pages, the occasions overview, the home page and product pages stay prerendered with
`revalidate = 300`, as in 004 R6.

**Rationale**: Filters and search must work without JavaScript (FR-026) and be shareable links
(FR-025), so the server must produce the filtered HTML from the query string. The project does
not use Cache Components; without them, reading `searchParams` makes a route dynamic. With tens
of products, server rendering is fast and well within SC-004's one second. The docs still
recommend `unstable_cache` for non-`fetch` data when Cache Components are off.

**Alternatives considered**:
- *Keep `/shop` static and have `src/proxy.ts` rewrite filtered requests to a hidden dynamic route*:
  this keeps the unfiltered shop on the CDN, but adds a second route that must render identically,
  plus rewrite rules to test. Not worth it at this size; revisit if shop traffic grows.
- *Filter only in the browser*: fails FR-026 (no JavaScript) and makes the first paint wrong for
  shared links.
- *Turn on Cache Components (`use cache`)*: a project-wide change to every route's caching model;
  out of proportion for one feature.

## R2. Where matching happens

**Decision**: Matching is one pure function, `matchesShopQuery(facets, query)`, in
`src/lib/catalog/shop-query.ts`. The server loads all products of the page's category (cached,
R1), keeps the matches, and renders them. The same function runs in the browser for the phone
panel's live "Show N products" count (FR-027), over a compact facet list the page passes down:
`{ id, categorySlug, occasionSlugs, colors, priceMinor, searchKey }` per product.

**Rationale**: One function means the server's results and the panel's count can never disagree
(SC-003). Pure functions are unit-testable without a database (constitution IV). The facet list
for tens of products is a few kilobytes. In-memory matching also sidesteps Arabic normalization
in SQL (R4).

**Alternatives considered**: Prisma `where` clauses with `contains`/`hasSome` (search would need
normalized shadow columns, and the browser count would need its own logic or a round trip);
asking the server for the count on every tap in the panel (a request per change, and no count
before hydration finishes).

**Scale note**: in-memory filtering is right for hundreds of products. At thousands, move
matching into SQL with normalized name columns; the function's contract stays the same.

## R3. Query string format

**Decision**: Parameters, all optional: `q` (text, at most 100 characters after trimming),
`occasion` (repeatable occasion slug), `color` (repeatable color key), `min` and `max` (whole
amounts in major units, e.g. dollars). The category stays in the path (`/shop/{slug}`), not in
the query. Parsing is `parseShopQuery(searchParams)`: it never throws, drops unknown occasion
slugs and colors (FR-028), and returns per-field problems (`minInvalid`, `maxInvalid`) so the
form can show the "whole amounts only" hint (FR-022). Serializing is `toSearchParams(query)`,
which writes values in fixed order (occasion and color in their display order), so equal filters
always produce the same address.

**Rationale**: Short, readable, shareable links (FR-025). Major units in the address are what a
visitor types; conversion to minor units happens on the server (R5). Keeping the category in the
path reuses the existing category pages (FR-017).

**Alternatives considered**: a single comma-separated `occasion=a,b` parameter (native form
checkboxes submit repeated keys, so repeated keys work without JavaScript); `category` as a query
parameter (would duplicate the category routes).

## R4. Search normalization

**Decision**: `normalizeSearchText(text)` in `src/lib/catalog/search-text.ts`, applied to both
product names and the query:
1. Unicode NFKC, then lowercase.
2. Remove Arabic short vowels and marks (U+064B–U+065F, U+0670) and tatweel (U+0640).
3. Map `أ إ آ ٱ` → `ا`, `ة` → `ه`, `ى` → `ي`.
4. Collapse runs of whitespace into one space and trim.

Each product's `searchKey` is `normalize(nameEn) + "\n" + normalize(nameAr)`; a product matches
when its `searchKey` includes the normalized query. Matching is a plain substring check, so `%`,
`_` and markup in the query are just characters (FR-015). React escapes the query when it is
shown back.

**Rationale**: Covers FR-012 exactly. A separator that cannot appear in a normalized query (the
newline) stops a match from spanning the English and Arabic names.

**Alternatives considered**: PostgreSQL `unaccent` and full-text search (needs an extension and
custom Arabic rules; overkill for name-only search); fuzzy matching (out of scope per Assumptions).

## R5. Price fields and digits

**Decision**: Price inputs are `<input type="text" inputMode="numeric" autocomplete="off">`
with a maximum length of 7. `parseWholeAmount(raw)` turns Arabic-Indic (U+0660–U+0669) and
Eastern Arabic-Indic (U+06F0–U+06F9) digits into Latin ones, trims, and accepts only `^\d{1,7}$`.
A new `majorToMinor(amountMajor, currency)` in `src/lib/money.ts` multiplies by
`10 ** minorUnitDigits(currency)` using integers only (constitution VIII). If both ends are set
and `min > max`, they are swapped. Bounds are inclusive.

**Rationale**: `type="number"` rejects Arabic-Indic digits in Chromium and allows decimals and
exponents, which conflicts with FR-022 and FR-023. Seven digits keeps `majorToMinor` far inside
safe integers for any currency.

**Alternatives considered**: `type="number"` with a `pattern` (inconsistent across browsers for
non-Latin digits); taking amounts in minor units in the address (unfriendly links).

## R6. Desktop filters: instant updates

**Decision**: The filter form is a client component wrapping a real GET `<form>` whose action is
the current path. Without JavaScript, an "Apply" button submits it (FR-026). After hydration, the
Apply button is hidden, and each checkbox change (or a price field's Enter or blur) calls
`router.push(pathname + "?" + toSearchParams(next), { scroll: false })` from `@/i18n/navigation`
inside `startTransition`. While the transition is pending, the results region gets `aria-busy`
and a dimmed state with a small progress bar (constitution III loading state). Using `push`
rather than `replace` gives each change a history entry, so Back and Forward step through filter
states (FR-025). A polite live region announces the new count.

**Rationale**: Native form fields are the only controls that submit without JavaScript.
`startTransition` keeps the current results on screen until the new ones arrive, instead of a
blank flash; 004 R15 rules out `loading.tsx` on these routes.

**Alternatives considered**: `router.replace` (Back would leave the shop rather than undo a
filter); `next/form` for the filter form (it only submits on submit, not on every change, so it
adds nothing here; it is used for search, R8).

## R7. Phone filter panel

**Decision**: Below the `lg` breakpoint, the filters live in a panel opened by a "Filters (n)"
button.
- **Before hydration or without JavaScript**: the button is the `<summary>` of a `<details>`
  element, and the panel expands inline above the grid with the same form and an "Apply"
  button. No script is needed to open it, use it or submit it.
- **After hydration**: the same trigger opens a side sheet built on Radix Dialog (already
  installed through `radix-ui`), added as `src/components/ui/sheet.tsx` (shadcn sheet, RTL-aware:
  it slides from the inline end). The sheet holds a draft copy of the query; changes do not touch
  the page behind it. The footer button reads "Show {count} products", with the count from
  `matchesShopQuery` over the facet list (R2), and pressing it pushes the draft and closes the
  sheet. Closing any other way (close button, Escape, overlay) drops the draft. Radix returns focus
  to the trigger.

The trigger looks the same in both states, so nothing shifts when the page hydrates.

**Rationale**: Meets FR-027 when scripts run and FR-026 when they do not, with no new dependency.
Radix Dialog already provides focus trapping, Escape, outside-click and focus return.

**Alternatives considered**: a sheet only (does not open without JavaScript); `<details>` only
(no focus trap, no overlay, no "discard on close").

## R8. Header search

**Decision**: `SearchBox` is a client component wrapping a plain GET `<form>` with
`action={getPathname({ locale, href: "/shop" })}` and one input `name="q"` (`type="search"`,
`maxLength={100}`, `enterKeyHint="search"`, translated label). Before hydration the form
submits natively. After hydration, `onSubmit` prevents the default and calls `router.push` inside
`startTransition`, so the submit button can show a pending state while the dynamic shop renders
(R18). `next/form` was considered, but it exposes no pending state for string actions. The input is prefilled
from `useSearchParams().get("q")` only when the path is `/shop` or `/shop/...`; because the header
is in the static layout, the box is wrapped in `<Suspense>` with an identical empty box as the
fallback. Desktop (`lg+`): the box sits in the header row. Phone: a search icon is the `<summary>`
of a `<details>` that reveals a full-width search row under the header, so it opens in one tap
without JavaScript (FR-010).

**Rationale**: Search must reset to "all categories" (FR-011, clarification Q1) and work without
scripts. `useSearchParams` in a static layout must sit inside a Suspense boundary, or the build
fails.

**Alternatives considered**: `next/form` (client navigation, but no pending signal for the
button); putting search in the mobile menu (two taps, and the menu needs
JavaScript); a search icon that links to `/shop` (no box to type in).

## R9. Category links keep the other filters

**Decision**: `CategoryNav` receives the current query string (without the category) and appends
it to each category link, so switching category keeps occasion, color, price and search. "Clear
all" on a category page links to `/shop/{slug}` with no query; on `/shop`, to `/shop`.

**Rationale**: FR-017 (category is a single choice with the existing pages) combined with FR-019
(filters combine). Links work without JavaScript.

## R10. Language switch keeps the query

**Decision**: `LanguageSwitch` appends the current query string to its link. Because it is used in
the static layout, the query-reading part sits in a `<Suspense>` boundary whose fallback is the
same switch without the query.

**Rationale**: Switching language on a filtered shop should keep the filters; the spec requires
staying on the same page (Story 1, scenario 5), and a filtered view is the same page. Filter
values (slugs, color keys, digits) are language-neutral.

## R11. Search engines and filtered views

**Decision**: When the parsed query has any active value, `generateMetadata` returns
`robots: { index: false, follow: true }` and a canonical link to the unfiltered path.
`buildPageMetadata` gains a `canonical` option and a `noIndexFollow` mode. Hreflang alternates
always point at the unfiltered pages.

**Rationale**: FR-029. `follow: true` lets crawlers still reach products through the links.

## R12. Data model for occasions, colors and the featured mark

**Decision**: An `Occasion` table and an explicit join table `ProductOccasion` (composite primary
key `(productId, occasionId)`, cascades on both sides). Colors are a Postgres enum `ProductColor`
with eight values, stored as `colors ProductColor[]` on `Product` (at least one, checked by the
seed schema and a database CHECK). The featured mark is `featured Boolean @default(false)` with an
index. Translated color names live in the message files, not the database. Details in
[data-model.md](./data-model.md).

**Rationale**:
- Constitution I requires occasion names in both languages in the database.
- Colors are a fixed list of eight (FR-020). Like `ScentLevel`, a fixed UI vocabulary fits an enum
  plus message keys better than a table.
- An explicit join table keeps snake_case names (`product_occasions`) like the other tables and
  leaves room for a per-pair field later.

**Alternatives considered**:
- A `Color` table: eight fixed rows with names duplicated from the UI messages; no benefit.
- Prisma's implicit many-to-many: the table is named `_OccasionToProduct`, which breaks the
  naming convention.

## R13. Color swatches

**Decision**: `src/lib/catalog/colors.ts` exports `PRODUCT_COLORS`, the display order, with each
color's swatch value. Swatches are content colors, not theme tokens, so they live in this one
constant rather than in `globals.css`. Each swatch is a 1.25rem circle with a `border` token
outline, so white stays visible on cream. The color's translated name is always shown next to the
swatch (FR-020).

**Rationale**: Keeps hex values out of components (CLAUDE.md "Do"), in one reviewed place.

## R14. Occasion illustrations

**Decision**: Eight inline SVG React components in `src/components/decor/occasions/`, one per slug
(for example a mortarboard for graduation, a rattle with blossoms for new baby, a teacup with a
sprig for get well soon, a lily for sympathy, and a ribbon for thank you). Each is drawn on a
160×120 viewBox from simple shapes, filled and stroked with theme color utilities (`fill-primary`,
`fill-leaf`, `fill-accent`, `stroke-foreground/70`), so they follow the palette. They are
`aria-hidden`, because the occasion name is always visible. A registry,
`OCCASION_ILLUSTRATIONS: Record<OccasionSlug, ComponentType>`, maps slugs to components. A unit
test fails if a seeded occasion has no illustration.

**Rationale**: Clarification Q4 asks for illustrations. Inline SVG uses theme tokens, costs no
image requests, and matches the footer's `garden-border.tsx`. Nothing in the drawings depends on
reading direction, so they need no mirroring.

**Constitution VII check**: no people, hands or faces, and no religious symbols. The sympathy
illustration uses a lily and leaves, never a candle or any other religious sign.

**Photos stay the main visual** (added after `/speckit-analyze` finding C1): Principle VII says
illustrations support photos and never replace them. So:
- the occasions overview opens with a large banner of `src/assets/images/hero/dark-bouquet.jpg`
  (already licensed and listed in CREDITS.md, so no new asset is needed);
- each occasion page opens with a large photo: the main photo of its first product in display
  order, with that photo's own alt text, or the same banner when the occasion has no products;
- on the home page, the hero slider and the featured product photos already lead.

The illustrations appear only on tiles.

## R15. Home page

**Decision**: The home page keeps `HeroSlider` and adds `FeaturedProducts` (up to four products
with `featured = true` in display order, using `ProductGrid`; the section is left out when there
are none) and `OccasionTiles` (all eight, using the illustrations). The page becomes prerendered
with `revalidate = 300` and reads through `queries.ts`. The `peoniesGreen` slide body is rewritten
in both languages without birthdays (FR-033).

## R16. Content rule test

**Decision**: A unit test, `tests/unit/content-rules.test.ts`, scans `messages/*.json` and
`prisma/seed-data/*.ts` for forbidden occasion words: English `birthday`, `christmas`, `easter`,
`halloween`, `eid`, `ramadan`, `hanukkah`, `diwali`, `valentine`, and their Arabic forms
(`عيد الميلاد`, `أعياد الميلاد`, `ميلاد`, `رمضان`, `الفصح`, `الكريسماس`, `عيد الفطر`,
`عيد الأضحى`, `هالوين`, `عيد الحب`).
- English matching uses word boundaries.
- Arabic matching uses whole-phrase matching on normalized text (R4), never a bare `عيد`, which
  would match inside `سعيد` ("happy").

**Rationale**: SC-008 and constitution VII as an automated guard, not a one-off review.

## R17. Automated accessibility checks

**Decision**: Add `@axe-core/playwright` as a **dev** dependency. The new e2e specs run axe on the
occasions overview, an occasion page, a filtered shop page (with the phone panel open), and the
home page in both languages, failing on serious or critical issues (SC-006).

**Rationale**: SC-006 asks for automated checks; axe is the standard engine. It is a test-only
dependency, so the "no new runtime dependency" rule is untouched.

**Alternatives considered**: manual review only (does not meet SC-006 as written).

## R18. Loading state when navigating into the dynamic shop

**Decision**: Because `/shop` and `/shop/{slug}` now render per request (R1), every way into them
shows a pending state while the server responds (constitution III), without `loading.tsx`
(004 R15):
- **Links** (header nav items, category links, filter chips, "Clear all", "view all" links): a
  small client `PendingLinkIndicator` reads `useLinkStatus()` (already used by
  `language-switch.tsx`). It shows a thin animated bar under the link and sets `aria-busy`, with
  a 100 ms delay so fast navigations don't flicker. It is added to `nav-link.tsx` and to the
  shop's own links.
- **Header search**: the submit button shows a spinner and `aria-busy` while its transition is
  pending (R8).
- **Filter changes**: as in R6.

**Rationale**: Covers every navigation that waits on server rendering, using built-in Next 16
signals. No new dependency is needed.

**Alternatives considered**: a global top progress bar (Next 16 has no router events to drive
it); `loading.tsx` (rejected in 004 R15).

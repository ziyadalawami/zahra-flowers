# Feature Specification: Shop Discovery (Occasions, Search, Filters, Home Page)

**Feature Branch**: `005-shop-discovery`

**Created**: 2026-11-16

**Status**: Draft

**Input**: User description: "Discovery: shop by occasion, search, filters, and real home page
content. Requirements: occasions following the constitution; each product can belong to several
occasions. An occasion page showing its products, reachable from the home page and navigation.
Search products by name in both languages. Filters on the shop page: category, occasion, color,
and price range. Home page sections: hero slider, featured bouquets, and shop by occasion. Out of
scope: sorting, pagination, wishlist, and reviews."

## Clarifications

### Session 2026-11-16

- Q: When a visitor searches from the header, should results appear on the shop page or on a
  separate search page? → A: On the shop page, with the search applied and combined with any
  filters; there is no separate search page.
- Q: When scripts are working, should a filter take effect as soon as it is ticked, or only after
  pressing an "Apply" button? → A: Instantly on desktop; on phones, choices are collected in the
  filter panel and applied with a "Show N products" button. An "Apply" button remains the
  fallback without scripts.
- Q: How should visitors set the price range filter? → A: Two number fields, lowest and highest
  price, either of which may be left empty; no fixed bands and no slider.
- Q: What picture should each occasion show on the home page tiles and the overview? → A: A new
  garden-style illustration for each of the eight occasions. (Added during analysis: to meet
  constitution Principle VII, the overview and each occasion page also open with a large real
  flower photo; the illustrations support it.)

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Shop by occasion (Priority: P1)

A visitor buying flowers for a reason (a graduation, a new baby, a sympathy message) wants to see
only what suits that moment. From the header navigation they open "Occasions" and see every
occasion the store offers under a large flower photo, each with its name and an illustration.
They choose one and land on that occasion's page: a large photo of one of its flowers, its name,
a short line about it, and a grid of the products that suit it, using the same product cards as
the shop. A product that suits several occasions appears on each of
their pages.

**Why this priority**: Most flowers are bought for a reason. Browsing by occasion is the
discovery path that matches how visitors think, and it gives the home page and navigation
something real to point at.

**Independent Test**: In English and Arabic, open "Occasions" from the header, open each
occasion, and confirm its page lists exactly the products assigned to it in the sample data, with
a product assigned to two occasions appearing on both.

**Acceptance Scenarios**:

1. **Given** any page, **When** the visitor looks at the header navigation (desktop) or opens the
   mobile menu, **Then** an "Occasions" item is present, translated, between "Shop" and "About".
2. **Given** the visitor opens "Occasions", **When** the page loads, **Then** a large flower
   photo opens the page, and the eight occasions appear in a fixed order (anniversary, graduation, new baby, get well soon, thank you,
   congratulations, sympathy, just because), each with its translated name and its illustration, and
   each links to its own page.
3. **Given** an occasion page, **When** it loads, **Then** it opens with a large photo of its
   first product, then shows the occasion's name as the page heading, a short translated description, and every product assigned to that occasion in
   the store's display order, and no other products.
4. **Given** a product assigned to "thank you" and "congratulations", **When** the visitor opens
   either occasion's page, **Then** the product appears on both.
5. **Given** an occasion page, **When** the visitor switches language, **Then** they stay on the
   same occasion's page in the other language.
6. **Given** the visitor is on the occasions overview or an occasion page, **When** they look at
   the navigation, **Then** "Occasions" is marked as the current section.

---

### User Story 2 - Find a product by name (Priority: P1)

A visitor who already knows what they want (for example, "tulip" or "توليب") types it into the
search box in the header and presses Enter. They see the shop showing only products whose name
matches, with a line saying what they searched for and how many products matched. If nothing
matches, they get a friendly message and a way back to all products.

**Why this priority**: Search is the fastest path for visitors who know what they want, and as
the catalog grows it is the only path that stays fast.

**Independent Test**: Search for a word in a sample product's English name on an English page and
for a word in its Arabic name on an Arabic page; confirm the product is found in both. Search for
nonsense and confirm the "no results" message appears.

**Acceptance Scenarios**:

1. **Given** any page on a desktop screen, **When** the visitor looks at the header, **Then** a
   search box with a translated label is visible; on a phone-sized screen, search is reachable
   from the header in one tap.
2. **Given** the visitor types "tulip" on an English page and submits, **When** results appear,
   **Then** every product whose English name contains "tulip" (ignoring letter case) is listed,
   and no product without it.
3. **Given** the visitor types "توليب" on an Arabic page and submits, **When** results appear,
   **Then** every product whose Arabic name contains it is listed.
4. **Given** an Arabic query written with or without short vowel marks, or with a different
   spelling of alef (أ, إ, آ, ا), ta marbuta (ة, ه) or final ya (ى, ي), **When** it is
   submitted, **Then** it matches the same products as the plain spelling.
5. **Given** a query that matches nothing, **When** results appear, **Then** a translated message
   says no products match, repeats the query, and offers a link back to all products.
6. **Given** search results are showing, **When** the visitor looks at the search box, **Then**
   it still contains their query so they can change it.
7. **Given** a search, **When** the visitor copies the address and opens it later or in another
   browser, **Then** the same results appear.

---

### User Story 3 - Narrow the shop with filters (Priority: P2)

A visitor browsing the shop wants something specific: a pink bouquet for an anniversary under a
certain price. Next to the product grid (or behind a "Filters" button on a phone) they find four
filters: category, occasion, color, and price range. As they choose options the grid shows only
matching products, a count says how many match, and each active choice can be removed on its own
or all at once.

**Why this priority**: Filters turn a browsable grid into a shop a visitor can narrow to what fits
their need and budget. They depend on occasions and colors existing, so they follow Story 1.

**Independent Test**: On the shop page, apply each filter alone and then in combination, and
confirm the listed products are exactly those that match every chosen filter, in English and
Arabic, on phone and desktop sizes, and with scripts disabled.

**Acceptance Scenarios**:

1. **Given** the shop page or a category page, **When** it loads, **Then** filters for category,
   occasion, color, and price range are available, with translated labels. On a desktop-sized
   screen each change updates the results straight away; on a phone-sized screen they open from
   a "Filters" button into a panel whose "Show N products" button applies the choices.
2. **Given** the category filter, **When** the visitor chooses a category, **Then** the result is
   the same as that category's existing page, and the category page itself shows the remaining
   three filters.
3. **Given** the occasion filter, **When** the visitor chooses one or more occasions, **Then**
   products suiting **any** of the chosen occasions are listed.
4. **Given** the color filter, **When** the visitor chooses one or more colors, **Then** products
   that include **any** of the chosen colors are listed; each color option shows both a swatch
   and its translated name.
5. **Given** the price range filter, **When** the visitor enters a lowest price, a highest price,
   or both (in whole units of the store's currency), **Then** only products priced within that
   range, inclusive, are listed.
6. **Given** filters of different kinds are chosen together (and optionally a search query),
   **When** results appear, **Then** a product is listed only if it matches every kind of filter
   and the query.
7. **Given** any filter is active, **When** the results appear, **Then** a translated count of
   matching products is shown, each active choice is listed with a way to remove it, and a
   "Clear all" action returns to the unfiltered list (keeping the category if the visitor is on a
   category page).
8. **Given** no product matches the chosen filters, **When** results appear, **Then** a
   translated message says so and offers "Clear all".
9. **Given** filters are applied, **When** the visitor copies the address, reloads, or uses the
   browser's back button, **Then** the same filters and results are restored.
10. **Given** scripts have not loaded or are disabled, **When** the visitor chooses filters and
    submits them, **Then** the results are still correct.

---

### User Story 4 - A home page that sells (Priority: P2)

A visitor arriving at the home page sees, in order: the existing hero photo slider, a "featured"
section with a handful of the store's chosen products, and a "shop by occasion" section with a
tile for each occasion. Each product opens its product page; each occasion tile opens its
occasion page; each section has a link to see more.

**Why this priority**: The home page is the most visited page and today shows only the slider.
Real content there gives every visitor a next step. It reuses what Stories 1 and 2 build.

**Independent Test**: Open the home page in both languages on phone and desktop sizes; confirm the
three sections appear in order, the featured products are exactly those marked featured in the
sample data, and every tile and card links to the right page.

**Acceptance Scenarios**:

1. **Given** the home page, **When** it loads, **Then** the hero slider appears first, followed by
   the featured section and then the shop-by-occasion section, each with a translated heading.
2. **Given** products marked as featured, **When** the home page loads, **Then** up to four of
   them appear in the store's display order, using the same product card as the shop, followed
   by a link to the shop.
3. **Given** the shop-by-occasion section, **When** the home page loads, **Then** all eight
   occasions appear as tiles in the fixed order, each with its name and illustration, linking to its
   occasion page, followed by a link to the occasions overview.
4. **Given** no product is marked featured, **When** the home page loads, **Then** the featured
   section is left out entirely rather than shown empty.
5. **Given** the home page and hero slide text, **When** it is read in either language, **Then**
   it mentions no occasion outside the constitution's list (no birthdays and no religious
   occasions).

---

### Edge Cases

- **Occasion with no products**: its page still loads, with the overview's flower photo in place
  of a product photo, its heading and description, plus a
  translated message that nothing is available for it yet and a link to the shop. It still
  appears in the overview and on the home page, so the eight occasions are always shown.
- **Unknown occasion address** (e.g. `/occasions/birthday`): the translated 404 page with a 404
  status, like unknown category and product addresses.
- **Empty or whitespace-only search**: the shop shows all products, as if no search was made; no
  "no results" message appears.
- **Very long search text**: only the first 100 characters are used; the page does not break.
- **Search text with symbols or markup** (`%`, `_`, `<script>`): treated as plain text to match,
  never as a pattern or as code, and shown back safely.
- **A one-character search**: allowed; it matches every name containing that character.
- **Searching in the other language** (Arabic text on an English page): the product is still
  found by its Arabic name, and its card shows the English name, since the page is English.
- **Price range with only one end filled in**: the other end is open (no lower or upper limit).
- **Price range with the lowest above the highest**: the two values are swapped and the result
  shown, rather than showing an error or no results.
- **Price input that is not a whole non-negative number** (letters, negatives, decimals): ignored
  for that end, and the field shows a translated hint that only whole amounts are accepted.
- **Unknown filter values in the address** (a removed color, a made-up occasion, a `category`
  parameter, which is not used because the category lives in the page address): ignored, and the rest of the filters still apply; the page does
  not error.
- **A product with several colors** matches any of them; a product with no color assigned never
  matches a color filter but appears when no color filter is active.
- **Filtered and search result views** are not separate pages for search engines: they are not
  indexed, and they point search engines to the plain shop page.
- **Arabic layout**: filter panel, search box, swatches, and occasion tiles mirror correctly; price
  inputs accept digits typed as Arabic-Indic (٠–٩) or Latin (0–9).
- **A product is added to an occasion or marked featured later**: it shows on the occasion page,
  the overview's and home page's sections, and in filters within five minutes, as with other
  catalog changes.

## Requirements *(mandatory)*

### Functional Requirements

**Occasions**

- **FR-001**: The store MUST offer exactly these eight occasions, in this fixed display order:
  anniversary, graduation, new baby, get well soon, thank you, congratulations, sympathy, just
  because (constitution Principle VII). No religious occasion and no birthday may be added.
- **FR-002**: Each occasion MUST have a name and a one- or two-sentence description, both stored
  in English and Arabic, and a readable Latin address identifier shared by both languages.
- **FR-003**: Each occasion MUST have its own illustration in the garden style: delicate,
  colorful, built from simple shapes, with no people, hands, or faces (constitution Principle
  VII). The eight illustrations MUST share one style, look right in both languages without
  mirroring problems, and are decorative, since the occasion's name always appears with them.
  Illustrations support photos and never replace them: every page that shows occasion tiles
  MUST also have real flower photos as its main visual (each occasion's own studio photo on the
  overview, FR-005, and the home page's hero slider).
- **FR-004**: A product MUST be assignable to any number of occasions, including none; an
  occasion MAY have any number of products.
- **FR-005**: The site MUST have an occasions overview page that lists all eight occasions in
  order, each with its own studio photo and linking to its own occasion page. (Amended
  2026-11-25 by the redesign: the overview opens with the shop's text header, as the photos
  follow straight away; it no longer opens with a separate large photo.)
- **FR-006**: Each occasion MUST have its own page that opens with its name and description,
  followed by all products assigned to it, in the store's product display order, using the
  shop's product card. (Amended 2026-11-25 by the redesign: like the shop's category pages, it
  opens with words and goes straight to the product photos, without a large photo of its own.)
- **FR-007**: The header navigation and the mobile menu MUST include an "Occasions" item leading to
  the overview, placed after "Shop", and marked current on the overview and on every occasion
  page.
- **FR-008**: An unknown occasion identifier MUST show the translated 404 page with a 404 status.
- **FR-009**: The overview and occasion pages MUST have translated page titles and descriptions,
  and links to the same page in the other language, like the existing catalog pages.

**Search**

- **FR-010**: A search box with a translated label MUST be reachable from the header of every
  page: visible on desktop sizes and opened with one tap on phone sizes.
- **FR-011**: Submitting a search MUST open the shop page (all categories, in the page's language)
  with its product list narrowed to products whose English **or** Arabic name contains the query,
  whatever the page's language. There is no separate search page; the query combines with any
  filters the visitor then applies (FR-019).
- **FR-012**: Matching MUST ignore letter case and leading or trailing spaces, and for Arabic MUST
  ignore short vowel marks and tatweel and treat alef forms (أ إ آ ا), ta marbuta and ha (ة ه),
  and alef maqsura and ya (ى ي) as the same letter.
- **FR-013**: Search MUST match product names only (not descriptions, categories, or occasions).
- **FR-014**: The results view MUST show the query, a translated count of matching products, and
  keep the query in the search box; when nothing matches, it MUST show a translated message
  repeating the query and a link back to all products.
- **FR-015**: Queries MUST be limited to 100 characters, treated as plain text, and shown back
  safely; an empty query MUST show all products.

**Filters**

- **FR-016**: The shop page and each category page MUST offer filters for category, occasion,
  color, and price range, with translated labels. On a category page, the category is fixed by
  the page and the other three filters are offered.
- **FR-017**: Category MUST be a single choice and MUST lead to the same results as the existing
  category pages.
- **FR-018**: Occasion and color MUST each allow several choices; a product matches if it has
  **any** of the chosen values.
- **FR-019**: Different kinds of filter, and the search query, MUST combine so that a product is
  listed only if it matches **all** of them.
- **FR-020**: Each product MUST have one or more colors from a fixed list of eight: white, pink,
  red, orange, yellow, purple, blue, green. Each color has a translated name, and every color
  option in the filter MUST show its name as well as a swatch (color is never the only cue).
- **FR-021**: The color filter MUST list all eight colors in a fixed order. The occasion filter
  MUST list all eight occasions in their fixed order.
- **FR-022**: The price range MUST be two number fields, a lowest and a highest price (no fixed
  bands and no slider), in whole units of the store's currency (either may be left empty). It
  MUST compare against product prices inclusively, swap the two if the lowest is above the
  highest, and ignore a value that is not a whole non-negative number while telling the visitor
  why in translated text.
- **FR-023**: Price inputs MUST accept both Latin and Arabic-Indic digits.
- **FR-024**: When any filter or search is active, the page MUST show a translated count of
  matching products, a removable item for each active choice, and a "Clear all" action. When no
  product matches, it MUST show a translated message with "Clear all".
- **FR-025**: The active filters and search query MUST be part of the page address, so reloading,
  sharing the link, and the browser's back and forward buttons reproduce the same results.
- **FR-026**: Filtering and search MUST work when scripts have not loaded or are disabled, using an
  "Apply" button. When scripts are available on desktop-sized screens, each filter change MUST
  update the results straight away without a full page load, with a visible loading state; price
  fields apply when the visitor presses Enter or leaves the field, not on every keystroke.
- **FR-027**: On phone-sized screens, filters MUST open from a "Filters" button (showing how many
  filters are active) into a panel. Choices made in the panel MUST NOT change the results behind
  it; the panel's main button MUST read "Show N products" with N updated as choices change, and
  pressing it applies the choices and closes the panel. Closing the panel any other way (close
  button, Escape, tapping outside) MUST discard unapplied choices. Focus MUST return to the
  "Filters" button when the panel closes.
- **FR-028**: Unknown or invalid filter values in the address MUST be ignored without an error.
- **FR-029**: Filtered and searched views MUST NOT be indexed by search engines and MUST point
  search engines to the unfiltered page.

**Home page**

- **FR-030**: The home page MUST show, in order: the existing hero slider, a featured products
  section, and a shop-by-occasion section, each section with a translated heading.
- **FR-031**: Any product MUST be markable as featured. The featured section MUST show up to four
  featured products in the store's display order, using the shop's product card, plus a link to
  the shop. If none are featured, the section MUST be left out. Its heading reads "Featured
  bouquets" (translated), since the store features bouquets.
- **FR-032**: The shop-by-occasion section MUST show all eight occasions as tiles (illustration and
  name) in the fixed order, each linking to its occasion page, plus a link to the overview.
- **FR-033**: Home page and hero slide text MUST mention no birthday and no religious occasion in
  either language; existing text that does MUST be rewritten.

**Sample data and content**

- **FR-034**: The sample data MUST assign every sample product at least one color and at least
  one occasion, give every occasion at least one product, and mark exactly four bouquets as
  featured.
- **FR-035**: Sample product descriptions MUST mention no birthday and no religious occasion in
  either language; existing descriptions that do MUST be rewritten.
- **FR-036**: Loading the sample data MUST remain safe to repeat, updating occasions, colors,
  occasion assignments, and featured marks rather than duplicating them.

**General**

- **FR-037**: Every new piece of text MUST exist in English and Arabic, and every new view MUST be
  laid out correctly right-to-left in Arabic.
- **FR-038**: Every new control (search box, filters, swatches, chips, panel, tiles) MUST be
  usable by keyboard alone, have a translated accessible name, and show visible focus.
- **FR-039**: Occasion pages, the overview, and the home page sections MUST show catalog changes
  (new assignments, featured marks) within five minutes, matching the existing catalog pages.

### Key Entities

- **Occasion**: a reason to buy flowers. Has a readable identifier, a fixed display position (one
  of eight), an English and Arabic name, an English and Arabic description, and its own
  illustration. Linked to many products.
- **Product–occasion link**: says that a product suits an occasion. A product can have many; each
  pair appears at most once.
- **Color**: one of eight fixed colors, each with an English and Arabic name and a swatch. A
  product has one or more colors.
- **Product** (existing, extended): gains its colors, its occasions, and a "featured" mark.
- **Search query and filters**: not stored; they live in the page address. Made of an optional
  query, an optional category, any number of occasions and colors, and an optional lowest and
  highest price.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: From the home page, a visitor can reach any occasion's products in at most two
  clicks or taps, in both languages.
- **SC-002**: For every sample product, searching any whole word of its English name on an English
  page and any whole word of its Arabic name on an Arabic page finds it (100% of sample
  products).
- **SC-003**: For every combination tested, the products listed are exactly those matching all
  active filters and the query: no missing and no extra products.
- **SC-004**: Search and filter results appear within one second of submitting on a typical
  broadband connection.
- **SC-005**: Every occasion page, the overview, and the home page sections show correct content
  in both languages, with no missing translations and no layout mirroring defects in Arabic.
- **SC-006**: All new controls pass keyboard-only use and automated accessibility checks with no
  serious or critical issues.
- **SC-007**: A visitor without scripts can search, apply every filter, and clear filters with
  correct results.
- **SC-008**: No page, sample product, or piece of text in either language mentions a birthday or
  a religious occasion.

## Assumptions

- Anyone can use occasions, search, and filters; no account is needed.
- Searching is a simple "name contains the text" match; spelling-mistake tolerance, suggestions,
  autocomplete, and search history are not included.
- The category filter on the shop page leads to the same results as the existing category pages,
  so category pages remain the main way to browse by category.
- Occasion pages show their products without filters; visitors who want to narrow them further
  use the shop's occasion filter.
- The price range uses two number fields rather than a slider or fixed price bands, because bands
  would depend on the store's currency and current prices, and a slider adds little for a small
  catalog.
- The fixed color list of eight covers the sample catalog; adding colors later is a content
  change, not a new feature. A plant's main color is green, and a mixed bouquet lists each of its
  main colors.
- "Featured bouquets" on the home page means products the store marks as featured; the sample
  data features four bouquets, but the mark works for any product.
- Occasion illustrations are new artwork drawn for this feature in the style of the existing
  footer garden illustration; no new photography is needed.
- Occasions, colors, assignments, and featured marks are set only through sample data in this
  feature; there is still no screen for the store owner to manage them.
- The catalog is small (tens of products), so occasion pages and filtered results list all
  matches on one page.
- The existing hero slider stays as it is, apart from rewriting slide text that mentions
  birthdays (constitution v1.3.0).
- Sorting, pagination, wishlists, and reviews are out of scope, as are cart and payment.

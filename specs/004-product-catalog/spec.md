# Feature Specification: Product Catalog and Flower Info

**Feature Branch**: `004-product-catalog`

**Created**: 2026-11-15

**Status**: Draft

**Input**: User description: "Products: categories, product list, product detail page, and flower
info. Categories: bouquets, single flowers, plants, gift boxes. Shop page lists all products, with
a way to browse by category. Product cards show image, name, and price; on hover, the image
switches to a second photo of the same product. Product detail page with images, name, price,
description, and an add-to-cart button (visual only for now). Flower info on each product: scent
level, meaning, care tips, and how long it lasts. All product data stored in English and Arabic.
Sample products added through seed data so the shop isn't empty. Out of scope: search, filters,
shop by occasion, working cart, admin product management, sorting, pagination, stock, reviews,
360° view, and unboxing videos."

## Clarifications

### Session 2026-11-15

- Q: Must every product have all four flower facts, or can a product leave some out? → A: All
  four are required on every product, in every category.
- Q: What should happen when a visitor presses the "add to cart" button while the cart does not
  work yet? → A: It stays pressable and shows a short translated message that ordering is not
  available yet; nothing is added to the cart.
- Q: Where should the sample product photos come from? → A: Freely licensed stock photos. No
  people, hands, or faces is strict; matching pairs, flat-lay bouquets, and one consistent style
  are best effort for the sample set.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Browse the shop and narrow it by category (Priority: P1)

A visitor opens the shop page. Instead of a placeholder, they see every product the store sells
as a grid of cards, each with a photo, the product's name, and its price. Above the grid is a row
of category choices: all, bouquets, single flowers, plants, and gift boxes. Choosing one shows
only the products in that category; choosing "all" shows everything again. When the visitor rests
the pointer on a card, its photo changes to a second photo of the same product, and changes back
when the pointer leaves.

**Why this priority**: Seeing what the store sells is the reason the site exists; nothing else in
the store has value until products can be browsed.

**Independent Test**: Open the shop page in English and in Arabic on a phone-sized and a
desktop-sized screen. Confirm every sample product appears with a photo, name, and price; each
category choice shows exactly that category's products; and hovering a card on desktop swaps its
photo.

**Acceptance Scenarios**:

1. **Given** the sample products exist, **When** a visitor opens the shop page, **Then** every
   product appears as a card showing its main photo, its name, and its price, all in the page's
   language.
2. **Given** the shop page, **When** it loads, **Then** the category choices "all", "bouquets",
   "single flowers", "plants", and "gift boxes" appear in that order, translated, with "all"
   marked as current.
3. **Given** the shop page, **When** the visitor chooses a category, **Then** only products in
   that category are listed, that category is marked as current, and the page has its own
   address that can be shared or bookmarked and opens to the same category.
4. **Given** a category is showing, **When** the visitor chooses "all", **Then** every product is
   listed again.
5. **Given** a device with a pointer, **When** the visitor hovers over a product card, **Then**
   the card's photo changes to the product's second photo, and returns to the main photo when the
   pointer leaves.
6. **Given** a keyboard user, **When** focus moves onto a product card, **Then** the photo
   changes the same way as on hover, and a clear focus indicator shows which card is focused.
7. **Given** a touch-only device, **When** the visitor views or taps a card, **Then** the main
   photo stays as it is and a tap opens the product page directly (no first tap spent on the
   photo change).
8. **Given** any product card, **When** the visitor selects it, **Then** that product's detail
   page opens in the same language.
9. **Given** the shop page in Arabic, **When** it is shown, **Then** names, category labels, and
   prices are in Arabic, and the grid and category row run right-to-left.

---

### User Story 2 - View a product in detail (Priority: P1)

A visitor selects a product and lands on its own page. They see larger photos of the product and
can move between them, along with the name, the price, the category it belongs to, and a written
description. An "add to cart" button is there, styled like the real thing, but the cart does not
work yet.

**Why this priority**: A card is not enough to decide on a gift; the detail page is where a
visitor decides whether this is the right product. It ranks with browsing because the two
together make up the smallest useful catalog.

**Independent Test**: Open a product's page directly by its address in both languages. Confirm
the photos, name, price, category, description, and add-to-cart button appear; every photo can be
viewed; and pressing the button does not change the cart.

**Acceptance Scenarios**:

1. **Given** a product exists, **When** a visitor opens its page, **Then** they see its name as
   the page's main heading, its price, its category, its description, and its photos, in the
   page's language.
2. **Given** a product with several photos, **When** the page loads, **Then** the main photo is
   shown large and the visitor can view each of the other photos by selecting it, by touch,
   mouse, or keyboard.
3. **Given** the product page, **When** the visitor selects the category shown on it, **Then**
   the shop page opens showing that category.
4. **Given** the product page, **When** it is shown, **Then** an "add to cart" button appears
   next to the price, styled as the page's main action.
5. **Given** the "add to cart" button, **When** the visitor presses it, **Then** nothing is added
   to the cart, the cart page and header are unchanged, and a short translated message tells the
   visitor that ordering is not available yet.
6. **Given** a product page in one language, **When** the visitor uses the language switch,
   **Then** the same product opens in the other language with all of its content translated.
7. **Given** an address for a product that does not exist, **When** a visitor opens it, **Then**
   the translated "page not found" page appears with a way back to the shop.

---

### User Story 3 - Learn about the flowers before choosing (Priority: P2)

On a product's page, a visitor finds a flower info section that answers the questions people ask
before buying flowers: how strongly it smells, what it means, how to look after it, and how long
it will last. The four facts are presented the same way on every product, so the visitor can
compare products easily.

**Why this priority**: Flower info is what sets this store apart from a plain product list and
helps a visitor choose a meaningful gift, but a visitor can still browse and view products
without it.

**Independent Test**: Open several products from different categories in both languages. Confirm
each shows all four flower facts, in the same order and layout, in the page's language.

**Acceptance Scenarios**:

1. **Given** any product page, **When** it is shown, **Then** a flower info section shows the
   scent level, the meaning, care tips, and how long it lasts, each under a translated label.
2. **Given** the scent level, **When** it is shown, **Then** it is one of four fixed levels
   (none, light, medium, strong), shown as a translated word and not only as a color or symbol.
3. **Given** how long it lasts, **When** it is shown, **Then** it appears as a duration or range
   (for example "5–7 days"), with numbers and units written the way the page's language expects.
4. **Given** the care tips, **When** they are shown, **Then** they appear as a short list of
   separate tips that is easy to scan.
5. **Given** the product page in Arabic, **When** the flower info is shown, **Then** all four
   facts are in Arabic and laid out right-to-left.

---

### User Story 4 - Open a shop that already has products in it (Priority: P2)

The store owner, or a developer setting up the store, loads the sample products with one step.
Afterwards the shop shows a believable range of products across all four categories, each with
photos, a price, a description, and flower info, complete in English and Arabic.

**Why this priority**: Without sample products the other stories cannot be seen or checked, but
the sample set itself is setup work, not something a customer uses.

**Independent Test**: Start from a store with no products, load the sample products, and confirm
the shop lists them in every category in both languages. Load them a second time and confirm
nothing is duplicated.

**Acceptance Scenarios**:

1. **Given** a store with no products, **When** the sample products are loaded, **Then** the shop
   lists at least 12 products, with at least 3 in each of the four categories.
2. **Given** the sample products, **When** each is opened in English and in Arabic, **Then** its
   name, description, and all four flower facts are present in both languages, and it has at
   least two photos.
3. **Given** the sample products were already loaded, **When** they are loaded again, **Then**
   the shop shows the same products with no duplicates.

---

### Edge Cases

- A category has no products: its page shows a translated message saying nothing is there yet,
  with a link back to all products.
- The store has no products at all (sample products not loaded): the shop page shows a translated
  empty message instead of a blank grid.
- An address for a category that does not exist: the translated "page not found" page appears.
- A product photo fails to load: the card or page keeps its shape and shows a soft theme-colored
  background; the name and price stay readable.
- The second photo is slow to load: the main photo stays visible until the second is ready; the
  card never goes blank during a hover.
- A slow connection: the shop and product pages show a loading state, and photos lower on the
  page load without holding up the photos at the top.
- The products cannot be read (a temporary fault): a translated error message appears with a way
  to try again; no technical detail is shown.
- A very long product name: it wraps inside its card or heading without breaking the grid or
  covering the price.
- The visitor's device asks for reduced motion: the photo on a card changes without animation.
- A visitor on a product page switches language: they stay on the same product, not sent back to
  the shop.
- A shared link to a category or product opens correctly for someone who has never visited the
  store.
- Interactivity has not loaded yet: the product grid, category choices, and product page content
  are already visible, and the links work.

## Requirements *(mandatory)*

### Functional Requirements

**Categories**

- **FR-001**: The store MUST have exactly four product categories: bouquets, single flowers,
  plants, and gift boxes. Each has a name in English and in Arabic.
- **FR-002**: Every product MUST belong to exactly one category.
- **FR-003**: Categories MUST always be presented in the same fixed order: bouquets, single
  flowers, plants, gift boxes.

**Shop page**

- **FR-004**: The shop page MUST list all products, replacing the current placeholder content.
- **FR-005**: The shop page MUST offer a category choice with an "all" option plus the four
  categories, and MUST clearly mark which one is current, in a way that does not depend on color
  alone.
- **FR-006**: Choosing a category MUST show only that category's products. Each category view
  MUST have its own address, in both languages, that can be shared and opened directly.
- **FR-007**: Products MUST appear in one fixed order set by the store, the same in every
  category view and in both languages. All products in a view are shown on one page.
- **FR-008**: The category choices MUST stay usable on a phone-sized screen without making the
  page scroll sideways.
- **FR-009**: When a view has no products, the page MUST show a translated empty message; an
  empty category MUST also offer a link back to all products.

**Product cards**

- **FR-010**: Each product card MUST show the product's main photo, its name, and its price, and
  the whole card MUST lead to that product's detail page.
- **FR-011**: On devices with a pointer, hovering a card MUST switch its photo to the product's
  second photo and restore the main photo when the pointer leaves. Keyboard focus MUST do the
  same.
- **FR-012**: On touch-only devices the photo switch MUST NOT happen, and a single tap MUST open
  the product page.
- **FR-013**: The photo switch MUST be quick, MUST NOT change the card's size or move anything
  around it, and MUST happen without animation when the visitor prefers reduced motion.
- **FR-014**: All cards in a grid MUST show their photos in the same shape, so the grid stays
  even whatever the original photo dimensions are.

**Product detail page**

- **FR-015**: Each product MUST have its own page with a stable, readable address that is the
  same in both languages apart from the language prefix.
- **FR-016**: The product page MUST show the product's name, price, category, description, and
  all of its photos.
- **FR-017**: The product page MUST let the visitor view every photo at a large size, choosing
  between them by touch, mouse, or keyboard; the choice of photo MUST be announced to screen
  readers.
- **FR-018**: The category shown on the product page MUST link to that category's view of the
  shop.
- **FR-019**: The product page MUST show an "add to cart" button styled as the page's main
  action. Pressing it MUST NOT add anything to the cart or change the cart page or header; it
  MUST show a short translated message that ordering is not available yet.
- **FR-020**: An address for a product or category that does not exist MUST show the translated
  "page not found" page.
- **FR-021**: Each product page and category view MUST have its own translated page title and
  description for search engines and link previews, and MUST tell search engines about its
  counterpart in the other language. A product page's link preview MUST also show the product's
  main photo; shop and category previews are text only.

**Flower info**

- **FR-022**: Every product, in every category, MUST carry all four flower facts: scent level,
  meaning, care tips, and how long it lasts. A product missing any of them is invalid and MUST
  NOT be accepted into the catalog; the product page never hides a fact.
- **FR-023**: Scent level MUST be one of four fixed levels: none, light, medium, strong. It MUST
  be shown as a translated word; any visual indicator is in addition to the word.
- **FR-024**: Meaning MUST be a short text in both languages describing what the flowers
  symbolize. It MUST NOT refer to any religious occasion (Principle VII).
- **FR-025**: Care tips MUST be a list of one to six short tips in both languages.
- **FR-026**: How long it lasts MUST be recorded as a duration or a range with a unit (days,
  weeks, months, or years) and shown formatted for the page's language.
- **FR-027**: The product page MUST show the four flower facts together in one section, in the
  same order and layout for every product, each with a translated label.

**Prices**

- **FR-028**: Every product MUST have exactly one price, greater than zero, in the store's single
  currency. The currency is set in one place for the whole store and is US dollars unless
  changed (Principle VIII).
- **FR-029**: Prices MUST be shown with the currency, formatted the way the page's language
  expects, and MUST be identical on the card and on the product page.
- **FR-030**: Prices MUST be stored as whole numbers of the currency's smallest unit (cents), so
  no rounding error can ever appear in a displayed price (Principle VIII).

**Bilingual product data**

- **FR-031**: Every product's name, description, meaning, and care tips, and every category's
  name, MUST be stored in both English and Arabic. A product missing any of these in either
  language is invalid and MUST NOT be accepted into the catalog.
- **FR-032**: A page MUST show product data only in that page's language; it MUST NOT fall back
  to the other language or mix the two.
- **FR-033**: All other text added by this feature (labels, messages, button text, photo
  descriptions for screen readers) MUST exist in both English and Arabic.

**Photos**

- **FR-034**: Every product MUST have at least two photos in a set order: the first is the main
  photo and the second is the one shown on hover. A product MAY have more.
- **FR-035**: Every product photo MUST have a text alternative in both languages.
- **FR-036**: Product photos MUST show only flowers, plants, and still life, with no people,
  hands, or faces, and no religious-occasion themes. Photos MUST share one consistent style, and
  bouquets MUST be shown from above in a flat-lay (Principle VII).
- **FR-037**: Photos MUST be served at sizes suited to the visitor's screen, and MUST NOT make
  the page layout jump while they load.
- **FR-038**: The way photos are attached to a product MUST allow more photos, and later other
  kinds of media, to be added without reworking existing products (Principle V).

**Sample products**

- **FR-039**: The store MUST include a set of sample products that can be loaded in one step: at
  least 12 products, at least 3 in each category, each complete under FR-022 to FR-036 (photo
  style as allowed by FR-046).
- **FR-040**: Loading the sample products more than once MUST NOT create duplicates.
- **FR-041**: Sample photos MUST be freely licensed stock photos cleared for commercial use,
  stored with the site (not loaded from another site), and recorded with their source and
  license.
- **FR-046**: For sample photos, the rule against people, hands, faces, and religious-occasion
  themes in FR-036 is strict with no exceptions. The other photo rules (both photos showing the
  same arrangement, bouquets in flat-lay, one consistent style) MUST be followed as closely as
  available stock photos allow; each sample photo that falls short MUST be noted in the photo
  credit record so it is replaced first. The store's own photography MUST meet every rule in
  full.

**Quality in both languages and on all screens**

- **FR-042**: The shop page and product page MUST work at phone and desktop sizes in both
  languages with no sideways scrolling, and Arabic pages MUST be laid out right-to-left.
- **FR-043**: Every interactive element added (category choices, cards, photo selection, the
  add-to-cart button) MUST be usable with a keyboard and have a translated accessible name and a
  visible focus indicator.
- **FR-044**: The shop page and product page MUST show a loading state while their content is
  being fetched, and a translated error message with a way to retry if it cannot be fetched.

**Scope**

- **FR-045**: This feature MUST NOT build search, filters other than the category choice, shop by
  occasion, a working cart, product management for the store owner, sorting, pagination, stock or
  availability, reviews, 360° views, or unboxing videos, nor any placeholder UI for them
  (Principle V). The add-to-cart button in FR-019 is the one requested exception.

### Key Entities

- **Category**: one of the four fixed groups of products. Has a name in English and Arabic, a
  readable identifier used in its address, and a position in the fixed order.
- **Product**: something the store sells. Has a readable identifier used in its address; a name
  and description in English and Arabic; one price; one category; a position in the store's
  display order; its flower info; and its photos.
- **Flower info**: the four facts attached to each product: scent level (one of four levels),
  meaning (English and Arabic), care tips (a short list, English and Arabic), and how long it
  lasts (a duration or range with a unit).
- **Product photo**: one photo of a product, with a position (first is the main photo, second is
  the hover photo) and a text alternative in English and Arabic.
- **Photo credit record**: where each sample photo came from, under what license, and which
  photo rules (if any) it does not fully meet.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After the sample products are loaded, the shop lists at least 12 products, and each
  of the four categories lists at least 3.
- **SC-002**: From the shop page, a visitor can reach any product's page in at most two
  selections (a category, then the product).
- **SC-003**: Each category view lists 100% of that category's products and none from another
  category.
- **SC-004**: 100% of products show a name, price, description, at least two photos, and all four
  flower facts in both English and Arabic, with no text left in the other language.
- **SC-005**: The price shown on a product's card matches the price on its page for 100% of
  products, in both languages.
- **SC-006**: The shop page and every product page work at phone (360 px wide) and desktop
  (1280 px wide) sizes in both languages with no sideways scrolling.
- **SC-007**: The main content of the shop page and of a product page appears within 2.5 seconds
  on a typical mobile connection, and the layout does not visibly jump while photos load.
- **SC-008**: On a desktop, hovering any product card shows its second photo within a quarter of
  a second once that photo has loaded, without moving any other part of the page.
- **SC-009**: A keyboard-only visitor can go from the shop page to a category, open a product,
  view each of its photos, and reach the add-to-cart button.
- **SC-010**: Pressing "add to cart" leaves the cart empty in 100% of attempts.
- **SC-011**: A review of every product photo finds zero people, hands, or faces.
- **SC-012**: Loading the sample products twice leaves the same number of products as loading
  them once.

## Assumptions

- Anyone can browse the catalog; no account is needed, and nothing on these pages changes when a
  visitor is logged in.
- Each product has one price and no options (no sizes, colors, or add-ons).
- Sample prices are written for US dollars, the default store currency; changing the store's
  currency later means re-pricing the products, not converting them automatically.
- Prices are shown as stored; this feature adds no tax, delivery, or discount calculation.
- Every product is visible in the shop; there is no hidden, draft, or sold-out state, since stock
  and product management are out of scope.
- Products are created and changed only through the sample data in this feature; the store owner
  has no screen for managing them yet.
- Gift boxes always include flowers or a plant, so the four flower facts apply to every product.
- A product's address uses one readable identifier written in Latin letters, shared by both
  languages; only the language prefix differs.
- The store's display order for products is set in the sample data; visitors cannot change it.
- "A way to browse by category" means the category choices on the shop page; categories are not
  added to the header navigation.
- The home page is unchanged by this feature (no featured products there yet).
- The product page shows photos in a simple gallery only: no zoom, full-screen view, 360° view,
  or video.
- "Visual only" for the add-to-cart button means it looks finished and tells the visitor ordering
  is not available yet when pressed, instead of doing nothing silently. The working cart replaces
  this message in its own feature.
- Sample photos are placeholders; the store's own photography replaces them later. The
  best-effort allowance in FR-046 is a temporary departure from Principle VII's photo style
  rules and is to be recorded as such in the plan's Constitution Check.
- The catalog is small (tens of products), so listing a whole category on one page is fine
  without pagination.
- The existing site foundation (language routing, header, footer, the 404 and error pages) and
  the garden design system (theme and shared components) are reused as they are.

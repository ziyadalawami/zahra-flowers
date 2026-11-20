# Feature Specification: Product Extras (Photo Gallery, Main and Hover Photos, Sorting, Pagination)

**Feature Branch**: `010-product-extras`

**Created**: 2026-11-20

**Status**: Draft

**Input**: User description: "Product extras: multiple images, sorting, and pagination. Products can have multiple images; the detail page shows a gallery with thumbnails and swipe on mobile. Admin can upload, reorder, and remove images, and choose the main and hover images. Sorting on shop, occasion, and search pages: price low to high, price high to low, newest, and most popular. Pagination on shop, occasion, and search pages. Out of scope: 360° view and videos."

## Context: what already exists

Earlier features already give every product 2 to 8 photos (004 product catalog, 008 admin panel):

- The product page shows one large photo and a row of thumbnail buttons. Nothing happens on swipe, and without JavaScript only the first photo can be seen.
- The admin product form uploads photos (cropped to 4:5 in the browser and checked again on the server), reorders them with move buttons or typed positions, and removes them. It works without JavaScript.
- The product card always shows the photo in position 1 as the main photo and the photo in position 2 as the hover ("view from above") photo. Admins cannot choose them except by reordering.
- The shop, category, search (`/shop?q=…`) and occasion pages show every matching product in one list, in the store's display order. There is no sorting and no pagination.

This feature builds on those parts. It does not replace them.

## Clarifications

### Session 2026-11-20

- Q: What should "Most popular" rank products by? → A: Units ordered in non-cancelled orders (pending or delivered) over the last 90 days.
- Q: What order should listing pages use when the customer hasn't chosen a sort? → A: A fifth option, "Recommended" (the store's own order, as today), is the default.
- Q: When an admin marks a photo as the main photo, should that also make it the first photo in the product page gallery? → A: Yes: marking a photo as main moves it to the front of the photo order; the others keep their relative order.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Sort the product list (Priority: P1)

A customer on the shop, a category page, search results or an occasion page wants to see the cheapest bouquets first, the most expensive first, the newest arrivals, or what other customers buy most. They pick an order from a "Sort by" control and the list reorders. Their filters and search stay as they were.

**Why this priority**: Sorting is the most visible change on the most-used pages. It helps customers on a budget or in a hurry for a gift find something quickly, and it works even when everything fits on one page.

**Independent Test**: Open `/en/shop`, choose "Price: low to high" and check the prices go up. Repeat for each option, then in Arabic, with filters and a search active, and with JavaScript turned off.

**Acceptance Scenarios**:

1. **Given** a customer on the shop with no sort chosen, **When** the page loads, **Then** products appear in the store's own order ("Recommended"), as they do today.
2. **Given** a customer on any listing page, **When** they choose "Price: low to high", **Then** products are ordered by price, cheapest first. Products with the same price keep the store's order.
3. **Given** "Price: high to low", **Then** the most expensive product comes first, and ties keep the store's order.
4. **Given** "Newest", **Then** the most recently added products come first.
5. **Given** "Most popular", **Then** the products customers ordered most come first. Products nobody has ordered follow in the store's order.
6. **Given** a search or filters are active, **When** the customer changes the sort, **Then** the same products stay listed, only reordered, and the filters and search text are kept.
7. **Given** a customer has sorted the list, **When** they copy the address, switch language, or go back after opening a product, **Then** the same sort is shown.
8. **Given** JavaScript is turned off, **When** the customer picks a sort and submits, **Then** the page reloads with the list sorted.
9. **Given** an address with an unknown sort value, **When** it is opened, **Then** the page shows the default order without an error.

---

### User Story 2 - Browse long lists page by page (Priority: P1)

As the catalog grows, a customer browsing the shop, a category, search results or an occasion page sees a limited number of products per page, with clear page links and a "Showing 25–48 of 60" summary, so pages load quickly on a phone.

**Why this priority**: Without pagination, every product loads on one page, and that slows down phones as the catalog grows. Pagination comes with sorting because both change the same lists and addresses.

**Independent Test**: With more than one page of products, open `/en/shop`, move to page 2 with the page links, and check the summary, the products shown, and that page 2 has none of the products from page 1. Repeat in Arabic, after sorting and filtering, and with JavaScript turned off.

**Acceptance Scenarios**:

1. **Given** more matching products than fit on one page, **When** a listing page loads, **Then** it shows the first page, a range summary ("Showing 1–24 of 60"), and page navigation with previous, next and numbered page links.
2. **Given** all matching products fit on one page, **Then** no page navigation is shown.
3. **Given** a customer on page 2, **When** they change the sort, a filter or the search, **Then** they return to page 1 of the new results.
4. **Given** a customer opens a page number above the last page, **Then** they are taken to the last page. A page value that is not a whole number of 1 or more is treated as page 1.
5. **Given** a customer moves to another page, **Then** the view starts at the top of the product list, and screen readers hear which page is now shown.
6. **Given** the Arabic site, **Then** the page navigation reads right to left, with "previous" and "next" pointing in the right direction, and the numbers use the site's Western digits, as prices do.
7. **Given** JavaScript is turned off, **Then** every page link still works.
8. **Given** the phone filter sheet, **When** filters are changed, **Then** its "Show N products" count is the total number of matches, not just the current page.

---

### User Story 3 - Swipe through product photos on a phone (Priority: P2)

A customer on a product page swipes the large photo left or right on a phone to see the next or previous photo, taps thumbnails, or uses previous/next buttons and the arrow keys on a computer. The thumbnails show which photo is open.

**Why this priority**: The thumbnails already work. Swiping is what phone shoppers expect, and most orders happen on phones, but customers can already see every photo without it.

**Independent Test**: On a phone-sized screen, open a product with several photos, swipe through all of them in both languages, and check that the selected thumbnail follows the photo shown. Then turn JavaScript off and check every photo can still be reached.

**Acceptance Scenarios**:

1. **Given** a product with several photos on a touch screen, **When** the customer swipes toward the start of the reading direction, **Then** the next photo shows. In Arabic the direction is mirrored.
2. **Given** the last photo is showing, **When** the customer swipes for the next photo, **Then** the gallery stays on the last photo. It does not loop back to the first.
3. **Given** any photo is showing, **Then** the matching thumbnail is marked as current, and a screen reader hears "Photo 2 of 5" after the photo changes.
4. **Given** a keyboard user, **When** the gallery has focus and they press the arrow keys, **Then** the photo changes. The left and right keys follow the page's reading direction.
5. **Given** a vertical swipe on the photo, **Then** the page scrolls normally and the photo does not change.
6. **Given** JavaScript is turned off or has not loaded yet, **Then** the main photo is shown first and every other photo can still be reached on the page, for example by scrolling or by a link to each photo.
7. **Given** a product with only one photo (a sample that predates the two-photo minimum), **Then** no thumbnails, buttons or swipe are shown.

---

### User Story 4 - Admin chooses the main and hover photos (Priority: P2)

A staff member editing a product uploads several photos at once, reorders and removes them as before, and marks one photo as the **main photo** (shown on product cards and first in the gallery) and one other photo as the **hover photo** (the "view from above" that opens over the card on hover).

**Why this priority**: The card's main and hover photos matter a lot to how the shop looks. Today admins can only set them by reordering, which is easy to get wrong. This depends on the existing photo manager.

**Independent Test**: In the admin panel, edit a product. Upload three photos in one go, mark the fourth photo as main and the second as hover, save, and check the shop card, its hover, and the product gallery order. Repeat without JavaScript.

**Acceptance Scenarios**:

1. **Given** the product form, **When** the admin selects several photo files at once (with JavaScript), **Then** each is checked and uploaded on its own, with its own progress and error message. A failed file does not stop the others.
2. **Given** a product's photo list, **When** the admin marks a photo as main and saves, **Then** that photo is shown on product cards, in link previews, and first in the product gallery. The other photos keep their relative order after it.
3. **Given** a product's photo list, **When** the admin marks a different photo as hover and saves, **Then** that photo opens over the card on hover devices. It also stays in the gallery in its own position.
4. **Given** the admin chooses the photo that is currently hover as the main photo, **Then** it becomes main and the hover moves to the first other photo in order. The two can never be the same photo (with JavaScript the form updates at once; without it the server applies the same rule on save).
5. **Given** the admin removes the photo marked as hover, **Then** on save the hover becomes the first remaining photo that isn't the main photo, and the form shows this before saving when JavaScript is on.
6. **Given** the admin removes the photo marked as main, **Then** on save the first remaining photo in order becomes main.
7. **Given** a new product, **When** the admin uploads photos without choosing, **Then** the first photo is main and the second is hover, as today.
8. **Given** JavaScript is turned off, **Then** the admin can choose main and hover with plain form controls (for example one radio group each), together with the existing upload-one-at-a-time, typed positions and remove boxes.
9. **Given** another admin saved the product meanwhile, **Then** the save is refused as a stale write, as for every other product field.
10. **Given** an existing product before this feature, **Then** its current position-1 photo is its main photo and its position-2 photo is its hover photo, so the shop looks the same until an admin changes them.

---

### Edge Cases

- **Sort and filters together**: sorting never changes which products match. The total count and the phone sheet's count are the same for every sort.
- **Equal values**: products with the same price, the same "added" time (for example seeded together) or the same popularity always appear in the store's order. The order is the same on every load, so no product appears on two pages or is skipped.
- **Catalog changes between pages**: if a product is added, removed or repriced while a customer moves from page 1 to page 2, a product may move pages. This is acceptable, and the page never errors.
- **Deleted products and popularity**: orders of products that were later deleted count for nothing. Cancelled orders do not count.
- **No sales yet**: "Most popular" on a new store shows the store's order. The option is still offered.
- **Popularity is private**: sales numbers are never shown to customers. Only the order of the list reveals anything.
- **Empty results**: a search or filter with no matches shows the existing empty state with no page navigation, whatever the sort.
- **Search pages**: search results (`/shop?q=…`) cover all categories and use the same sort and pagination as the shop.
- **Occasion pages**: they have no filters, but they get the same sort control and pagination. An occasion with no products shows its existing empty state.
- **Indexing**: any view with a non-default sort or a page after the first is `noindex, follow` with a canonical link to the plain path, like filtered views today, so search engines don't list duplicates but still reach every product.
- **Photo loading**: on the product page only the main photo loads first, and the other gallery photos load when they are about to be shown, so the page doesn't get slower on phones.
- **Broken photo**: if a gallery photo fails to load, the gallery still works and shows the muted background for that slide. It does not collapse.
- **RTL**: swipe direction, arrow keys, previous/next icons and the page navigation are all mirrored in Arabic.
- **Photo limits**: the existing limits stay: 2 to 8 photos per product, a 4:5 crop, and the size and format rules. Selecting more files than there are free places uploads only up to the limit, and says how many were skipped.

## Requirements *(mandatory)*

### Functional Requirements

**Sorting**

- **FR-001**: The shop, every category page, search results and every occasion page MUST offer a "Sort by" control with five options: Recommended (the default, the store's own order), Price: low to high, Price: high to low, Newest, Most popular. All labels are translated.
- **FR-002**: "Price" sorts MUST use each product's current price. Ties MUST fall back to the store's order.
- **FR-003**: "Newest" MUST order products by when they were added to the store, newest first. Ties fall back to the store's order.
- **FR-004**: "Most popular" MUST order products by the total quantity ordered in non-cancelled orders (pending or delivered) placed in the last 90 days, highest first. Products with equal or no sales fall back to the store's order. The ranking MAY lag behind new orders by up to one hour.
- **FR-005**: The chosen sort MUST be part of the page address, so it survives reloads, sharing, the back button and the language switch. Unknown sort values MUST be ignored (the default is used).
- **FR-006**: Sorting MUST work together with the existing search, occasion, color and price filters, and MUST NOT change which products match.
- **FR-007**: Sorting MUST work without JavaScript (a plain form submit). With JavaScript, the list updates without a full page reload and shows the existing pending state while it loads.

**Pagination**

- **FR-008**: Listing pages MUST show at most 24 products per page. 24 fills whole rows on the 2-, 3- and 4-column grids.
- **FR-009**: When there is more than one page, the list MUST show a range summary ("Showing 25–48 of 60") and page navigation with previous and next links, the first and last page, and the pages around the current one. The current page is marked for assistive technology.
- **FR-010**: The page number MUST be part of the page address. A missing or invalid value means page 1. A number above the last page takes the customer to the last page.
- **FR-011**: Changing the sort, any filter or the search MUST return to page 1. Moving between pages MUST keep the sort, filters and search.
- **FR-012**: Pagination links MUST work without JavaScript. With JavaScript, moving pages shows the existing pending state, brings the list's top into view and announces the new page to screen readers.
- **FR-013**: Counts shown to the customer (result totals, the phone sheet's "Show N products") MUST count all matches, not just the current page.
- **FR-014**: Views with a non-default sort or a page after the first MUST be `noindex, follow` with a canonical link to the plain listing path.

**Product photo gallery**

- **FR-015**: The product page gallery MUST show the main photo first, followed by the product's other photos in the admin's order. The existing thumbnail row stays.
- **FR-016**: On touch screens, a horizontal swipe on the large photo MUST move to the next or previous photo, mirrored in Arabic. It stops at the first and last photo and does not loop. Vertical swipes MUST scroll the page as usual.
- **FR-017**: The gallery MUST also offer translated previous/next buttons, and the arrow keys while it has focus, mirrored in Arabic. The current thumbnail MUST be marked, and photo changes MUST be announced ("Photo 2 of 5").
- **FR-018**: Without JavaScript, every photo of the product MUST still be reachable on the page, and the main photo MUST be the first one shown.
- **FR-019**: Only the main photo may load immediately. Other gallery photos MUST load as they come close to being shown.
- **FR-020**: 360° views, videos and zoom MUST NOT be added (out of scope; constitution Principle V).

**Admin: main and hover photos**

- **FR-021**: In the product form, the admin MUST be able to mark one photo as **main** and one different photo as **hover**. Each mark is clearly shown on the photo and is keyboard-accessible, with translated labels in both languages. The main photo is always the first photo in the product's photo order: marking a photo as main moves it to the front, and the other photos keep their relative order. Moving another photo to the front by reordering makes that photo the main photo.
- **FR-022**: The main photo MUST be used on product cards, cart and order thumbnails, link previews and as the first gallery photo. The hover photo MUST be used as the card's hover ("view from above") photo.
- **FR-023**: Main and hover MUST always be two different photos of the same product. The server MUST guarantee this on save: a submitted choice that names the same photo for both, a removed photo, or no photo at all is resolved by the rules in FR-024, never stored as is and never shown as an error.
- **FR-024**: If the main or hover photo is removed, the server MUST pick replacements on save: main becomes the first remaining photo, and hover becomes the first remaining photo that is not main. The same hover replacement applies when the hover photo becomes main (marked as main, or moved to the front). The form MUST show the replacement before saving when JavaScript is on.
- **FR-025**: With JavaScript, the admin MUST be able to select several files in one go. Each file is prepared, checked and uploaded on its own, with its own progress and error. Files beyond the 8-photo limit are skipped, and the admin is told how many were skipped.
- **FR-026**: Upload, reorder and remove MUST keep working as they do today, including without JavaScript (one upload per post, typed positions, remove boxes). Without JavaScript, main and hover MUST be chosen with plain form controls.
- **FR-027**: Existing products MUST keep their current appearance: the photo in position 1 becomes main and the photo in position 2 becomes hover, with no action needed.
- **FR-028**: Choosing main and hover MUST follow the existing admin rules: admin-only on the server, stale saves refused, the change logged with ids only, and the shop updated on its next visit.

### Key Entities

- **Product photo** (exists): one of a product's 2 to 8 photos, with bilingual alt text and a position in the admin's order. This feature adds the **main** and **hover** roles: each product has exactly one main photo and exactly one hover photo, and they are different photos.
- **Listing view** (new, not stored): what a customer is looking at on a listing page. It is made of the page (shop, category, search or occasion), the existing filters, a **sort** (one of five) and a **page number**. All of it lives in the page address.
- **Product popularity** (derived, not entered): for each product, the quantity ordered in non-cancelled orders in the last 90 days. It comes from existing order lines and is used only for ordering, never shown to customers.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On every listing page, in both languages, each of the five sort options puts products in the correct order in 100% of automated checks. This includes ties, filters and search.
- **SC-002**: Paging through a listing of any size shows each matching product exactly once across all pages, for every sort.
- **SC-003**: A listing page with 200 products in the catalog shows its first page to a phone visitor as quickly as a listing with 24 products does today: no more than 10% slower on a mid-range phone over a 4G connection.
- **SC-004**: On a phone, a customer can see every photo of a product with swipes alone, in both languages, and every photo can be reached with JavaScript turned off.
- **SC-005**: A staff member can change a product's main and hover photos and see the change on the shop card within one save and one page visit, with or without JavaScript.
- **SC-006**: After the release, product cards look the same as before for every existing product until an admin changes them.
- **SC-007**: All new controls (sort, page navigation, gallery buttons, main/hover choices) pass the existing automated accessibility checks with no new violations, in both languages.

## Assumptions

- **Default order**: the requirement lists four sort options. A fifth, "Recommended" (the store's current order, set by product position), is kept as the default, so today's behaviour and the admin's ordering still matter.
- **"Most popular"** means units ordered in non-cancelled orders over the last 90 days. A 90-day window keeps the list current for a seasonal product, and counting units rather than order count matches what customers actually buy. There are no reviews or view counts to use, and adding view tracking is out of scope.
- **"Newest"** uses the date the product was first added, not when it was last edited.
- **"Search pages"** are the shop's search results (`/shop?q=…`). There is no separate search page.
- **Page size** is 24, with numbered page links rather than "load more" or endless scrolling, because links work without JavaScript, can be shared and bookmarked, and keep the footer reachable.
- **Gallery order**: the main photo is always first in the gallery. Marking a photo as main moves it to the front of the order, and the others keep their relative order. There is no separate gallery order.
- **Photo limits** (2 to 8 per product, 4:5, size and format rules) and photo storage are unchanged. A product always has at least two photos, so a hover photo always exists.
- **Admin product list** pagination (008) already exists and is unchanged. Sorting and pagination here are for the customer-facing lists only. The home page's featured list is unchanged.
- **Occasion pages** may stop being fully prerendered, since sort and page come from the address, like the shop pages. They must still load as quickly as the shop does.
- **Out of scope**: 360° views, videos, zoom or lightbox, drag-and-drop reordering in the admin, sorting by name or rating, customer-chosen page sizes, and infinite scroll.

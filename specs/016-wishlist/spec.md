# Feature Specification: Wishlist

**Feature Branch**: `016-wishlist`

**Created**: 2026-11-22

**Status**: Draft

**Input**: User description: "Wishlist. Requirements: heart icon on product cards and product
pages to add or remove from the wishlist; wishlist page with an option to move items to the
cart; logged-in users only, guests are asked to log in. Out of scope: sharing wishlists."

## Clarifications

### Session 2026-11-22

- Q: When a guest presses a heart and then logs in, is that product saved automatically? → A: Yes,
  after login, returning them to the page they were on; a guest who signs up instead does not get
  it saved automatically.
- Q: Should the header show a wishlist icon or count? → A: No; the wishlist is reached only from
  the account menu ("My wishlist").
- Q: What does "Move to cart" do for a product already in the cart? → A: Adds one more (quantity
  +1, within the cart's limits) and removes it from the wishlist, exactly like "Add to cart".

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Save and unsave products with the heart (Priority: P1)

A logged-in customer browsing the shop, a category, an occasion page, search results, the home
page or a product page sees a bouquet they like but aren't ready to buy. They press the heart on
its card or product page. The heart fills in, a short message confirms the product was saved,
and they stay where they are. Pressing the filled heart again removes the product from their
wishlist and the heart goes back to an outline. Wherever the product appears, its heart shows
whether it is saved.

**Why this priority**: Saving is the heart of the feature; nothing else matters until a customer
can put products in their wishlist and take them out again.

**Independent Test**: Logged in, in English and Arabic, save one product from a shop card and
another from its product page; confirm both hearts are filled, the same products show filled
hearts on other pages, and pressing one again empties it.

**Acceptance Scenarios**:

1. **Given** a logged-in customer and a product card or product page whose product is not saved,
   **When** they press the heart, **Then** the product is added to their wishlist, the heart
   shows as filled, a short notice confirms it (announced to screen readers), and the page and
   scroll position do not change.
2. **Given** a saved product, **When** the customer presses its filled heart, **Then** the
   product is removed from the wishlist, the heart shows as an outline, and a short notice
   confirms the removal.
3. **Given** a saved product, **When** the customer later sees it on any other listing or its
   product page (after a reload, on another page, or on another device where they are logged
   in), **Then** its heart shows as filled.
4. **Given** the save or removal is in progress, **When** the customer looks at the heart,
   **Then** it shows a pending state and cannot be pressed again until it finishes; if it fails,
   the heart returns to its previous state and a translated message invites them to try again.
5. **Given** a screen reader or keyboard user, **When** they reach a heart, **Then** it is
   reachable with the keyboard, its accessible name names the product (for example "Save Blush
   Rose Posy to wishlist" / "Remove Blush Rose Posy from wishlist") and it reports whether it is
   pressed, translated in both languages.
6. **Given** scripts have not loaded or are turned off, **When** the customer presses a heart,
   **Then** the product is still saved or removed and they return to the same page, where the
   heart shows the new state.
7. **Given** a sold-out product, **When** the customer presses its heart, **Then** it can be
   saved like any other product.

---

### User Story 2 - Guests are asked to log in (Priority: P1)

A visitor who is not logged in presses a heart. Instead of saving anything, the store takes them
to the login page with a short note explaining that a wishlist needs an account. After they log
in, they come back to the page they were on and the product they chose is now in their wishlist.

**Why this priority**: The wishlist is for accounts only, and guests will see the hearts too; they
must get a clear, helpful path rather than a dead button. It is part of the minimum feature.

**Independent Test**: As a guest, press a heart on a shop card; confirm the login page shows the
wishlist note, log in, and confirm you land back on the shop with that product's heart filled and
the product listed on the wishlist page.

**Acceptance Scenarios**:

1. **Given** a guest, **When** they look at product cards and product pages, **Then** every heart
   shows as an outline (nothing is saved for guests).
2. **Given** a guest, **When** they press a heart, **Then** nothing is saved and they are taken to
   the login page, which shows a translated note that saving to a wishlist needs them to log in,
   with the usual link to create an account.
3. **Given** a guest sent to the login page from a heart, **When** they log in successfully,
   **Then** they return to the page they came from and the chosen product is in their wishlist
   (if it was already there, it stays saved once).
4. **Given** a guest sent to the login page from a heart, **When** the chosen product no longer
   exists by the time they log in, **Then** they still return to the page they came from, nothing
   is saved, and no error blocks them.
5. **Given** a guest opens the wishlist page directly, **When** it loads, **Then** they are sent to
   the login page with the same note, and after logging in they land on their wishlist.
6. **Given** a guest, **When** they press a heart with scripts turned off, **Then** the same login
   flow happens.

---

### User Story 3 - View the wishlist and move items to the cart (Priority: P1)

A logged-in customer opens "My wishlist" from the account menu. They see every product they
saved, newest first, each with its photo, name in the current language (linking to the product
page), current price and whether it is in stock. For a product they now want to buy, they press
"Move to cart": one of it goes into the cart, it leaves the wishlist, and the header cart count
goes up. They can also remove a product from the list. An empty wishlist says so and points to
the shop.

**Why this priority**: A wishlist that cannot be looked at or turned into a purchase has no value;
moving to the cart is the explicit requirement that connects saving to buying.

**Independent Test**: Logged in with three saved products (one sold out), open the wishlist page
in both languages; move one in-stock product to the cart and confirm it left the wishlist and the
cart count rose by 1; confirm the sold-out one cannot be moved; remove the last one and see the
empty state.

**Acceptance Scenarios**:

1. **Given** a customer with saved products, **When** they open the wishlist page, **Then** each
   product shows its main photo, its name linking to its product page, its current price and, if
   sold out, an "Out of stock" label, newest saved first, with the number of saved products.
2. **Given** an in-stock saved product, **When** the customer presses "Move to cart", **Then** one
   of that product is added to their cart (or its cart quantity rises by 1 if already there), the
   product is removed from the wishlist, the header cart count updates, and a notice confirms the
   move with a "View cart" link.
3. **Given** a sold-out saved product, **When** the customer looks at it, **Then** "Move to cart"
   is unavailable and the product stays in the wishlist until they remove it or it is back in
   stock.
4. **Given** the cart cannot take the product (its cart quantity is already at the per-product
   limit or its stock, the cart already holds the maximum number of different products, or it
   sold out since the page loaded), **When** the customer presses "Move to cart", **Then** the
   cart is not changed, the product stays in the wishlist, and a translated message explains why.
5. **Given** a saved product, **When** the customer presses its "Remove" control, **Then** it
   leaves the wishlist and a notice confirms which product was removed.
6. **Given** an empty wishlist, **When** the customer opens the page, **Then** it says the
   wishlist is empty, explains the heart, and links to the shop.
7. **Given** scripts are turned off, **When** the customer moves or removes a product, **Then** the
   action still works and the wishlist page reloads showing the result and a confirmation.
8. **Given** the wishlist page in Arabic, **When** it renders, **Then** names are in Arabic, prices
   use the Arabic currency formatting, and the layout reads right to left.

---

### Edge Cases

- **Price changes after saving**: the wishlist always shows the product's current price; it does
  not remember the price at the time of saving.
- **Product deleted from the store**: it disappears from the wishlist and from the saved count;
  no notice is needed because nothing was being bought.
- **Product back in stock**: its "Out of stock" label disappears and "Move to cart" becomes
  available the next time the wishlist loads. No back-in-stock alert is sent.
- **Wishlist full**: saving a new product when the wishlist already holds the maximum (100) is
  refused with a translated message suggesting removing some products; removing still works.
- **Saving an already saved product** (two tabs, a repeated press, the guest login flow): the
  product stays saved once; it is never listed twice.
- **Removing a product that is no longer saved** (removed in another tab): the result is the same
  as a successful removal; no error is shown.
- **Unknown or invalid product sent with a save**: nothing is saved and a translated error is
  shown.
- **Logging out**: hearts return to outlines on that device; the wishlist stays saved in the
  account and returns at the next login.
- **Session expires while browsing**: pressing a heart then follows the guest login flow; after
  logging back in the product is saved.
- **Scripts turned off**: hearts first show as outlines even for saved products, and show the
  result after a press; the wishlist page always lists the saved products (FR-006).
- **Moving a product that is no longer saved** (removed or moved in another tab): nothing changes,
  a short message says the product is no longer in the wishlist, and the list refreshes.
- **Language switch**: the wishlist contents do not change; names and number formats follow the
  new language.
- **Staff accounts**: staff who are also customers have a wishlist like anyone else; the admin
  panel does not show customers' wishlists.

## Requirements *(mandatory)*

### Functional Requirements

**Heart control**

- **FR-001**: Every product card (shop, category, occasion, search results, home page featured
  products) and every product page MUST show a heart control for that product, placed so it
  does not hide the product photo's main subject or the "Add to cart" button and works the same
  in both reading directions.
- **FR-002**: For a logged-in customer, the heart MUST show whether the product is in their
  wishlist (filled when saved, outline when not); pressing it MUST save an unsaved product or
  remove a saved one.
- **FR-003**: After a save or removal, the customer MUST stay on the same page and see the heart's
  new state and a short translated notice (announced to screen readers, never blocking the page);
  a product page and a card for the same product MUST agree after the next load.
- **FR-004**: While a save or removal is in progress, the heart MUST show a pending state and MUST
  NOT accept another press; a failure MUST restore its previous state and show a translated,
  actionable message.
- **FR-005**: The heart MUST be keyboard accessible, MUST report its pressed state, and its
  translated accessible name MUST name the product and the action.
- **FR-006**: Saving and removing MUST work without scripts, through ordinary form submissions
  that return the customer to the same page. Without scripts, hearts on product cards and product
  pages first show as outlines, even for saved products. After a press, that heart shows the
  result. The wishlist page always shows the saved products correctly. FR-002's saved state
  applies once scripts have run.

**Guests**

- **FR-007**: For guests, every heart MUST show as an outline, and pressing it MUST save nothing
  and send them to the login page with a translated note that a wishlist needs an account.
- **FR-008**: After a guest sent from a heart logs in, they MUST return to the page they came from
  and the chosen product MUST be in their wishlist (unless it no longer exists or the wishlist is
  full, in which case they return without it and, when full, see the "wishlist full" message once
  scripts have run; without scripts the heart simply stays an outline).
- **FR-009**: The wishlist page MUST be available to logged-in customers only; guests opening it
  MUST be sent to the login page with the wishlist note and returned to the wishlist after
  logging in.

**Wishlist page**

- **FR-010**: The account menu MUST include a "My wishlist" link to the wishlist page. This is
  the only way into the wishlist from the site's chrome; the header gets no wishlist icon or count.
- **FR-011**: The wishlist page MUST list each saved product with its main photo, its name in the
  current language linking to its product page, its current price and an "Out of stock" label
  when sold out, newest saved first, and MUST show how many products are saved.
- **FR-012**: Each in-stock product MUST have a "Move to cart" action that adds one of it to the
  customer's cart following the existing cart rules (per-product limit, stock cap, maximum number
  of different products) and, only if the add succeeds, removes it from the wishlist. Both MUST
  happen together: the product is never lost from both, nor left in the wishlist after a
  successful add.
- **FR-013**: When the cart cannot take the product, "Move to cart" MUST change nothing and show a
  translated message giving the reason (limit reached, cart full, or out of stock).
- **FR-014**: Sold-out products MUST stay in the wishlist with "Move to cart" unavailable.
- **FR-015**: Each product MUST have a "Remove" action that removes it from the wishlist, with a
  translated confirmation naming the product.
- **FR-016**: After a move or removal, the list, saved count and header cart count MUST update
  without a full page reload when scripts are available, with a pending state on the affected
  product; without scripts, the page reloads showing the result.
- **FR-017**: An empty wishlist MUST show an empty-state message explaining how to save products
  and a link to the shop.
- **FR-018**: The wishlist page MUST NOT be indexed by search engines.

**Rules**

- **FR-019**: A wishlist MUST hold each product at most once and at most 100 products; saving a
  101st product is refused with a translated message.
- **FR-020**: Products deleted from the store MUST no longer appear in the wishlist or its count.
- **FR-021**: Prices MUST be the store's current prices, shown in the store currency and formatted
  for the current language; the wishlist stores no prices (constitution Principle VIII).
- **FR-022**: Every save, removal and move MUST be validated on the server (logged in, product
  exists, limits); invalid requests change nothing.
- **FR-023**: A customer MUST only ever see and change their own wishlist; it MUST never be
  visible to or changeable by anyone else, including through the product pages' saved states
  (constitution Principle VI). Wishlists are not shared in any form.
- **FR-024**: A wishlist MUST belong to its account only, stay saved across logouts and devices,
  and be removed together with the account if the account is ever removed.
- **FR-025**: Product listings and product pages MUST keep loading as fast as today for everyone;
  showing saved states MUST NOT delay the page content.

**Quality**

- **FR-026**: All wishlist text (heart labels, notices, errors, login note, page, empty state)
  MUST exist in English and Arabic, and the heart and wishlist page MUST lay out correctly right
  to left.
- **FR-027**: The wishlist rules (one entry per product, the 100 limit, move-to-cart outcomes)
  MUST be covered by automated tests (constitution Principle IV).

### Key Entities

- **Wishlist entry**: One product saved by one customer, with when it was saved (for ordering).
  It refers to the product and stores no price; each customer has at most one entry per product
  and at most 100 entries.
- **Customer account** (existing): owns its wishlist entries.
- **Product** (existing): supplies the name in each language, main photo, slug, current price and
  whether it is in stock.
- **Cart** (existing): receives products moved from the wishlist, under its existing rules.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A logged-in customer can save or unsave a product in one press from any product
  card or product page, without leaving the page.
- **SC-002**: The heart's new state and confirmation appear within 1 second on a typical
  connection.
- **SC-003**: A guest who presses a heart and logs in finds that product in their wishlist and is
  back on the original page in 100% of test runs.
- **SC-004**: Moving a product to the cart takes one press, and in every test case the product is
  either in the cart and gone from the wishlist, or unchanged in both with a reason shown.
- **SC-005**: The saved state shown by hearts matches the wishlist page on 100% of pages checked,
  in both languages and on a second device.
- **SC-006**: Every wishlist action can be completed with a keyboard alone and with scripts turned
  off, and automated accessibility checks of the wishlist page and the heart report no serious
  issues in either language.
- **SC-007**: Shop, category, occasion and product pages load no slower for guests or customers
  than before the feature.

## Assumptions

- Sharing wishlists is out of scope, as are multiple or named lists, notes on saved products,
  price-drop or back-in-stock alerts and emails, a "move all to cart" action, and any admin view
  of wishlists.
- Wishlists are for logged-in customers only; there is no guest wishlist and therefore nothing to
  merge at login apart from the single product a guest chose before being sent to log in.
- If a guest who was sent to the login page creates a new account instead of logging in, the
  chosen product is not saved automatically; they can save it after logging in.
- "Move to cart" moves one unit, the same as "Add to cart" on a product card, and removes the
  product from the wishlist only when the cart accepts it.
- The wishlist page lives with the other account pages and is reached from the account menu; the
  header gets no separate wishlist icon or count.
- The limit of 100 saved products is a protective limit and can change later without affecting
  the design.
- The existing accounts, login page (with its notes per reason), product cards, product pages,
  cart rules and stock information are reused.

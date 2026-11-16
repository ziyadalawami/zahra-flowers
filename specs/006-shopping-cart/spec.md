# Feature Specification: Shopping Cart

**Feature Branch**: `006-shopping-cart`

**Created**: 2026-11-16

**Status**: Draft

**Input**: User description: "Shopping cart. Requirements: add to cart from product cards and
product pages. Cart page: change quantity, remove items, see item prices and total. Cart icon in
the header shows the number of items. Cart works for guests and is saved to the account for
logged-in users. When a guest logs in, their cart is kept. Out of scope: checkout, coupons,
delivery fees, and stock limits."

## Clarifications

### Session 2026-11-16

- Q: When a guest with items logs in to an account that already has a saved cart, what happens
  to the two carts? → A: Merge: products from both are kept; quantities of a product in both are
  added together, capped at the per-product limit.
- Q: How should the store confirm that a product was added? → A: A short notice naming the
  product with a "View cart" link; it disappears on its own after a few seconds and never blocks
  the page.
- Q: Does the header cart number count every item or only different products? → A: Every item
  (the total quantity): 3 of one bouquet plus 1 plant shows 4, matching the cart page's item total.
- Q: What is the most of one product a shopper can put in the cart? → A: 10.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Add products to the cart (Priority: P1)

A visitor browsing the shop, an occasion page, search results or a product page sees something
they like and adds it to their cart. From a product card this takes one tap; on a product page
they can first choose how many they want. They stay where they are, see a short confirmation
naming the product with a link to the cart, and the cart icon in the header now shows the new
number of items. Adding a product that is already in the cart raises its quantity instead of
adding a second line.

**Why this priority**: Nothing else in the cart matters until a visitor can put something in it.
This replaces today's "ordering isn't available yet" notice with the store's core action.

**Independent Test**: As a guest, in English and Arabic, add one product from a shop card and two
of another from its product page; confirm the header shows 3, the confirmation names each
product, and the page did not change.

**Acceptance Scenarios**:

1. **Given** a product card on the shop, a category, an occasion, search results or the home
   page, **When** the visitor presses its "Add to cart" button, **Then** one of that product is
   added, the visitor stays on the same page and scroll position, a short notice names the
   product and offers a "View cart" link, and the header count goes up by 1.
2. **Given** the notice is showing, **When** about 6 seconds pass without the pointer or keyboard
   focus on it, **Then** it disappears on its own; the visitor can also close it at once, and it
   never covers or blocks the rest of the page.
3. **Given** a product page, **When** the visitor sets the quantity to 3 and presses "Add to
   cart", **Then** 3 of that product are added and the header count goes up by 3.
4. **Given** a product already in the cart with quantity 2, **When** the visitor adds it again,
   **Then** the cart still has one line for it, now with quantity 3.
5. **Given** the add is in progress, **When** the visitor looks at the button, **Then** it shows
   a pending state and cannot be pressed again until the add finishes.
6. **Given** the add fails (for example the connection drops), **When** it finishes, **Then** a
   translated message says the product was not added and invites the visitor to try again, and
   the header count is unchanged.
7. **Given** scripts have not loaded or are turned off, **When** the visitor presses "Add to
   cart", **Then** the product is still added and the visitor returns to the same page with a
   confirmation under the button and a link to the cart; the header count appears once scripts
   run, and the cart page always shows the exact contents.

---

### User Story 2 - Review and change the cart (Priority: P1)

A visitor opens the cart from the header icon. They see each product they added with its photo,
name (in the current language), unit price, quantity and line total, and the cart total at the
bottom. They raise or lower a quantity, or remove a product, and the line totals, cart total and
header count update straight away. An empty cart says so and points back to the shop.

**Why this priority**: A cart the visitor cannot check or correct is not usable; together with
User Story 1 this is the minimum useful cart.

**Independent Test**: With three different products in the cart, open the cart page in both
languages, change one quantity, remove one product, and confirm every line total, the cart total
and the header count match the new contents, then remove the last product and see the empty
state.

**Acceptance Scenarios**:

1. **Given** a cart with products, **When** the visitor opens the cart page, **Then** each line
   shows the product's main photo, its name linking to its product page, its current unit price,
   its quantity and its line total (unit price × quantity), and the page shows the cart total
   (the sum of the line totals) and the total number of items.
2. **Given** a line with quantity 2, **When** the visitor increases it to 3, **Then** the line
   total, cart total and header count update to match, and lines appear in the order they were
   first added.
3. **Given** a line with quantity 1, **When** the visitor looks at the decrease control, **Then**
   it is disabled; removing the product is done with that line's "Remove" control.
4. **Given** a line, **When** the visitor presses "Remove", **Then** the line disappears, the
   totals and header count update, and a message confirms which product was removed (without
   scripts, the reloaded cart page simply no longer lists it).
5. **Given** the visitor types a quantity directly, **When** they enter a whole number from 1 to
   the per-product limit, **Then** it is saved; **When** they enter anything else (0, a negative
   number, a decimal, letters or a number above the limit), **Then** the previous quantity is
   kept and a translated message explains the allowed range.
6. **Given** an empty cart, **When** the visitor opens the cart page, **Then** it says the cart
   is empty and offers a link to the shop, and no total is shown.
7. **Given** a change is being saved, **When** the visitor looks at that line, **Then** it shows
   a pending state; if saving fails, the line returns to its previous values and a translated
   message invites the visitor to try again.
8. **Given** the cart page in Arabic, **When** it renders, **Then** product names are in Arabic,
   prices and quantities use the Arabic number and currency formatting, and the layout reads
   right to left.

---

### User Story 3 - The cart count in the header (Priority: P2)

On every page, the cart icon in the header shows how many items are in the cart, so the visitor
always knows the cart is working and how full it is.

**Why this priority**: It is the constant, low-cost reassurance that adding worked. The cart is
usable without it (the confirmation and cart page cover the basics), so it follows the P1 stories.

**Independent Test**: Add, change and remove items from different pages in both languages and
confirm the header count always equals the sum of quantities on the cart page, including after a
reload and after switching language.

**Acceptance Scenarios**:

1. **Given** a cart with a total quantity of 4 across 2 lines, **When** any page loads, **Then**
   the header cart icon shows 4, formatted for the current language.
2. **Given** an empty cart, **When** any page loads, **Then** the icon shows no number.
3. **Given** a total quantity above 99, **When** the header renders, **Then** the badge shows
   "99+" while the cart page shows the exact number.
4. **Given** a screen reader user, **When** they reach the cart icon, **Then** its accessible
   name includes the item count (for example "Cart, 4 items"), translated with correct plural
   forms in both languages.
5. **Given** the visitor switches language, **When** the new page loads, **Then** the cart and
   its count are unchanged.

---

### User Story 4 - A cart that follows the shopper (Priority: P2)

A guest's cart stays on their device when they leave and come back. When they log in, whatever
they had added as a guest is kept and joins any cart already saved to their account. Once logged
in, their cart is saved to their account, so they see the same cart on any device where they log
in. Logging out leaves their cart saved in the account, and the device shows an empty guest cart.

**Why this priority**: The cart must survive normal browsing for both guests and customers, and
losing a cart at login is a classic reason shoppers give up. It builds on Stories 1 and 2.

**Independent Test**: As a guest, add products, close and reopen the browser, and confirm they
are still there; log in to an account that already has a saved cart and confirm the result holds
every product from both; log in on a second browser and confirm the same cart appears.

**Acceptance Scenarios**:

1. **Given** a guest with products in their cart, **When** they close the browser and come back
   within 30 days on the same device and browser, **Then** the cart is unchanged.
2. **Given** a guest with products in their cart and an account with no saved cart, **When** they
   log in, **Then** the account's cart now holds exactly the guest's products and quantities.
3. **Given** a guest cart with product A × 2 and product B × 1, and an account cart with product
   B × 3 and product C × 1, **When** the guest logs in, **Then** the account's cart holds A × 2,
   B × 4 and C × 1, and the header count shows 7.
4. **Given** a merge would push a product above the per-product limit, **When** the guest logs
   in, **Then** that product's quantity is set to the limit and the cart page tells the visitor
   the quantity was capped.
5. **Given** a logged-in customer, **When** they change their cart and then log in on another
   device, **Then** the other device shows the same cart.
6. **Given** a logged-in customer with products in their cart, **When** they log out, **Then**
   the header shows an empty cart on that device, and logging back in brings the saved cart back.
7. **Given** a guest who signs up, **When** they verify their email and log in, **Then** the
   products they added as a guest are in their new account's cart.

---

### Edge Cases

- **Price changes after adding**: the cart always shows and totals each product at its current
  store price; it does not remember the price at the time of adding.
- **Product removed from the store**: on the next visit to the cart, its line is dropped, the
  totals and count exclude it, and a translated notice says a product is no longer available.
- **Many new carts from one connection**: creating more than 30 new guest carts in an hour from
  the same connection is refused with a translated "try again later" message; existing carts keep
  working.
- **Unknown or invalid product sent with an add**: nothing is added and a translated error is
  shown; the cart is unchanged.
- **Adding beyond the per-product limit**: the quantity is set to the limit and the confirmation
  says the limit was reached.
- **Too many different products**: when the cart already holds the maximum number of lines, adding
  a new product is refused with a translated message; adding more of a product already in the
  cart still works up to its limit.
- **Two tabs open**: a change in one tab is reflected in the other the next time that tab loads or
  changes the cart; the cart never ends up with two lines for the same product.
- **Session expires while shopping**: the visitor becomes a guest; their account cart stays saved
  and returns when they log in again (merged with anything added as a guest meanwhile).
- **Guest storage cleared or blocked**: the guest sees an empty cart; nothing breaks, and a
  logged-in customer's cart is unaffected because it is kept with the account.
- **Language switch**: the cart contents do not change; names and number formats follow the new
  language.
- **Cart page without scripts**: quantities can be changed and lines removed with ordinary form
  submissions, returning to the cart page with updated totals.
- **No checkout yet**: the cart page offers no checkout or payment button, and nothing suggests
  one is coming (constitution Principle V).

## Requirements *(mandatory)*

### Functional Requirements

**Adding**

- **FR-001**: Every product card (shop, category, occasion, search results, home page featured
  products) MUST have an "Add to cart" button that adds one of that product.
- **FR-002**: The product page MUST let the visitor choose a quantity (default 1, whole numbers
  from 1 to the per-product limit) and add that quantity. This replaces the current "ordering
  isn't available yet" notice.
- **FR-003**: Adding a product already in the cart MUST increase that line's quantity; a cart MUST
  never hold two lines for the same product.
- **FR-004**: After a successful add, the visitor MUST stay on the same page and see the updated
  header count and a short notice naming the product with a "View cart" link. The notice MUST be
  announced to screen readers, MUST NOT block or cover the page's controls, MUST stay while the
  pointer or keyboard focus is on it, MUST have a close control, and otherwise disappears on its
  own after about 6 seconds. No cart panel or drawer opens.
- **FR-005**: While an add is in progress, its button MUST show a pending state and MUST NOT
  accept another press; a failed add MUST show a translated, actionable message and leave the
  cart unchanged.
- **FR-006**: Adding, changing quantities and removing MUST work without scripts, through ordinary
  form submissions that return the visitor to the same page.

**Cart page**

- **FR-007**: The cart page MUST list each line with the product's main photo, its name in the
  current language linking to its product page, its unit price, its quantity and its line total,
  in the order the products were first added.
- **FR-008**: The cart page MUST show the cart total (the sum of line totals) and the total number
  of items. No delivery fee, tax, discount or checkout action is shown.
- **FR-009**: The visitor MUST be able to increase and decrease each line's quantity and type a
  quantity directly; the decrease control is disabled at 1.
- **FR-010**: The visitor MUST be able to remove a line. With scripts, the removal is confirmed
  with a translated message naming the product; without scripts, the reloaded cart page no longer
  lists it.
- **FR-011**: A quantity outside whole numbers 1 to the per-product limit MUST be rejected with a
  translated message stating the allowed range, keeping the previous quantity.
- **FR-012**: After any change, the line totals, cart total and header count MUST update without a
  full page reload when scripts are available; each changing line shows a pending state, and a
  failed change restores the previous values with a translated message.
- **FR-013**: An empty cart MUST show an empty-state message with a link to the shop.
- **FR-014**: The cart page MUST NOT be indexed by search engines.

**Rules and limits**

- **FR-015**: Each line's quantity MUST be a whole number from 1 to 10 (the per-product limit).
- **FR-016**: A cart MUST hold at most 50 different products; adding a 51st new product is
  refused with a translated message.
- **FR-017**: Unit prices, line totals and the cart total MUST be computed by the store from its
  own current product prices, in whole units of the store currency's smallest unit; prices or
  totals sent by the browser MUST be ignored (constitution Principles II and VIII).
- **FR-018**: All amounts MUST be shown in the store currency, formatted for the current language.
- **FR-019**: Every request that adds, changes or removes cart items MUST be validated on the
  server (product exists, quantity in range); invalid requests change nothing.
- **FR-020**: Products no longer in the store MUST be left out of the cart's lines, totals and
  count from the next read, with a translated notice on the cart page that stays until the visitor
  dismisses it.

**Header**

- **FR-021**: Once scripts have run, the header cart icon MUST show the cart's total quantity on
  every page in both languages, show no number when the cart is empty, and show "99+" above 99.
- **FR-022**: The cart icon's accessible name MUST include the item count with correct plural
  forms in English and Arabic.

**Guests and accounts**

- **FR-023**: Guests MUST be able to use every cart feature without an account. A guest cart is
  kept on that device and browser for 30 days after its last change.
- **FR-024**: A logged-in customer's cart MUST be saved to their account and be the same on every
  device where they are logged in.
- **FR-025**: When a guest with a non-empty cart logs in, their guest cart MUST be merged into the
  account cart: products in only one cart are kept as they are, quantities of products in both
  are added together and capped at the per-product limit (with a notice when capped), and if the
  merged cart would exceed 50 lines the account's existing lines are kept first and the remaining
  guest lines are added in the order they were added until the limit, with a notice that some
  products could not be added. The guest cart is then emptied.
- **FR-026**: On logout, the account cart MUST stay saved; the device then shows an empty guest
  cart.
- **FR-027**: A customer MUST only ever read or change their own account cart; one customer's
  cart MUST never be visible to or changeable by anyone else (constitution Principle VI).
- **FR-028**: An account's saved cart MUST belong to that account only and MUST be removed
  together with the account if the account is ever removed.

**Quality**

- **FR-029**: All cart text (buttons, labels, confirmations, errors, empty state, notices) MUST
  exist in English and Arabic, and the cart page and controls MUST lay out correctly right to
  left.
- **FR-030**: All cart controls MUST be usable with a keyboard alone and have translated
  accessible labels (for example "Increase quantity of Blush Rose Posy").
- **FR-031**: The cart's price and total calculations, quantity rules and guest-to-account merge
  MUST be covered by automated tests (constitution Principle IV).

### Key Entities

- **Cart**: The set of products a shopper intends to buy. Belongs either to one guest (on one
  device and browser) or to one customer account, never both. Has its lines and when it was last
  changed.
- **Cart line**: One product in a cart with its quantity (1–10) and when it was first added (for
  ordering). It refers to the product and does not store a price; prices are always read from the
  product.
- **Product** (existing): supplies the name in each language, main photo, slug and current price.
- **Customer account** (existing): owns at most one saved cart.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A visitor can add a product from a product card in one tap and from a product page
  in at most three actions (choose quantity, add), without leaving the page.
- **SC-002**: After an add or a change, the confirmation and updated header count appear within
  1 second on a typical connection.
- **SC-003**: In every test case, each line total equals unit price × quantity and the cart total
  equals the sum of line totals, exactly, with no rounding differences.
- **SC-004**: The header count equals the cart page's total quantity on 100% of pages checked, in
  both languages.
- **SC-005**: 100% of products and quantities in a guest cart are present in the account cart
  after login (subject only to the stated limits).
- **SC-006**: A guest cart is still present after closing and reopening the browser, and a
  logged-in customer's cart appears unchanged on a second device.
- **SC-007**: Every cart action can be completed with a keyboard alone and with scripts turned
  off, and automated accessibility checks of the cart page and confirmation report no serious
  issues in either language.

## Assumptions

- Checkout, payment, coupons, delivery fees, taxes, stock and availability limits are out of
  scope; the cart page shows the products total only and has no checkout button.
- The cart does not lock in prices: it always uses the current store price, since nothing is
  ordered yet.
- The per-product limit of 10 (clarified) and the 50-line cart limit are protective limits, not
  stock rules; they can change later without affecting the design.
- A guest cart is tied to one device and browser and is kept for 30 days after its last change;
  it is not shared between devices.
- Merging (adding quantities together) is the chosen login behaviour, so nothing the guest added
  is lost and nothing already in the account disappears.
- The existing `/cart` route, header cart icon, accounts and product data are reused; the cart
  page replaces today's "coming soon" placeholder.
- Gift messages and delivery dates belong to checkout and are not part of the cart.

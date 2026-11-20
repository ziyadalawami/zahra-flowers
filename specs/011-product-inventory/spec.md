# Feature Specification: Product Inventory and Stock

**Feature Branch**: `011-product-inventory`

**Created**: 2026-11-20

**Status**: Draft

**Input**: User description: "Product inventory and stock. Each product has a stock count that the admin can edit. Out-of-stock products show a label and can't be added to the cart. Cart quantity can't go above available stock. Stock goes down when an order is placed and back up if it's cancelled. Admin sees which products are low or out of stock. Out of scope: product variants and supplier management."

## Context: what already exists

- Products (004, 008) have no stock. Any product can be added to the cart and ordered in any amount up to the cart's own limits: at most 10 of one product and 50 lines per cart (006).
- Customers place cash-on-delivery orders (007). Placing an order is a single step that checks the cart against what the customer reviewed, copies names and prices into the order and empties the cart. A cart never reserves anything.
- Staff (008) add, edit and delete products in the admin panel, and change an order's status between Pending, Delivered and Cancelled in any direction, after a confirmation. Product saves are refused if another admin saved the product meanwhile.
- The shop, category, search and occasion pages (005, 010) list products with filters, sorting and pagination. Product cards and the product page carry an "Add to cart" button.

This feature adds stock to those parts. It does not replace them.

## Clarifications

### Session 2026-11-20

- Q: When staff change a Delivered order to Cancelled, do its quantities go back into stock? → A: No. Delivered flowers can't be resold, so stock is unchanged. Only cancelling a Pending order returns stock.
- Q: What stock do products that exist before this feature start with? → A: A fixed starting count of 20 for every existing product, so the shop looks the same at release. Staff adjust counts afterwards.
- Q: How is "low stock" defined? → A: One store-wide threshold: a product is low stock when it has 5 or fewer units (and more than 0).
- Q: When a product's stock drops below the quantity in a customer's cart, does the cart page lower it by itself? → A: No. Viewing the cart never changes it. The line shows "Only N available" or "Out of stock", checkout is blocked until the customer fixes it, and a one-click button lowers the quantity to N.
- Q: When staff save a product's stock, do they type a new total or a change? → A: A change: "+12" (received) or "−3" (wilted), applied to the stock as it is at the moment of saving. It can't be stale and can't take stock below 0. A new product starts from a typed starting count.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Staff set each product's stock (Priority: P1)

A staff member opens a product in the admin panel, sees how many the store can still sell, and records a change: "+12" after a fresh delivery from the grower, or "−3" after flowers wilt. The change is applied to the stock as it is when they save, so orders placed while the form is open are never lost. A new product needs a starting count before it is saved.

**Why this priority**: Every other part of the feature reads this number. Without it, nothing can be out of stock.

**Independent Test**: In the admin panel, open a product with stock 10, enter "+5" and save, then reopen it and check it shows 15. Enter "−20" and check the save is refused because stock can't go below 0. Try 2.5 and letters and check each is refused with a translated message. Repeat in Arabic and without JavaScript.

**Acceptance Scenarios**:

1. **Given** the edit form of a product with stock 10, **Then** it shows "In stock: 10" and an empty "Change stock by" field. Leaving the field empty (or 0) leaves the stock unchanged.
2. **Given** a staff member enters "+12" (or "12") and saves, **Then** the stock becomes 22. Entering "−3" makes it 7.
3. **Given** a change that would take the stock below 0 or above 9,999, **When** they save, **Then** nothing is saved and the field shows a translated error naming the current stock, with the other typed values kept.
4. **Given** a decimal, letters or a change larger than 9,999 either way, **When** they save, **Then** nothing is saved and the field shows a translated error.
5. **Given** a staff member opened the form when the stock was 10 and entered "+5", **When** a customer orders 2 before they save, **Then** the save succeeds and the stock becomes 13. Orders, cancellations and other admins' stock changes never make the product form out of date. Only the existing rule for the product's other fields does.
6. **Given** a new product, **When** the staff member enters a starting count from 0 to 9,999 and saves, **Then** that is its stock. The field is required.
7. **Given** a stock change, **Then** the shop shows the new availability on the next visit, as other catalog edits do.

---

### User Story 2 - Customers see what is out of stock and cannot add it (Priority: P1)

A customer browsing the shop sees an "Out of stock" label on products the store has run out of. The "Add to cart" button is replaced by a disabled state on cards and on the product page, so they don't add something they can't buy. They can still open the product and read about it.

**Why this priority**: Selling flowers the store doesn't have means a cancelled gift and a disappointed customer, which is the main harm this feature prevents.

**Independent Test**: Set a product's stock to 0. Check its card on the shop, its category, search results and an occasion page, and its product page, in both languages. Each shows "Out of stock" and offers no working way to add it, including with JavaScript turned off and by sending the add form directly.

**Acceptance Scenarios**:

1. **Given** a product with stock 0, **When** it appears on any listing or on its product page, **Then** it shows a translated "Out of stock" label, and the add-to-cart control is unavailable and says why.
2. **Given** a product with stock 0, **When** an add-to-cart request reaches the server anyway (an old page, a form sent by hand, JavaScript off), **Then** nothing is added and the customer sees a translated "This product is out of stock" notice.
3. **Given** out-of-stock products, **Then** they stay in listings, search, filters and counts, in the same place in every sort order, and their product pages still open (not a 404).
4. **Given** a product that comes back into stock, **Then** the label disappears and it can be added again on the next visit.
5. **Given** a screen reader user, **Then** the label is read with the product, and the unavailable button is announced as unavailable, in both languages.

---

### User Story 3 - The cart never holds more than the store has (Priority: P1)

A customer cannot raise a product's quantity in the cart above its stock. If stock drops after they added it (someone else bought some, or staff lowered it), the cart page shows the problem on that line and offers a one-click fix. The cart itself doesn't change until the customer acts, and checkout waits until it is fixed.

**Why this priority**: Without this, customers fill a cart that checkout must refuse. Catching it in the cart is clearer and kinder than failing at the last step.

**Independent Test**: Set a product's stock to 3. Add it, raise the quantity and check it stops at 3 with a notice. Lower the stock to 1 in the admin panel and reload the cart: the quantity is still 3, the line says "Only 1 available", checkout is unavailable, and "Change to 1" fixes it. Set the stock to 0: the line is marked out of stock and checkout cannot continue until it is removed.

**Acceptance Scenarios**:

1. **Given** a product with stock 3 and the cart limit of 10, **When** the customer adds or sets a quantity above 3, **Then** the quantity becomes 3 and a translated notice says only 3 are available. The highest quantity allowed for a product is the smaller of its stock and the cart limit.
2. **Given** a product already in the cart with quantity 3, **When** its stock drops to 1 and the customer opens the cart, **Then** the cart still holds 3, the line says "Only 1 available" with a translated "Change to 1" button, and a notice above the summary says which lines need attention. Opening or reloading the cart page never changes the cart.
3. **Given** a product in the cart whose stock drops to 0, **Then** the line stays visible, marked "Out of stock", and the customer can remove it.
4. **Given** a cart with any line marked "Only N available" or "Out of stock", **Then** checkout is unavailable, and it becomes available as soon as every such line is lowered or removed (or the stock comes back). The cart total is shown for the cart as it is.
5. **Given** the customer presses "Change to N", **Then** that line's quantity becomes the stock available at that moment (checked again on the server), and the line's message clears.
6. **Given** a guest cart merged into an account at login (006), **Then** the merged quantity is also limited by stock, and the customer is told if it was lowered.
7. **Given** the quantity control on the cart page and product page, **Then** it keeps its 1–10 range, so it doesn't reveal the stock while browsing. The server applies the stock limit to any number chosen and says when it did, with or without JavaScript.
8. **Given** a line marked "Only 1 available" whose stock rises back to 3 or more, **Then** the message disappears on the next visit and the line can be checked out with its original quantity. The cart never changes a quantity by itself, up or down.

---

### User Story 4 - Stock goes down when an order is placed and back up when cancelled (Priority: P1)

When a customer places an order, the stock of each ordered product goes down by the ordered quantity at that moment. If two customers try to buy the last bouquet at the same time, only one order succeeds; the other customer is sent back to their cart, which shows what is no longer available. When staff cancel an order, its quantities go back into stock.

**Why this priority**: This keeps the stock count true without staff doing arithmetic after every order.

**Independent Test**: Set a product's stock to 5, place an order for 2 and check the stock is 3. Cancel the order in the admin panel and check the stock is 5 again. With stock 1, have two customers place orders for it at the same moment and check exactly one order exists and the stock is 0, never below.

**Acceptance Scenarios**:

1. **Given** a cart with 2 of a product whose stock is 5, **When** the order is placed, **Then** the order is created and the stock becomes 3, as one indivisible step: either both happen or neither does.
2. **Given** a cart with 3 of a product whose stock dropped to 2 after the customer reached the review page, **When** they press "Place order", **Then** no order is created, nothing is taken from stock, and the customer is taken to the cart page, where a translated notice says some items are no longer available and the line shows "Only 2 available" (User Story 3). The checkout details they entered are kept.
3. **Given** two customers ordering the last unit at the same moment, **Then** exactly one order is created, stock ends at 0 and never goes below 0, and the other customer is taken to the cart page with the same notice.
4. **Given** the same checkout submitted twice (a double click or two tabs), **Then** stock is taken only once, because only one order is created (007).
5. **Given** a pending order of 2 units, **When** staff change it to Cancelled, **Then** the product's stock goes up by 2.
6. **Given** an order that was cancelled from Pending (its stock was returned), **When** staff change it back to Pending or Delivered, **Then** its quantities are taken from stock again. If there is not enough stock for every line, the change is refused with a translated message naming the products that are short, and nothing changes.
7. **Given** an order whose product was later deleted, **When** the order is cancelled, **Then** the cancel still succeeds; there is no stock to return for that line.
8. **Given** a Delivered order, **When** staff change it to Cancelled, **Then** stock does not change, because delivered flowers can't be resold. The confirmation step says so. If that order is later changed back to Pending or Delivered, stock does not change either, because nothing was returned.
9. **Given** a Pending order changed to Delivered (or back), **Then** stock does not change: the stock was already taken when the order was placed.

---

### User Story 5 - Staff see which products are low or out of stock (Priority: P2)

A staff member opening the admin panel sees how many products are out of stock and how many are running low, and can open a list of just those products to restock them. The product list in the admin panel shows each product's stock and can be filtered to "Low stock" or "Out of stock".

**Why this priority**: Staff can already see stock one product at a time from Story 1. This makes restocking quick, but the store works without it.

**Independent Test**: Set one product to 0 and one to 3 (below the low-stock threshold), and the rest above it. Check the admin overview shows "1 out of stock" and "1 low stock", each linking to the filtered product list, and the list shows exactly those products with their counts. Repeat in Arabic and without JavaScript.

**Acceptance Scenarios**:

1. **Given** the admin overview page, **Then** it shows the number of out-of-stock products and the number of low-stock products, each linking to the product list filtered to them. When both are 0, it says all products are in stock.
2. **Given** the admin product list, **Then** every row shows the product's stock, and low and out-of-stock rows carry a translated status label (not color alone).
3. **Given** the admin product list, **When** a staff member filters by "Low stock" or "Out of stock", **Then** only those products are listed, and the filter works with the existing search and without JavaScript.
4. **Given** a product whose stock is at or below the low-stock threshold but above 0, **Then** it counts as low stock. A product with stock 0 counts as out of stock only, not both.

---

### Edge Cases

- **Existing products and sample data**: every product that exists when the feature is released starts with a stock of 20, so the shop looks the same at release and staff adjust counts afterwards. The seed gives sample products a stock count when it creates them and, as now, never overwrites stock staff have set.
- **Low-stock threshold**: one store-wide threshold of 5. A product with 1 to 5 units is low stock; there is no per-product setting.
- **Marked delivered by mistake**: if staff cancel an order that was wrongly marked Delivered, stock is not returned automatically; they correct the product's stock by hand (Story 1).
- **Stock is not reserved by carts**: adding to the cart doesn't hold stock. Stock is taken only when an order is placed, so items can sell out while they sit in a cart; User Stories 3 and 4 cover that.
- **Staff lower stock while pending orders exist**: allowed down to 0. Pending orders already took their stock, so the shown count is what is left to sell.
- **Two admins change stock at once**: both changes apply ("+5" and "−2" on 10 give 13), because each is added to the current count.
- **Staff delete a product**: unchanged from 008; its stock goes with it, and existing orders keep their copied lines.
- **Large orders**: the order limits from 007 still apply. Stock adds a limit; it never raises one.
- **Exact counts on the shop**: while browsing, customers see only "Out of stock" or nothing, never the number (no "only 2 left" teaser). The number appears only when it limits their cart (FR-009).
- **Sorting and filters**: out-of-stock products are not moved to the end and are not hidden by any filter. An "in stock only" filter is out of scope.
- **Home page**: featured bouquets that are out of stock show the same label as everywhere else.
- **Language**: every label, notice and error is translated, and stock numbers in the admin panel use Western digits in both languages, like prices and page numbers.
- **Without JavaScript**: every stock check is enforced on the server, so no-JavaScript forms, old open tabs and hand-made requests get the same limits and notices.
- **Logs**: stock changes are logged with product, order and admin ids only, like other admin actions.

## Requirements *(mandatory)*

### Functional Requirements

**Stock count**

- **FR-001**: Every product MUST have a stock count: a whole number from 0 to 9,999.
- **FR-002**: When creating a product, staff MUST enter a starting stock (0 to 9,999). When editing, the form MUST show the current stock and take an optional signed change (for example +12 or −3), applied to the stock as it is at the moment of saving. Both work in both languages and without JavaScript. Invalid values, and changes that would take the stock below 0 or above 9,999, MUST be refused with a translated field error that names the current stock, keeping the other typed values.
- **FR-003**: Stock changes from orders, cancellations or other admins MUST NOT make the product form out of date. The existing stale-save rule still applies to the product's other fields, and a stock change is saved together with them or not at all.
- **FR-004**: Only staff MUST be able to change stock directly. The check happens on the server for every change.
- **FR-005**: A product is **out of stock** when its stock is 0, and **low stock** when its stock is from 1 to 5 (one store-wide threshold of 5).

**Customer-facing availability**

- **FR-006**: Out-of-stock products MUST show a translated "Out of stock" label on every product card (shop, category, search, occasion and home pages) and on the product page.
- **FR-007**: Out-of-stock products MUST NOT be addable to the cart: the add-to-cart control is shown as unavailable with a translated reason, and the server MUST refuse any add request for them with a translated notice.
- **FR-008**: Out-of-stock products MUST remain listed, searchable, filterable, counted and reachable at their product page. Their place in every sort order is unchanged.
- **FR-009**: Customers MUST NOT see stock numbers while browsing (cards, product pages, listings). The available number is shown only when it limits what they asked for: a capped add or quantity change, or a cart line above stock ("Only N available").

**Cart**

- **FR-010**: A customer action MUST NOT set a product's cart quantity above the smaller of its stock and the existing per-product cart limit (10). Adding, changing the quantity and merging a guest cart at login MUST all apply this limit on the server, lowering the quantity and telling the customer when it does.
- **FR-011**: Viewing the cart MUST NOT change it. On the cart page, a line whose quantity is above the current stock MUST show a translated "Only N available" message and a "Change to N" action that sets the quantity to the stock at that moment (checked on the server). A line whose product is out of stock MUST show "Out of stock" and stay removable. A notice above the summary MUST say that lines need attention.
- **FR-012**: Checkout MUST NOT start, and the checkout pages MUST send the customer back to the cart with a notice, while the cart holds an out-of-stock line or a quantity above stock.
- **FR-013**: The cart MUST NOT reserve stock, and MUST NOT change any quantity by itself, up or down. Only the customer's own actions (add, change, remove, "Change to N", login merge) change it.

**Orders**

- **FR-014**: Placing an order MUST take each line's quantity from its product's stock in the same indivisible step that creates the order. If any product does not have enough stock at that moment, no order is created, no stock changes, and the customer is sent to the cart page with a translated notice; their checkout details are kept. Other changes (price, removed products) keep the existing "cart changed" review.
- **FR-015**: Stock MUST never go below 0, including when customers order the same product at the same moment.
- **FR-016**: A repeated submission of the same checkout MUST take stock only once.
- **FR-017**: When staff change an order from Pending to Cancelled, each line's quantity MUST be added back to its product's stock, in the same step as the status change. Lines whose product was deleted are skipped.
- **FR-018**: When staff change an order from Delivered to Cancelled, stock MUST NOT change, and the confirmation step MUST say that the items will not be returned to stock.
- **FR-019**: When staff change a cancelled order back to Pending or Delivered, its quantities MUST be taken from stock again in the same step only if they were returned when it was cancelled (FR-017). If any product is short, the change MUST be refused with a translated message naming the short products, and nothing changes. An order cancelled from Delivered is restored without touching stock.
- **FR-020**: Changing an order between Pending and Delivered MUST NOT change stock.

**Admin overview**

- **FR-021**: The admin overview MUST show the number of out-of-stock and of low-stock products, each linking to the product list filtered to them.
- **FR-022**: The admin product list MUST show each product's stock with a translated status label for low and out-of-stock products, and MUST offer "Low stock" and "Out of stock" filters that work with the existing search and category filter and without JavaScript.

**General**

- **FR-023**: Every stock change (admin edit, order placed, order cancelled or restored) MUST be logged with ids and quantities only.
- **FR-024**: Every stock-related label, notice and error MUST exist in English and Arabic, and stock numbers MUST be formatted through the locale-aware formatter with Western digits.
- **FR-025**: Product variants (sizes, colors of one product), supplier management, purchase orders, stock history screens, back-in-stock alerts, an "in stock only" filter and "only N left" messages MUST NOT be built.

### Key Entities

- **Product** (exists): gains a **stock count**, the number of units the store can still sell. Staff change it by a signed amount, never by overwriting it. Out of stock and low stock are derived from it, never stored separately.
- **Order** (exists): its lines' quantities are taken from stock when it is placed and returned when it is cancelled from Pending. Each order records whether its quantities were returned to stock, so restoring it takes them back only when they were.
- **Low-stock threshold**: a single store-wide value, 5. It is not edited in the admin panel.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In automated checks, no order is ever created for more units of a product than its stock, including when 10 customers try to buy the last unit at the same moment: exactly one succeeds and the stock ends at 0.
- **SC-002**: After any sequence of orders placed, cancelled and restored, each product's stock equals the starting stock plus the sum of staff changes (even when saved while orders were being placed), minus units in non-cancelled orders, minus units in orders cancelled from Delivered, in 100% of automated checks.
- **SC-003**: 100% of out-of-stock products show the label on every listing and product page, in both languages, and every way of adding them to the cart (with or without JavaScript, or by a hand-made request) is refused.
- **SC-004**: A staff member can find every out-of-stock and low-stock product from the admin overview in two clicks or fewer.
- **SC-005**: A staff member can change a product's stock and see the change on the shop within one save and one page visit.
- **SC-006**: Placing an order is no slower for the customer than before this feature (within 10%).
- **SC-007**: All new labels and controls pass the existing automated accessibility checks with no new violations, in both languages.

## Assumptions

- **Stock is taken at order placement**, not when a product is added to the cart. Carts don't hold stock, because most carts are never checked out and holding stock would sell the shop out on paper.
- **The cart limit of 10 per product stays.** Stock lowers it for a product, never raises it.
- **Existing products start at 20** (clarified), not 0, so the release doesn't empty the shop.
- **Restoring a cancelled order** takes its stock back and is refused if stock is short, so staff can't oversell by undoing a cancellation.
- **One count per product**: there are no variants, sizes or warehouses, so one number is enough.
- **No "only N left" teasers**: the count is shown only when it limits a customer's cart. Urgency messages while browsing could be added later in their own spec.
- **Out-of-stock products stay visible** so customers can still discover them and come back later; hiding them would also break shared links.
- **The seed** sets a stock count for sample products it creates, and stays create-only: it never overwrites stock staff have set (008 research R15).
- **Out of scope**: product variants, supplier management, purchase orders, stock history and reports, automatic restocking, back-in-stock emails, and stock for anything other than products.

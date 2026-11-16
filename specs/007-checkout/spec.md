# Feature Specification: Checkout with Cash on Delivery

**Feature Branch**: `007-checkout`

**Created**: 2026-11-16

**Status**: Draft

**Input**: User description: "Checkout with cash on delivery. Requirements: users must be logged in
to check out; recipient name, phone, and address, which can differ from the buyer's; delivery date
picker where past dates can't be selected; optional gift message card; order summary before
confirming; payment method: cash on delivery only; placing the order creates it with status
"pending" and empties the cart. Out of scope: online payments, delivery time slots, delivery fees,
coupons, saved addresses, and order emails."

## Clarifications

### Session 2026-11-16

- Q: What is the earliest delivery date a customer can choose? → A: Today if the order is placed
  before a daily cut-off time (2 pm store time), otherwise tomorrow.
- Q: When the recipient is someone other than the buyer, who pays the courier in cash on
  delivery? → A: The recipient always pays on delivery, and the buyer must confirm they understand
  this before placing the order.
- Q: Should the store limit how many open cash-on-delivery orders one account can place? → A: Yes:
  at most 5 pending orders per account at a time, and at most 10 orders placed per account per
  day; going over shows a translated "contact us" message.
- Q: Should logged-in customers get a "My orders" list in the account menu, or only the
  confirmation page shown right after each order? → A: A read-only "My orders" page in the account
  menu, newest first, each order linking to its confirmation page; no cancel or reorder.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Place an order for delivery (Priority: P1)

A logged-in customer with products in their cart presses "Checkout" on the cart page. They enter
who will receive the flowers (name and phone) and where to deliver them, choose a delivery date,
and optionally write a message for a gift card. They see a summary of the whole order — products,
quantities, prices, total, recipient, address, date, gift message and "Cash on delivery" — and
confirm it. The order is created with status "pending", their cart is emptied, and they see a
confirmation page with the order number and the details they confirmed.

**Why this priority**: This is the store's purpose: turning a cart into an order. Without it no
flower is ever sold.

**Independent Test**: Logged in, in English and Arabic, add two products to the cart, complete the
checkout with a recipient different from the account holder, a future delivery date and a gift
message; confirm the order exists with status "pending", the totals match the cart, the cart is
empty and the header count shows nothing.

**Acceptance Scenarios**:

1. **Given** a logged-in customer with a non-empty cart, **When** they press "Checkout" on the cart
   page, **Then** they reach the checkout page showing a delivery details form and a compact list
   of the cart's products with the total.
2. **Given** the checkout form, **When** the customer fills in recipient name, recipient phone,
   address and a delivery date and continues, **Then** they see the order summary: each product
   with its photo, name, quantity, unit price and line total; the order total; the recipient's name
   and phone; the delivery address; the delivery date written out for the current language; the
   gift message (or that there is none); and the payment method "Cash on delivery", stating that
   the recipient pays the total in cash when the flowers arrive.
3. **Given** the order summary, **When** the customer ticks the confirmation that the recipient will
   pay the total in cash on delivery and presses "Place order", **Then** one order is
   created with status "pending" and payment method "Cash on delivery", holding the products,
   quantities and prices shown in the summary; the cart is emptied; the header count clears; and
   the customer sees a confirmation page with the order number, the delivery date, the recipient,
   the total the recipient pays in cash on delivery, and a link back to the shop.
4. **Given** the order summary, **When** the customer presses "Place order" without ticking the
   cash-on-delivery confirmation, **Then** no order is created and a translated message next to the
   confirmation asks them to tick it.
5. **Given** the order summary, **When** the customer presses "Edit details", **Then** they return
   to the form with everything they entered kept.
6. **Given** "Place order" is in progress, **When** the customer presses it again or reloads,
   **Then** only one order is created.
7. **Given** placing the order fails (for example the connection drops), **When** it finishes,
   **Then** a translated message says the order was not placed and invites them to try again; the
   cart and the entered details are unchanged.
8. **Given** scripts have not loaded or are turned off, **When** the customer fills in the form,
   reviews the summary and places the order, **Then** every step works through ordinary form
   submissions and ends on the same confirmation page.
9. **Given** the checkout in Arabic, **When** it renders, **Then** all labels, messages, product
   names, the date and amounts are in Arabic formatting and the layout reads right to left; the
   customer may type the recipient details and gift message in either language.

---

### User Story 2 - Logged-out shoppers are sent to log in first (Priority: P1)

A guest with products in their cart presses "Checkout". They are asked to log in (or sign up),
and after logging in they land back on the checkout page with their guest cart already merged into
their account cart.

**Why this priority**: Logging in is a hard requirement for checkout; without a smooth path guests
would lose their way or their cart at the most important moment.

**Independent Test**: As a guest, add a product, press "Checkout", log in to an existing account,
and confirm you arrive on the checkout page with the product in the order list.

**Acceptance Scenarios**:

1. **Given** a guest with a non-empty cart, **When** they press "Checkout" or open the checkout
   address directly, **Then** they are taken to the login page with a short translated note that
   they need to log in to check out, and a link to sign up.
2. **Given** the guest logs in from there, **When** login succeeds, **Then** they arrive on the
   checkout page in the same language, and the cart holds their guest products merged with their
   account cart (feature 006 rules).
3. **Given** a guest without an account, **When** they sign up, verify their email and log in,
   **Then** they can reach checkout with the products they added as a guest.
4. **Given** a customer whose session expires during checkout, **When** they submit the form or
   place the order, **Then** no order is created, they are sent to log in, and afterwards they
   return to the checkout page.

---

### User Story 3 - A valid delivery date (Priority: P1)

The customer picks the delivery date from a calendar in their language. Days before the earliest
allowed delivery date are shown but cannot be chosen, and the store refuses any such date even if
it is typed or sent another way.

**Why this priority**: Delivering on a specific date is the core of a flower gift, and an order for
a date that has passed cannot be fulfilled.

**Independent Test**: Open the date picker in both languages; confirm past days cannot be chosen,
the earliest allowed day and later days can, and a past date sent without the picker is rejected
with a translated message.

**Acceptance Scenarios**:

1. **Given** the date picker, **When** it opens, **Then** it shows the current month with days
   before the earliest allowed delivery date disabled, month and weekday names in the current
   language, and weeks laid out in the current reading direction.
2. **Given** the date picker, **When** a keyboard user moves through the days, **Then** they can
   reach and choose any allowed day, and disabled days are announced as unavailable.
3. **Given** a delivery date earlier than the earliest allowed date, or more than 60 days ahead, or
   not a real date, **When** the form is submitted (with or without the picker), **Then** it is
   rejected with a translated message stating the allowed range, and nothing else is lost.
4. **Given** a customer reached the summary with a date that became invalid before they placed the
   order (for example the day changed overnight), **When** they press "Place order", **Then** no
   order is created and they are asked to choose a new date.
5. **Given** it is before 2 pm store time, **When** the date picker opens, **Then** today is the
   earliest day that can be chosen, and a hint says same-day orders must be placed before 2 pm
   (the time formatted for the current language).
6. **Given** it is 2 pm store time or later, **When** the date picker opens, **Then** today is
   unavailable, tomorrow is the earliest day, and the hint explains that same-day delivery has
   closed for today.
7. **Given** a customer chose today before 2 pm but presses "Place order" at 2 pm or later,
   **When** the store checks the date, **Then** no order is created and they are asked to choose a
   new date, with the same explanation.
8. **Given** any of the above, **When** the store decides whether a date is allowed, **Then** it
   uses the store's own date and time (its configured time zone), not the customer's device clock
   or time zone.

---

### User Story 4 - Gift message card (Priority: P2)

The customer can add a short message to be written on a card that goes with the flowers. It is
optional; leaving it empty means no card.

**Why this priority**: Most flower orders are gifts and the card is a valued touch, but an order
without one is still a complete order.

**Independent Test**: Place one order with a gift message containing Arabic text and line breaks
and one without; confirm the summary, confirmation page and stored order show the message exactly
(or "No gift message").

**Acceptance Scenarios**:

1. **Given** the checkout form, **When** the customer leaves the gift message empty, **Then** the
   summary and confirmation show "No gift message" and the order has none.
2. **Given** the customer writes a gift message, **When** they type, **Then** a counter shows how
   many characters remain of 250, and the summary and confirmation show the message exactly as
   written, including line breaks, in its own text direction.
3. **Given** a message longer than 250 characters, **When** the form is submitted, **Then** it is
   rejected with a translated message and the text is kept so the customer can shorten it.
4. **Given** a message of only spaces or line breaks, **When** the form is submitted, **Then** it is
   treated as no gift message.

---

### User Story 5 - See my orders (Priority: P3)

A logged-in customer opens "My orders" from the account menu and sees every order they have placed,
newest first. Each order links to its confirmation page, where they can check the details again.

**Why this priority**: Useful reassurance when paying cash at the door, and it shows a customer at
the order limit which orders are still pending, but an order is complete without it.

**Independent Test**: Place two orders, open "My orders" from the account menu in both languages,
confirm both appear newest first and link to their confirmation pages; then try a confirmation
page address while logged in as another customer and while logged out.

**Acceptance Scenarios**:

1. **Given** a logged-in customer with orders, **When** they choose "My orders" in the account
   menu, **Then** they see each order, newest first, with its order number, date placed, delivery
   date, total and status ("Pending", "Delivered" or "Cancelled"), each linking to the order's
   confirmation page.
2. **Given** a logged-in customer with no orders, **When** they open "My orders", **Then** a
   translated message says they have no orders yet, with a link to the shop.
3. **Given** the customer who placed an order, **When** they open its confirmation page later,
   **Then** they see the same details as right after placing it, including the current status.
4. **Given** a different customer or a logged-out visitor, **When** they open that confirmation page
   address, **Then** they see a "not found" page that does not reveal whether the order exists.
5. **Given** a logged-out visitor, **When** they open the "My orders" address, **Then** they are sent
   to log in and return to "My orders" afterwards.
6. **Given** the "My orders" page, **When** the customer looks for actions, **Then** there is no
   cancel, edit or reorder control.

---

### Edge Cases

- **Empty cart**: opening checkout with an empty cart shows a translated message that the cart is
  empty with a link to the shop; the cart page shows no "Checkout" button when empty.
- **Cart changes during checkout** (another tab, another device, a product removed from the store,
  or a price change): when the customer presses "Place order", the store compares the cart with
  what the summary showed; if anything differs, no order is created and the summary is shown again
  with the current contents and a translated notice explaining what changed.
- **All products in the cart are no longer in the store**: checkout behaves like an empty cart.
- **Double submission or reload after placing**: only one order is created, and the customer sees
  that order's confirmation page.
- **Recipient is the customer themselves**: an "I'm the recipient" option fills the recipient name
  from the account; the customer still enters the phone and address. The cash-on-delivery
  confirmation is then worded for the customer paying themselves.
- **Gift to someone else**: the recipient pays the total in cash when the flowers arrive; the buyer
  cannot choose to pay instead. The confirmation the buyer ticks names the amount and says the
  recipient will be asked for it.
- **Order limits reached** (FR-020a): with 5 pending orders, or 10 orders already placed today,
  "Place order" creates nothing and shows a translated message explaining the limit with links to
  "My orders" and the contact page; the cart and entered details are kept. The checkout page shows the same message
  up front, so the customer does not fill in the form for nothing.
- **Summary shown again after a change** (FR-018): the confirmation is cleared and must be ticked
  again, because the total may have changed.
- **Phone numbers**: digits with an optional leading "+", spaces and dashes allowed and ignored for
  checking; 7 to 15 digits after removing them. Arabic-Indic digits typed on an Arabic keyboard
  are accepted and stored as Western digits.
- **Leading or trailing spaces** in any field are removed; a required field containing only spaces
  counts as empty.
- **Very long input**: each field has a maximum length (see FR-008); longer input is rejected with a
  translated message, never silently cut.
- **Invalid fields**: every invalid field is marked next to it with a translated message, focus
  moves to the first invalid field, and everything typed is kept.
- **Session expires** between the form and placing the order: see User Story 2, scenario 4. The
  details typed in the form may be lost; the cart is not.
- **Language switch during checkout**: the customer stays on the checkout step they were on;
  details not yet submitted may need to be entered again, and the cart is unchanged.
- **Price changes after placing**: the order keeps the prices it was placed with; later price
  changes never alter an existing order.
- **Product deleted after an order is placed**: the order still shows the product's name (in both
  languages), quantity and price as they were when ordered.

## Requirements *(mandatory)*

### Functional Requirements

**Access**

- **FR-001**: Only logged-in customers MUST be able to view the checkout or place an order; the
  store MUST enforce this on every checkout request, not only by hiding buttons (constitution
  Principle VI).
- **FR-002**: A logged-out visitor opening checkout MUST be sent to the login page with a
  translated note, and after logging in MUST return to the checkout page in the same language. The
  existing guest-cart merge at login (feature 006) applies.
- **FR-003**: The cart page MUST show a "Checkout" button when the cart has products, for guests and
  logged-in customers alike. This replaces feature 006's "no checkout button" rule.
- **FR-004**: Checkout with an empty cart MUST show an empty-cart message with a link to the shop
  and allow nothing to be placed.

**Delivery details**

- **FR-005**: The checkout form MUST collect: recipient name (required), recipient phone
  (required), delivery address (street and building, required; area or district, required; city,
  required; delivery notes such as a landmark or floor, optional), delivery date (required), gift
  message (optional).
- **FR-006**: The recipient MUST be allowed to differ from the account holder. An "I'm the
  recipient" option MUST fill the recipient name from the customer's account name, which they can
  still edit.
- **FR-007**: Recipient phone MUST be accepted only if, after removing spaces and dashes, it is an
  optional "+" followed by 7–15 digits; Arabic-Indic digits are accepted and stored as Western
  digits.
- **FR-008**: Maximum lengths: recipient name 100 characters, street and building 200, area 100,
  city 100, delivery notes 300, gift message 250. Text is trimmed before checking; required fields
  must not be empty after trimming.
- **FR-009**: Every field MUST be validated by the store on submission, regardless of any checks in
  the browser; invalid submissions MUST show a translated, field-specific message next to each
  invalid field, keep everything typed, and move focus to the first invalid field.

**Delivery date**

- **FR-010**: The delivery date MUST be chosen with a date picker in the current language and
  reading direction that is fully usable with a keyboard and a screen reader; days outside the
  allowed range MUST be shown as unavailable and cannot be chosen.
- **FR-011**: The allowed range MUST run from the earliest delivery date to 60 days after today,
  inclusive, using the store's date and time (its own configured time zone), not the customer's
  device. The earliest delivery date is today when the check happens before the daily same-day
  cut-off (2 pm store time), and tomorrow from the cut-off onwards. The cut-off time MUST be one
  store setting, not repeated in several places.
- **FR-011a**: The checkout MUST tell the customer the same-day cut-off: before it, a hint that
  same-day orders must be placed before the cut-off time; from it onwards, a hint that same-day
  delivery has closed for today. The time is formatted for the current language.
- **FR-012**: The store MUST reject a date outside the allowed range both when the form is submitted
  and again when the order is placed, with a translated message stating the allowed range.
- **FR-013**: A delivery is for a date only; no time or time slot is collected or shown (time slots
  are a future phase, constitution Principle V).

**Summary and placing the order**

- **FR-014**: Before placing the order, the customer MUST see a summary with: each product's photo,
  name in the current language, quantity, unit price and line total; the order total; recipient
  name and phone; full delivery address; delivery date formatted for the current language; gift
  message or "No gift message"; and payment method "Cash on delivery". The customer MUST be able
  to go back and edit the details without losing them.
- **FR-015**: Cash on delivery MUST be the only payment method, and the recipient MUST be the one who
  pays: the courier collects the order total in cash from the recipient when the flowers arrive.
  No card fields, payment choice, choice of payer or online payment option appear.
- **FR-015a**: The summary MUST show a required, unticked confirmation stating that the recipient
  will pay the order total (formatted in the store currency for the current language) in cash on
  delivery, worded for the customer themselves when "I'm the recipient" is chosen. The store MUST
  refuse to place an order unless this confirmation was given for the total being ordered; when the
  summary is shown again because something changed (FR-018), the confirmation is cleared.
- **FR-016**: The order total MUST equal the sum of the line totals; no delivery fee, tax or
  discount is added or shown.
- **FR-017**: Prices, line totals and the order total MUST be computed by the store from current
  product prices in whole units of the store currency's smallest unit; amounts sent by the browser
  MUST be ignored (constitution Principles II and VIII).
- **FR-018**: When the customer places the order, the store MUST check that the cart's products,
  quantities and prices still match the summary they confirmed; if not, no order is created and the
  updated summary is shown with a translated notice of what changed.
- **FR-019**: Placing the order MUST, as one all-or-nothing step: create the order with status
  "pending" and payment method "cash on delivery"; record each line's product, its name in both
  languages, quantity and unit price at that moment, plus the order total; record the recipient,
  address, delivery date and gift message; and empty the customer's cart. If any part fails,
  nothing is created and the cart is unchanged.
- **FR-020**: Repeated presses, reloads or resubmissions of the same confirmation MUST create at most
  one order.
- **FR-020a**: An account MUST have at most 5 orders with status "pending" at a time, and MUST place
  at most 10 orders per store calendar day (in the store's time zone, as in FR-011). The store MUST
  check both limits when the order is placed, in the same all-or-nothing step as FR-019, so two
  orders placed at the same moment cannot pass the limit. Going over creates nothing and shows a
  translated message explaining the limit with a link to the contact page.
- **FR-021**: "Place order" MUST show a pending state while in progress and accept no further
  presses; a failure MUST show a translated, actionable message.
- **FR-022**: Each order MUST get a unique, short order number that a customer can read aloud or
  type (for example to quote to the courier), different from internal identifiers and not guessable
  from other order numbers.

**Confirmation**

- **FR-023**: After placing an order, the customer MUST see a confirmation page with the order
  number, status "Pending", delivery date, recipient name, delivery address, gift message, the
  products, and the total the recipient pays in cash on delivery, plus a link to the shop. The
  header cart count MUST show an empty cart.
- **FR-024**: The confirmation page MUST be viewable again later only by the customer who placed the
  order; anyone else, including logged-out visitors, MUST get a "not found" page.
- **FR-024a**: Logged-in customers MUST have a "My orders" page, linked from the account menu, that
  lists only their own orders, newest first, each with order number, date placed, delivery date,
  total and status (all formatted for the current language) and a link to its confirmation page.
  It is read-only: no cancel, edit or reorder. With no orders it shows a translated empty message
  with a link to the shop. Logged-out visitors are sent to log in and returned to it afterwards.
- **FR-025**: Checkout, confirmation and "My orders" pages MUST NOT be indexed by search engines.

**Orders**

- **FR-026**: An order MUST belong to the customer account that placed it. Order status MUST start as
  "pending"; the statuses are "pending", "delivered" and "cancelled" (the last two set by staff, see
  Assumptions), and the set of statuses and payment methods MUST be extensible for later features
  (constitution Principle V); this feature itself never changes an order's status.
- **FR-027**: An order's lines and amounts MUST never change when product prices or names change,
  or when a product is deleted.
- **FR-028**: No email or other message is sent when an order is placed (out of scope).

**Quality**

- **FR-029**: All checkout text (labels, hints, buttons, errors, summary, confirmation, payment
  explanation, date picker) MUST exist in English and Arabic, and every checkout page MUST lay out
  correctly right to left.
- **FR-030**: Every step of checkout MUST work with a keyboard alone and without scripts (the date
  can then be entered in a plain date field, still checked by the store); all controls have
  translated accessible labels.
- **FR-031**: Order creation, total calculation, the cart-match check, delivery date validation, the
  cash-on-delivery confirmation, the order limits and input validation MUST be covered by automated tests
  (constitution Principle IV).
- **FR-032**: Recipient phone numbers and addresses MUST NOT appear in logs; logs refer to orders
  by their identifiers only.

### Key Entities

- **Order**: One purchase by one customer account. Has an order number, status (starts as
  "pending"), payment method ("cash on delivery"), total in the store currency's smallest unit,
  when it was placed, the delivery date, the recipient and address, and an optional gift message.
  The recipient pays the total in cash on delivery.
- **Order line**: One product in an order: a reference to the product (kept even if empty after the
  product is deleted), the product's name in English and Arabic as it was when ordered, the
  quantity, and the unit price at that moment.
- **Recipient and delivery address**: The person receiving the flowers (name, phone) and where
  (street and building, area, city, optional notes). Stored with the order only; not saved to the
  account for reuse (saved addresses are out of scope).
- **Cart** (existing, feature 006): the source of the order's products; emptied when the order is
  placed.
- **Customer account** (existing): places and owns orders; supplies the name for "I'm the
  recipient".

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A logged-in customer with a filled cart can complete checkout, from pressing
  "Checkout" to seeing the confirmation, in under 3 minutes on a phone.
- **SC-002**: In every test case, the order total equals the sum of unit price × quantity for its
  lines and matches the summary the customer confirmed, exactly, with no rounding differences.
- **SC-003**: 100% of attempts to choose or submit a date outside the allowed range are refused, in
  both languages and with or without scripts, including same-day orders placed at or after the
  cut-off.
- **SC-004**: Repeated "Place order" submissions create exactly one order in 100% of test cases, and
  after placing an order the cart is empty in 100% of test cases.
- **SC-005**: 100% of attempts to view checkout, "My orders" or place an order while logged out,
  and to view another customer's order (on its page or in a list), are refused.
- **SC-005a**: 100% of attempts to place a 6th pending order or an 11th order in one store day are
  refused, including attempts made at the same moment from two tabs.
- **SC-006**: Every checkout step can be completed with a keyboard alone and with scripts turned
  off, and automated accessibility checks of the checkout, summary and confirmation report no
  serious issues in either language.
- **SC-007**: After placing an order, the confirmation appears within 2 seconds on a typical
  connection.

## Assumptions

- Online payments, delivery time slots, delivery fees, taxes, coupons, saved addresses, order
  emails, order cancellation, reordering and admin order screens are out of scope.
- The store delivers within a single service area; the address form has no country field and the
  store does not check whether an address is inside its delivery area. Phone numbers are not
  verified.
- The store's date and time come from one configured store time zone, so "today" and the 2 pm
  same-day cut-off are the same for every customer. The cut-off is checked when the form is
  submitted and again when the order is placed.
- Up to 60 days ahead is a sensible booking window for fresh flowers; it can change later without
  affecting the design.
- Delivery dates are not limited by weekday, holidays or capacity in this feature.
- The gift message is written on a card by the florist; 250 characters fits a standard card.
- The order limits (5 pending, 10 per day) protect against fake cash-on-delivery orders. This
  feature never changes an order's status, so until order management exists, staff move orders out
  of "pending" to "delivered" or "cancelled" outside the store's screens; a customer at the limit is
  told to contact the store.
- The order number is shown on screen only, on the confirmation page and in "My orders" (no email
  is sent).
- A customer places few orders, so "My orders" lists them all on one page without paging.
- Orders are kept with the account; what happens to orders if an account is removed is decided in
  the plan, with the requirement that one customer's orders are never shown to another.
- The existing login with return path, cart (feature 006) and product data are reused.

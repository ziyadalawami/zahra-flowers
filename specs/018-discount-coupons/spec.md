# Feature Specification: Discount Coupons

**Feature Branch**: `018-discount-coupons`

**Created**: 2026-11-23

**Status**: Draft

**Input**: User description: "Discount coupons. Requirements: coupons can be a percentage or a
fixed amount; each coupon has an expiry date, a total usage limit, and a per-customer limit;
optional minimum order amount; customers apply a code at checkout and see the discount in the
summary; clear messages for invalid, expired, or used-up codes; admin creates, edits, and disables
coupons; only one coupon per order, and applying a new code replaces the current one. Out of
scope: automatic promotions and gift cards."

## Clarifications

### Session 2026-11-23

- Q: When an order that used a coupon is cancelled, should that use count back toward the
  coupon's limits? → A: Yes, every cancellation gives it back (by the customer, by staff, or
  automatically when a card order is not paid in time); restoring the order counts it again, even
  beyond a limit, with a warning to staff.
- Q: Should customers also be able to enter a coupon code on the cart page, or only on the
  checkout summary? → A: Only on the checkout summary; the cart page takes no codes and shows
  totals without a discount.
- Q: Should staff be able to see which orders used a coupon? → A: Yes; the admin order list gets
  a coupon filter, and each coupon's usage count links to the orders that used it.
- Q: Should a coupon be allowed to make an order free (100% off, or a fixed amount covering
  everything with free delivery)? → A: Yes; with nothing left to pay the order is placed as cash
  on delivery with nothing due and card payment is not offered. In addition, staff can set an
  optional maximum discount amount (for example 100.00), and the discount never exceeds it. A
  fixed-amount coupon's amount is already its maximum, so the field applies to percentage
  coupons.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Apply a coupon code at checkout (Priority: P1)

A customer has received a code, for example "SPRING15". After entering the delivery details, they
reach the order summary, type the code into "Coupon code" and press "Apply". The summary now shows
a "Discount (SPRING15)" line with the amount taken off, and the new total. They place the order,
and the order, its confirmation email and "My orders" all show the same discount and total. If
they change their mind, they remove the code, or type another one, which replaces the first.

**Why this priority**: Applying a code and paying the discounted total is the whole point of the
feature for customers; without it, coupons have no effect.

**Independent Test**: With an active 15% coupon created directly in the database, as a logged-in
customer with a cart, open the order summary in English and in Arabic, apply the code (typed in
lower case), confirm the discount line and total, replace it with a fixed-amount code, remove it,
apply the first again and place the order with cash on delivery and, separately, by card; confirm
the order page, the confirmation email and the amount sent to the payment page show the
discounted total.

**Acceptance Scenarios**:

1. **Given** a logged-in customer on the order summary with no coupon, **When** they enter a valid
   code and apply it, **Then** the summary shows a discount line naming the code, the products
   subtotal, the discount, the delivery fee and the new total, and a translated confirmation that
   the code was applied.
2. **Given** a percentage coupon of 15% and a products subtotal of 120.00, **When** it is applied,
   **Then** the discount is 18.00 and the delivery fee is unchanged.
3. **Given** a fixed-amount coupon of 20.00 and a products subtotal of 15.00, **When** it is
   applied, **Then** the discount is 15.00 (never more than the subtotal) and the customer still
   pays the delivery fee.
4. **Given** a summary with a coupon applied, **When** the customer applies a different valid
   code, **Then** the new code replaces the old one, only one discount line is shown, and a
   translated message says the previous code was replaced.
5. **Given** a summary with a coupon applied, **When** the customer removes it, **Then** the
   discount line disappears and the total returns to the undiscounted amount.
6. **Given** a summary with a coupon applied, **When** the customer places the order, **Then** the
   order is saved with the code, the discount and the discounted total, and the order page, "My
   orders", the confirmation email and the staff order view all show the discount line.
7. **Given** a card order with a coupon, **When** the customer goes to pay, **Then** the amount
   they are asked to pay is the discounted total.
8. **Given** a customer who goes back to edit their delivery details, **When** they return to the
   summary, **Then** the applied code is still there (checked again).
9. **Given** scripts have not loaded or are turned off, **When** the customer applies, replaces or
   removes a code and places the order, **Then** it all works the same way.
10. **Given** the code is being checked, **When** the customer looks at the form, **Then** a
    pending state is shown and the code cannot be sent twice.
11. **Given** a 50% coupon with a maximum discount of 100.00 and a products subtotal of 300.00,
    **When** it is applied, **Then** the discount is 100.00, not 150.00.

---

### User Story 2 - Understand why a code does not work (Priority: P1)

A customer types a code that does not work. Instead of a generic error, they are told exactly why:
the code does not exist, it has expired, it has been used up, they have already used it as many
times as allowed, or their order does not reach the coupon's minimum amount (and by how much).
They can fix the code or continue without one.

**Why this priority**: The requirement asks for clear messages; a customer who cannot tell why a
code fails abandons the order or contacts the store.

**Independent Test**: With one coupon of each kind (expired, used up, used once by this customer
with a per-customer limit of 1, minimum 100.00 with a 60.00 cart, disabled), apply each in both
languages and confirm each gives its own translated message, no discount is applied, and the code
typed stays in the field.

**Acceptance Scenarios**:

1. **Given** a code that does not exist or has been disabled by staff, **When** the customer
   applies it, **Then** they see "This code isn't valid" (translated) and no discount is applied.
2. **Given** a coupon whose expiry date has passed, **When** the customer applies it, **Then** they
   see that the code has expired.
3. **Given** a coupon whose total usage limit has been reached, **When** the customer applies it,
   **Then** they see that the code has been used up.
4. **Given** a coupon the customer has already used as many times as its per-customer limit allows,
   **When** they apply it, **Then** they see that they have already used this code.
5. **Given** a coupon with a minimum order amount of 100.00 and a products subtotal of 60.00,
   **When** the customer applies it, **Then** they see the minimum (100.00) and how much more they
   need to add (40.00), formatted for the page's language, with a link back to the shop.
6. **Given** a code that fails, **When** the message is shown, **Then** any coupon applied before
   stays applied, the typed code stays in the field, and the message is announced to screen
   readers and linked to the field.
7. **Given** an empty or badly formed code (for example spaces only or forbidden characters),
   **When** the customer applies it, **Then** they see a translated field error asking for a code.
8. **Given** a customer who has made 10 unsuccessful attempts within 15 minutes, **When** they try
   again, **Then** nothing is checked and a translated message asks them to try again later.

---

### User Story 3 - Staff create, edit and disable coupons (Priority: P1)

A staff member opens "Coupons" in the admin panel. They see every coupon with its code, type and
value, minimum amount, expiry date, uses so far against the limits, and status (Active, Disabled,
Expired, Used up). They create a new coupon by entering a code, choosing percentage or fixed
amount and its value, the expiry date, the total usage limit, the per-customer limit and,
optionally, a minimum order amount. Later they edit it (for example to extend the expiry date or
raise the limit), or disable it so it stops working at once, and enable it again.

**Why this priority**: Coupons only exist if staff can make them; without this, customers have
no codes to apply.

**Independent Test**: As staff, in both languages, create a percentage and a fixed-amount coupon,
edit one's expiry date and limit, disable and re-enable it, confirm a customer sees the right
result each time, and confirm a customer account cannot open the coupon pages or send coupon
actions.

**Acceptance Scenarios**:

1. **Given** a staff member, **When** they open the coupons page, **Then** they see every coupon
   with code, type and value, maximum discount (or none), minimum order amount (or none), expiry
   date, uses against the total
   limit, per-customer limit and status, newest first, and can filter by status and search by code.
2. **Given** a coupon that has been used, **When** staff select its usage count, **Then** they see
   the admin order list filtered to the orders placed with that coupon (cancelled ones included,
   marked as cancelled); the order list's coupon filter can also be set directly and combined with
   its other filters.
3. **Given** the new-coupon form, **When** staff enter valid values and save, **Then** the coupon is
   created and can be used at once.
4. **Given** the new-coupon form, **When** staff submit a code already in use (in any letter case),
   a percentage outside 1–100, a fixed amount of zero or less, a maximum discount of zero or less,
   an expiry date in the past, a limit below 1, a per-customer limit above the total limit, or a
   minimum amount below zero, **Then**
   nothing is saved, each problem is explained next to its field in the page's language, and the
   typed values are kept.
5. **Given** an existing coupon, **When** staff change its value, minimum, expiry date or limits and
   save, **Then** the change applies to orders placed from then on; orders already placed keep the
   discount they were given.
6. **Given** an active coupon, **When** staff disable it, **Then** customers can no longer apply it,
   and summaries that already show it lose the discount when the order is placed (with a message);
   **When** staff enable it again, **Then** it works again if it is not expired or used up.
7. **Given** a coupon that has been used at least once, **When** staff try to change its code or its
   type, **Then** they are told those can no longer change (they can disable it and create a new
   one).
8. **Given** two staff members editing the same coupon, **When** the second one saves, **Then**
   their change is refused with a translated note that the coupon changed, and their typed values
   are kept.
9. **Given** a customer or a guest, **When** they open the coupon pages or send a coupon action,
   **Then** they are refused like every other admin page and action.
10. **Given** scripts are turned off, **When** staff create, edit, disable or enable a coupon,
   **Then** it still works.

---

### User Story 4 - Coupon limits stay correct when orders are placed and cancelled (Priority: P2)

The store has a coupon limited to 50 uses, one per customer. Two customers try to use the last
remaining use at the same moment: only one gets it, and the other is told the code has just been
used up. A customer who cancels their order, or whose card order is cancelled because it was not
paid in time, gets their use back, and so does the coupon's total.

**Why this priority**: Limits protect the store's margins, and returning uses on cancellation
keeps abandoned card payments from burning a limited coupon. The feature works without the
cancellation rule, but limits would drift.

**Independent Test**: With a coupon limited to 1 use in total, place an order with it, confirm a
second customer is told it is used up, cancel the first order, and confirm the second customer
can now use it; repeat with an unpaid card order that expires.

**Acceptance Scenarios**:

1. **Given** a coupon with one use left, **When** two customers place orders with it at the same
   time, **Then** exactly one order is placed with the discount; the other order is not placed,
   the summary refreshes without the coupon, and a translated message says the code has just been
   used up.
2. **Given** an order placed with a coupon, **When** it is cancelled by the customer, by staff or
   automatically (card payment not made in time), **Then** it no longer counts toward the coupon's
   total limit or the customer's limit.
3. **Given** a cancelled order with a coupon, **When** staff restore it to another status, **Then**
   it keeps its discount and counts again toward the limits, even if that goes over a limit or the
   coupon has since expired or been disabled; the confirmation step warns staff about it.
4. **Given** a customer whose summary shows a coupon, **When** the coupon expires, is disabled, is
   used up or is changed by staff before they place the order, **Then** the order is not placed,
   the summary refreshes with the current discount (or none) and a translated message explains
   what changed.
5. **Given** a summary with a coupon, **When** the customer changes their cart so the products
   subtotal falls below the coupon's minimum, **Then** the summary shows no discount and a message
   giving the minimum and the amount still needed, with a way to remove the code; if the cart
   reaches the minimum again, the discount comes back without retyping the code.

---

### Edge Cases

- **Letter case and spaces**: codes are matched without regard to letter case, and spaces before
  or after the code are ignored. Arabic-Indic digits typed on an Arabic keyboard are read as the
  same digits.
- **Discount larger than the products**: a fixed amount is capped at the products subtotal; the
  delivery fee is never discounted, so the total is at least the delivery fee.
- **Rounding**: a percentage discount is rounded down to the currency's smallest unit (15% of
  10.05 is 1.50, not 1.51), so the discount never exceeds the stated percentage.
- **Maximum discount**: a percentage coupon with a maximum discount takes the smaller of the
  percentage and the maximum; a 100% coupon with a maximum of 100.00 on a 250.00 order takes
  100.00. The minimum order amount and the maximum discount are independent.
- **100% coupon or a total of zero**: when nothing is left to pay (100% off with free delivery),
  the order is placed as cash on delivery with nothing due, and card payment is not offered.
- **Total too small for card payment**: when the amount to pay is below the smallest amount card
  payment accepts, card payment is not offered and the summary says why.
- **Expiry day**: a coupon works until the end of its expiry date in the store's time zone; on the
  next day it is expired, whatever the customer's own time zone.
- **Abandoned card payment**: an unpaid card order whose 30-minute payment time has run out stops
  counting toward the coupon's limits at once, even if the store has not cancelled it yet.
- **Order placed just before expiry**: what counts is the moment the order is placed; an order
  placed before the end of the expiry date keeps its discount even if paid by card afterwards.
- **Retrying or switching payment**: retrying a card payment or switching to cash on delivery
  keeps the order's discount and total unchanged.
- **Refunds**: a paid card order with a coupon that is cancelled needs a refund of the amount
  actually paid (the discounted total).
- **Cart changes after applying a code**: the discount is recalculated from the new subtotal
  every time the summary is shown. When the cart no longer meets the minimum, the code stays with
  the checkout but gives no discount, with a message, until the cart meets it again or the
  customer removes the code.
- **Several tabs**: every tab reviewing the same checkout shows the same applied code; applying a
  code in one tab replaces it for all, and placing the order uses whatever the last saved code is,
  checked again.
- **Lowering a limit below current uses**: allowed; the coupon becomes "Used up" and existing
  orders keep their discount.
- **Extending an expired coupon**: setting a future expiry date makes it work again (unless it is
  disabled or used up).
- **Guessing codes**: repeated unsuccessful attempts are limited per customer (FR-010).
- **Staff accounts**: staff use coupons at checkout like any other customer, under the same limits.
- **Deleting coupons**: coupons are never deleted, because orders refer to them; staff disable
  them instead.
- **Orders from before this feature**: they have no coupon and no discount, and show exactly as
  before.
- **Language switch**: the applied code stays; only labels and amounts follow the new language.

## Requirements *(mandatory)*

### Functional Requirements

**Coupons**

- **FR-001**: A coupon MUST have a code, a type (percentage or fixed amount), a value, an expiry
  date, a total usage limit, a per-customer limit, an optional minimum order amount, an optional
  maximum discount amount (percentage coupons only), and an enabled or disabled state.
- **FR-002**: Codes MUST be 3 to 32 characters of Latin letters, digits and hyphens, unique without
  regard to letter case, and matched without regard to letter case or surrounding spaces.
- **FR-003**: A percentage coupon MUST take a whole percentage from 1 to 100 off the products
  subtotal, rounded down to the currency's smallest unit and, when the coupon has a maximum
  discount amount, never more than that amount. A fixed-amount coupon MUST take an
  amount greater than zero, in the store currency, off the products subtotal, capped at that
  subtotal. The delivery fee MUST never be discounted.
- **FR-004**: A coupon with a minimum order amount MUST only apply when the products subtotal
  (before the discount, without the delivery fee) is at least that amount.
- **FR-005**: A coupon MUST work until the end of its expiry date in the store's time zone.
- **FR-006**: A coupon's uses MUST be counted from orders placed with it that are not cancelled.
  An unpaid card order whose payment time has run out MUST NOT count, even before it is formally
  cancelled. The total usage limit caps uses by all customers together; the per-customer limit
  caps uses by one customer.

**Applying a code at checkout**

- **FR-007**: Logged-in customers MUST be able to enter, apply, replace and remove a coupon code
  on the checkout order summary. An order MUST have at most one coupon; applying a new valid code
  MUST replace the current one.
- **FR-008**: When a coupon is applied, the summary MUST show the products subtotal, a discount
  line naming the code and the amount, the delivery fee and the total, all through the store's
  currency formatting for the page's language.
- **FR-009**: When a code cannot be applied, the customer MUST see a translated message that names
  the reason: not valid (unknown or disabled, shown the same way), expired, used up, already used
  by this customer as often as allowed, or below the minimum order amount (with the minimum and
  the amount still needed). A previously applied coupon MUST stay applied, and the typed code MUST
  stay in the field.
- **FR-010**: A customer MUST be able to make at most 10 unsuccessful code attempts in 15 minutes;
  beyond that, codes are not checked and a translated message asks them to try again later.
- **FR-011**: The applied code MUST be kept with the customer's checkout while they edit their
  details, and MUST be checked again every time the summary is shown and when the order is
  placed.
- **FR-012**: If, when the order is placed, the coupon is no longer valid, or gives a different
  discount from the one the customer reviewed (or applies when the customer saw none), the order
  MUST NOT be placed. Staff edits that leave the discount unchanged (for example a later expiry
  date) do not stop the order; the summary
  MUST refresh with the current discount (or none) and a translated message explaining the change.
- **FR-013**: Two customers MUST never both use the last remaining use of a coupon, and one
  customer MUST never exceed their own limit, even when orders are placed at the same moment.
- **FR-014**: Applying, replacing and removing a code MUST work without scripts and MUST show a
  pending state while the code is checked.

**Orders, payments and emails**

- **FR-015**: An order placed with a coupon MUST keep its code, type, value and the discount amount
  as they were at placement; later changes to the coupon MUST NOT change placed orders. The order
  total MUST equal the products subtotal minus the discount plus the delivery fee.
- **FR-016**: The order page, "My orders", every email that shows the order's amounts (such as the
  confirmation email), and the staff order view MUST show the discount line with the code.
- **FR-017**: A card payment MUST be for the discounted total. When the amount to pay is zero or
  below the smallest amount card payment accepts, card payment MUST NOT be offered and the summary
  MUST say why.
- **FR-018**: Cancelling an order (by the customer, by staff, or automatically when a card order
  is not paid in time) MUST stop it counting toward the coupon's limits. Restoring a cancelled
  order MUST keep its discount and make it count again, even beyond a limit or after the coupon
  expired or was disabled; the staff confirmation step MUST warn about this.

**Staff management**

- **FR-019**: The admin panel MUST have a coupons section, available only to staff, listing every
  coupon with its code, type and value, maximum discount, minimum order amount, expiry date, uses
  against the total
  limit, per-customer limit and status (Active, Disabled, Expired, Used up), filterable by status
  and searchable by code. Each coupon's usage count MUST link to the admin order list filtered by
  that coupon.
- **FR-019a**: The admin order list MUST take a coupon code filter, combinable with its existing
  filters, showing every order placed with that coupon, including cancelled ones.
- **FR-020**: Staff MUST be able to create a coupon. The form MUST refuse a duplicate code, a
  percentage outside 1–100, a fixed amount of zero or less, a maximum discount of zero or less,
  an expiry date in the past, a total
  limit below 1, a per-customer limit below 1 or above the total limit, and a negative minimum
  amount, with field-level translated errors that keep the typed values.
- **FR-021**: Staff MUST be able to edit a coupon's value, maximum discount, minimum order amount,
  expiry date and
  limits at any time; changes apply only to orders placed afterwards. The code and type MUST NOT
  change once the coupon has been used in any order.
- **FR-022**: Staff MUST be able to disable a coupon, which stops it working at once, and enable it
  again. Coupons MUST NOT be deleted.
- **FR-023**: A coupon edit or state change MUST be refused when the coupon changed since the staff
  member loaded it, with a translated note and the typed values kept.
- **FR-024**: Every coupon page and action MUST be authorized on the server like the rest of the
  admin panel, MUST work without scripts and MUST NOT be indexed by search engines.

**Quality**

- **FR-025**: All coupon text (code field, messages, discount line, admin pages, statuses, errors)
  MUST exist in English and Arabic and lay out correctly right to left; codes and amounts MUST
  read correctly inside Arabic text.
- **FR-026**: Logs MUST carry ids and coupon codes only, never customer names, addresses or payment
  details.
- **FR-027**: The discount calculation (percentage rounding, maximum discount, fixed-amount cap,
  delivery fee never
  discounted), the validity rules (expiry, limits, minimum, disabled), the order total with a
  discount, the use counting on placement, cancellation and restore, and the at-once use of the
  last remaining use MUST be covered by automated tests (constitution Principle IV).

### Key Entities

- **Coupon**: A code customers can apply at checkout: type (percentage or fixed amount), value,
  optional maximum discount amount (percentage coupons), optional minimum order amount, expiry date, total usage limit, per-customer limit, enabled or
  disabled, when it was created and last changed. Its status (Active, Disabled, Expired, Used up)
  is derived, not entered.
- **Coupon use**: The fact that a non-cancelled order was placed with a coupon by a customer; used
  to count uses against both limits.
- **Checkout** (existing): the customer's in-progress checkout now also holds the code they applied.
- **Order** (existing): now also records the coupon code, type, value and maximum discount as
  applied, and the
  discount amount, as part of its totals.
- **Customer account** (existing): applies codes; the per-customer limit is counted per account.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A customer can apply a code and see the discounted total in under 15 seconds from
  reaching the order summary, on a phone.
- **SC-002**: In 100% of checked cases, the discount, total and amount charged on the summary, the
  order page, the confirmation email and the payment page are identical.
- **SC-003**: In 100% of test cases, a coupon is never used more times than its total limit or a
  customer's limit allows, including orders placed at the same moment (except when staff restore
  a cancelled order, which is allowed and warned about).
- **SC-004**: Every way a code can fail (not valid, expired, used up, already used, below the
  minimum, too many attempts) produces its own distinct message in both languages.
- **SC-005**: Staff can create a new coupon in under 1 minute, and a disabled coupon stops being
  accepted on the very next attempt.
- **SC-006**: Orders without a coupon, and orders placed before this feature, show exactly the same
  totals as before.

## Assumptions

- **Scope**: automatic promotions (discounts applied without a code), gift cards, free-delivery
  coupons, coupons limited to certain products, categories or customers, stacking several
  coupons are out of scope. Coupons are not
  advertised anywhere in the store; customers receive codes from the store directly.
- **Where codes are entered**: only on the checkout order summary, which requires logging in; the
  cart page does not take codes and shows totals without a discount.
- **What the discount applies to**: the products subtotal only; the delivery fee is always paid in
  full (FR-003).
- **Rounding**: percentage discounts round down to the smallest currency unit, so a discount never
  exceeds the stated percentage.
- **Use counting**: a use counts from the moment an order is placed (including a card order that
  is not paid yet) and stops counting when the order is cancelled for any reason. This differs
  from stock, which only comes back when a Pending order is cancelled, because a coupon use costs
  the store nothing until the order is delivered.
- **Expiry**: a date (not a time), valid through the end of that day in the store's time zone. There
  is no start date; a coupon works as soon as it is created and enabled.
- **Messages**: unknown and disabled codes share the same "not valid" message, so customers cannot
  tell which codes exist but are switched off.
- **Code attempts limit**: 10 unsuccessful attempts per customer per 15 minutes, a default chosen to
  stop guessing without bothering real customers.
- **Card payments**: the smallest amount card payment accepts is a property of the payment
  provider; below it, only cash on delivery is offered.
- **Existing features reused**: logged-in checkout, the checkout summary and its "changed since you
  reviewed" handling, order totals calculated in one place, order and status emails, the payment
  flow, staff access rules and the admin panel's form patterns.

# Feature Specification: Offline Form Handling

**Feature Branch**: `023-offline-forms`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "Offline form handling. When a shopper or admin submits a form (add to cart, wishlist heart, checkout, account, reviews, admin forms) and the device has no connection, the page must not be replaced by the general error page. The page and everything typed stay as they are, and a translated message near the submit button says the device is offline and to try again once connected. Optionally, a slim notice shows while the device is offline and disappears when the connection returns. Out of scope: browsing offline, caching pages, installing as an app, queuing actions to send later."

## Background

Checked on 2026-12-09 on a phone-sized screen: with the connection off, pressing "Add to cart" on a
product page replaced the whole page with the general error page ("We couldn't load this page. Please
try again."), which says nothing about the connection. Every form on the site sends its data the same
way, so a lost connection while sending a checkout, account or review form would most likely lose the
typed text as well. Most flower orders are placed on phones (constitution III), where a weak or lost
signal is common.

## Clarifications

### Session 2026-12-09

- Q: Should the site show a slim "You're offline" notice at the top of every page while the device has no connection? → A: Yes: a slim translated notice while offline, gone when the connection returns (User Story 3, FR-009).
- Q: When the connection is very slow rather than gone, should the site give up after a while and show "couldn't confirm", or keep waiting? → A: Keep waiting: no time limit of the site's own; a message shows only when the request actually fails (FR-014).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A form sent without a connection keeps the page and what was typed (Priority: P1)

A shopper fills in a form (for example the checkout details: recipient, phone, address, gift message)
and presses the button while their phone has no connection. The page stays exactly as it was, with
everything they typed and chose, and a short message tells them they are offline
and to try again once they are connected. When the connection is back, one more press sends the form.

**Why this priority**: This is the harm found today: one press without signal throws the page away,
with a message that doesn't say why. Fixing it on its own already removes the lost-work problem.

**Independent Test**: Open any form, fill it in, switch the connection off, press the button, and check
that the page and every value stay and the offline message shows; switch the connection back on, press
again, and check the form is sent with the same values.

**Acceptance Scenarios**:

1. **Given** a product page and no connection, **When** the shopper presses "Add to cart", **Then** the
   product page stays, the button returns to its normal state, and a translated message near it says
   the device is offline and to try again once connected.
2. **Given** the checkout details form with every field filled in and no connection, **When** the
   shopper presses the button to continue, **Then** every typed value and choice (date, delivery time,
   saved address, gift message) is still there and the offline message shows.
3. **Given** the offline message is showing, **When** the connection returns and the shopper presses the
   button again, **Then** the form is sent normally and the offline message goes away.
4. **Given** a staff member editing a product with no connection, **When** they press Save, **Then**
   the form keeps every value and the same offline message shows, as for shoppers.
5. **Given** the site in Arabic, **When** a send fails for lack of connection, **Then** the message is
   in Arabic, placed correctly right to left, and read out by screen readers.

---

### User Story 2 - A lost answer never leads to a double order or charge (Priority: P1)

The connection drops after the store has received a request but before the answer reaches the phone,
for example while placing an order. The shopper sees that the result could not be confirmed and is
told where to check (for an order: "My orders") before trying again. If they press again anyway, the
store never places a second order or takes a second payment for the same checkout.

**Why this priority**: A message that says "nothing happened" when an order was in fact placed could
lead to a duplicate order or charge, which costs money and trust (constitution IV).

**Independent Test**: Let the store receive "Place order" but cut the connection before the answer
arrives; check the message says the result is unconfirmed and points to "My orders"; press again once
connected and check that only one order exists.

**Acceptance Scenarios**:

1. **Given** the review step of checkout, **When** the order is placed on the store's side but the
   answer is lost, **Then** the shopper sees that the result could not be confirmed and a way to check
   "My orders", not a message saying nothing was sent.
2. **Given** that situation, **When** the shopper presses "Place order" again once connected, **Then**
   no second order is created and they are shown their existing order.
3. **Given** a card payment started for an order, **When** the answer is lost and the shopper tries
   again, **Then** the order is never charged twice.
4. **Given** a request that never left the phone (the device was already offline), **When** the
   offline message shows, **Then** it may say plainly that nothing was sent.

---

### User Story 3 - A slim notice while the device is offline (Priority: P2)

While the device has no connection, a slim notice at the top of every page says the shopper is offline
and that some actions won't work until the connection returns. It disappears by itself when the
connection is back.

**Why this priority**: It warns shoppers before they lose time filling in a form, but the page already
behaves correctly without it (User Story 1), so it is a helpful addition rather than the fix.

**Independent Test**: Open any page, switch the connection off and check the notice appears; switch it
back on and check the notice disappears without reloading the page.

**Acceptance Scenarios**:

1. **Given** any page in either language, **When** the device loses its connection, **Then** a slim,
   translated notice appears at the top and is announced once to screen readers.
2. **Given** the notice is showing, **When** the connection returns, **Then** it disappears without a
   reload.
3. **Given** the notice is showing, **When** the shopper reads the page, **Then** it covers no content
   and no controls, on phones and wide screens.

---

### Edge Cases

- **Weak connection rather than none**: the button keeps its pending state for as long as the request
  is under way; the site sets no time limit of its own. If the request then fails, the message is the
  unconfirmed one (User Story 2) unless the device is known to be offline.
- **Connection lost after the store saved a change** for forms other than orders and payments (cart,
  heart, account, review, admin): the message says the result couldn't be confirmed; pressing again is
  safe because the store already refuses or ignores a repeat of the same change (for example an
  outdated save is refused, and saving a heart twice keeps one).
- **Pages without JavaScript**: the browser sends the form itself and shows its own "no internet" page;
  nothing changes there, and no data was sent.
- **Following a link while offline**: the browser shows its own "no internet" page; this is out of
  scope.
- **Background reads** (cart count, saved hearts, review prompt) that fail offline keep their last
  values without a message, as today.
- **Other failures** (the store answers with an error): the existing messages and error page stay as
  they are; only missing connection changes.
- **Photo uploads** (reviews, admin products): chosen files stay chosen after an offline failure, so
  they don't have to be picked again.
- **Two-step confirmations** (cancel an order, delete a product): an offline failure at either step
  keeps the current step showing.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: When any form on the site is sent while the device is offline, the page MUST NOT be
  replaced by the general error page; it MUST stay as it was.
- **FR-002**: When the device is known to be offline, nothing MUST be sent, and every typed value,
  choice and chosen file in the form MUST still be there, so the person never has to enter anything
  again. When the connection drops after the form was sent, the page MUST show the unconfirmed
  message (FR-004, FR-005); the form's values may then need entering again (plan research R3).
- **FR-003**: The form's button MUST leave its pending state and be usable again; nothing may keep
  spinning.
- **FR-004**: When the device is known to be offline, a translated message MUST appear without moving
  the page (a toast in the corner where the cart's notices appear, in a look distinct from them),
  saying nothing was sent and asking to press again once connected; it MUST close by itself when the
  connection returns. When the request may have reached the store, the page MUST say the result
  couldn't be confirmed, instead of the general error message.
- **FR-005**: For placing an order, starting a card payment and cancelling an order, the unconfirmed
  message MUST point to where the result can be checked ("My orders" or the order's own page).
- **FR-006**: Sending the same order or payment again after a lost answer MUST NOT create a second order
  or take a second payment; the shopper MUST be shown the order that exists.
- **FR-007**: The offline and unconfirmed messages MUST disappear once the same form is sent
  successfully.
- **FR-008**: Nothing MUST be resent automatically; the person decides when to press again.
- **FR-009**: While the device has no connection, a slim translated notice MUST show at the top of every
  page, without covering content or controls, and MUST disappear when the connection returns (User
  Story 3).
- **FR-010**: Every message in this feature MUST exist in English and Arabic, read correctly right to
  left, be announced to screen readers, and work with the keyboard (constitution I and III).
- **FR-011**: The behaviour MUST be the same for shoppers and staff: every storefront, account, review,
  checkout, payment and admin form is covered.
- **FR-012**: Failures where the store did answer MUST keep their current messages and pages.
- **FR-013**: Logs MUST NOT record anything new about these failures beyond what they record today;
  no personal data is logged (project logging rules).
- **FR-014**: The site MUST NOT stop waiting for a request on a timer of its own; a slow request keeps
  the button pending, and a message shows only when the request actually fails.

### Key Entities

No new stored data. The feature only changes what a person sees when a form can't reach the store.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For every form on the site, sending it without a connection leaves the page and 100% of
  the entered values in place, checked form by form in both languages.
- **SC-002**: With the device offline, the message appears within 2 seconds of pressing the button.
- **SC-003**: After the connection returns, the person sends the form with one press and no retyping.
- **SC-004**: Zero duplicate orders or charges after a lost answer is retried, checked by tests that cut
  the answer on purpose.
- **SC-005**: The offline notice appears within 2 seconds of losing the connection and disappears within
  2 seconds of getting it back.

## Assumptions

- "Can't reach the store" covers both a device that is offline and a request that fails on the way;
  the wording differs only by whether the request may have arrived (FR-004).
- The checkout already refuses a second order for the same checkout; the plan confirms this, and adds
  the protection if it is missing (FR-006).
- The slim notice (User Story 3) is included (Clarifications 2026-12-09).
- No page is stored for offline viewing, nothing is queued to send later, and the site is not made
  installable (out of scope, as described).
- The existing design system is used: the notice and messages follow the alert and notice styles
  already on `/style-guide`, with soft motion and the reduced-motion rules.

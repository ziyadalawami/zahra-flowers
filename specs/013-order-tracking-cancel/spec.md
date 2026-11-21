# Feature Specification: Order Status Tracking and Cancellation

**Feature Branch**: `013-order-tracking-cancel`

**Created**: 2026-11-21

**Status**: Draft

**Input**: User description: "Order status tracking and cancellation. Statuses: pending, preparing, out for delivery, delivered, and cancelled. Order details page shows a status timeline. Customers can cancel an order while it's still pending, after a confirmation step. Cancelled orders return their items to stock. Out of scope: emails and refunds."

## Context: what already exists

- Logged-in customers check out with cash on delivery (007) and choose a delivery date and a time slot (012). Placing an order creates it as **Pending**. Customers see their orders in "My orders" and on an order page, both read-only: there is no cancel button (007 FR-025).
- Orders have three statuses: Pending, Delivered and Cancelled. Staff (008) change an order between any two of them after a two-step confirmation; a change based on an out-of-date view is refused. Every staff change is already recorded with its time and the admin who made it (008 FR-022), but customers never see that history.
- Placing an order takes its units from stock; cancelling a **Pending** order returns them; cancelling a **Delivered** order does not, because delivered flowers can't be resold; restoring a cancelled order takes the units again only if they were returned, and is refused if stock is short (011).
- A customer can have at most 5 Pending orders (007 FR-020a). Slot bookings and "most popular" both count every order that isn't cancelled (012, 010).

This feature adds two statuses, shows customers how their order is moving, and lets them cancel it themselves while it is still Pending.

## Clarifications

### Session 2026-11-21

The feature description was written before 008, 011 and 012 were decided. Where it differed from those decisions, the owner chose:

- Q: With five statuses, how do staff change an order's status? → A: Any status to any other, after the existing two-step confirmation (as in 008), so mistakes can be corrected in the panel.
- Q: The description says "cancelled orders return their items to stock", but 011 returns stock only when a Pending order is cancelled. What happens when an order that is Preparing or Out for delivery is cancelled? → A: Only cancelling a Pending order returns stock (by staff or by the customer). Once preparing has started the flowers are cut and arranged and can't be resold, so cancelling a Preparing, Out for delivery or Delivered order leaves stock unchanged, and the staff confirmation says so.
- Q: Is there a cut-off for customer cancellation other than the status? → A: No. A customer can cancel at any time while the order is Pending, whatever its delivery date or slot.
- Q: What does the 5-orders limit count now? → A: All open orders: Pending, Preparing and Out for delivery.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Staff move orders through the new statuses (Priority: P1)

Staff now have five statuses to choose from: Pending, Preparing, Out for delivery, Delivered and Cancelled. They start preparing an order, send it out with the courier and mark it delivered, each with the existing confirmation step. They can still move an order to any status to correct a mistake. The order list can be filtered by each status.

**Why this priority**: The customer timeline and the cancel rule both depend on these statuses existing. Staff also need them to stop customers cancelling bouquets that are already being made.

**Independent Test**: As an admin, take a Pending order through Preparing, Out for delivery and Delivered, checking each status on the admin order page, the order list (with each status filter) and the customer's "My orders" and order page, in both languages and without JavaScript. Then move a Delivered order back to Preparing and check it is allowed.

**Acceptance Scenarios**:

1. **Given** an order's admin page, **When** the admin opens the status choice, **Then** all five statuses are offered in this order: Pending, Preparing, Out for delivery, Delivered, Cancelled, with translated names.
2. **Given** a Pending order, **When** the admin chooses "Preparing" and confirms, **Then** the status changes, a translated confirmation appears, and the customer's pages show "Preparing" on their next visit.
3. **Given** any order, **When** the admin chooses any other status and confirms, **Then** the change is made (subject to the stock rules in Story 4); backward moves such as Delivered → Preparing are allowed.
4. **Given** the admin order list, **When** the admin filters by "Preparing" or "Out for delivery", **Then** only orders with that status are listed, as for the existing statuses.
5. **Given** an order whose status changed (by another admin or by the customer) after the page was opened, **When** the admin confirms a change, **Then** nothing changes and a translated message shows the current status, as today.

---

### User Story 2 - Customers follow their order on a status timeline (Priority: P1)

On the order page, the customer sees where their order is: a timeline of the steps Placed (Pending), Preparing, Out for delivery and Delivered. Steps already reached are marked done with the date and time they were reached; the current step is highlighted; later steps are shown as not reached yet. A cancelled order shows that it was cancelled, when, and whether the customer or the store cancelled it. "My orders" shows each order's current status by name.

**Why this priority**: "Where are my flowers?" is the main question after ordering a gift for a specific day. The timeline answers it without a phone call.

**Independent Test**: Place an order and check the timeline shows Placed as current with its time. Have staff move it to Preparing and then Out for delivery, reloading after each, and check the steps and times. Check the timeline in Arabic (right to left), on a phone-width screen, without JavaScript, and with a screen reader (the current step is announced as current, not shown by color alone).

**Acceptance Scenarios**:

1. **Given** a new Pending order, **When** the customer opens its page, **Then** the timeline shows "Placed" as the current step with the date and time it was placed, and Preparing, Out for delivery and Delivered as not reached yet.
2. **Given** staff moved the order to Out for delivery, **When** the customer opens its page, **Then** Placed and Preparing are shown as done with the times they were reached, Out for delivery as current with its time, and Delivered as not reached.
3. **Given** staff skipped a step (for example Pending straight to Out for delivery), **Then** the skipped step is shown as done without a time.
4. **Given** staff moved an order backward (for example Out for delivery back to Preparing), **Then** the timeline shows the order's current status as current, steps after it as not reached, and each done step with the latest time the order reached it.
5. **Given** a cancelled order, **Then** the page shows a clear "Cancelled" state with the date and time and "Cancelled by you" or "Cancelled by the store"; the steps it reached before cancelling stay visible as done, and no later step is shown as upcoming.
6. **Given** an order placed before this feature, **Then** its timeline is built from what is recorded: the placement time and every staff change since; nothing is invented.
7. **Given** any timeline, **Then** dates and times are formatted for the page's language in the store's time zone, and the store never shows which staff member made a change.

---

### User Story 3 - Customers cancel a Pending order (Priority: P1)

While an order is Pending, its page offers "Cancel order". The customer is asked to confirm, with a reminder of what is being cancelled (order number, delivery date and slot) and that it can't be undone by them. After confirming, the order is Cancelled, its items go back to stock, its delivery slot frees up, and it no longer counts toward their open-orders limit. Once staff start preparing it, the button is gone and the page explains that the order can no longer be cancelled online.

**Why this priority**: Plans change, and a customer who can't cancel will call the store or simply refuse the delivery, which wastes flowers and a courier trip.

**Independent Test**: Place an order for 2 units of a product with stock 5 (stock becomes 3). On the order page, choose Cancel order, then "Keep order" and check nothing changed. Choose Cancel order again and confirm; check the status is Cancelled, the stock is 5, the slot's booking count went down by one, the timeline shows "Cancelled by you", and the admin order page shows the customer cancelled it. Repeat without JavaScript and in Arabic.

**Acceptance Scenarios**:

1. **Given** the customer's own Pending order, **When** they open its page, **Then** they see a "Cancel order" control.
2. **Given** they chose "Cancel order", **Then** a confirmation step shows the order number, delivery date and slot, says the order will be cancelled and can't be restored by them, and offers "Yes, cancel order" and "Keep order"; nothing has changed yet.
3. **Given** the confirmation, **When** they choose "Keep order", **Then** nothing changes and they are back on the order page.
4. **Given** the confirmation, **When** they choose "Yes, cancel order", **Then** in one indivisible step the order becomes Cancelled, its units are returned to stock, and the change is recorded as made by the customer; the page shows a translated "Your order has been cancelled" message and the cancelled timeline.
5. **Given** staff moved the order to Preparing (or any other status) after the customer opened the page, **When** the customer confirms the cancellation, **Then** nothing changes and a translated message says the order can no longer be cancelled online, with its current status.
6. **Given** an order that is Preparing, Out for delivery, Delivered or Cancelled, **Then** no cancel control is shown, and a cancellation sent anyway is refused with nothing changed. For Preparing and Out for delivery orders, the page says the order is already being prepared or on its way and can no longer be cancelled online.
7. **Given** an order that is not the customer's, or a customer who isn't logged in, **When** a cancellation is sent for it, **Then** it is refused exactly as an unknown order would be (no hint that the order exists).
8. **Given** the same cancellation is sent twice (double click, two tabs), **Then** the order is cancelled once and stock is returned once; the second attempt shows the order is already cancelled.

---

### User Story 4 - Stock and limits follow the new statuses (Priority: P2)

Stock follows the decided rule: only cancelling a Pending order returns its units, whoever cancels it. Moving between Pending, Preparing, Out for delivery and Delivered never changes stock. Cancelling a Preparing, Out for delivery or Delivered order leaves stock unchanged, and the staff confirmation step says so. Restoring a cancelled order works as today. The open-orders limit counts Pending, Preparing and Out for delivery orders.

**Why this priority**: These rules extend 011 and 007 to the new statuses. They matter for correctness, but the existing rules already cover the most common path (Pending → Cancelled).

**Independent Test**: With stock 10, place an order of 3 (stock 7). Move it to Preparing (stock 7), cancel it as staff (confirmation warns that items won't return; stock stays 7), restore it to Pending (stock still 7, nothing was returned). Place another order of 2, cancel it from Pending as the customer (stock back by 2). With 5 orders spread over Pending, Preparing and Out for delivery, check the customer sees the limit notice at checkout.

**Acceptance Scenarios**:

1. **Given** an order that is Pending, Preparing, Out for delivery or Delivered, **When** staff move it to another of those four statuses, **Then** stock does not change.
2. **Given** a Pending order, **When** it is cancelled by staff or by the customer, **Then** each line's quantity is returned to stock in the same step (lines whose product was deleted are skipped).
3. **Given** a Preparing or Out for delivery order, **When** staff choose Cancelled, **Then** the confirmation step says the items will not be returned to stock, and after confirming, stock is unchanged.
4. **Given** a cancelled order, **When** staff restore it to any of the other four statuses, **Then** its units are taken again only if they were returned when it was cancelled; if any product is short the change is refused with the short products named (as in 011), and a restore into a full slot warns as in 012.
5. **Given** a customer with 5 orders that are Pending, Preparing or Out for delivery in any mix, **When** they go to checkout, **Then** they see the existing limit notice instead of the form; when one of them is delivered or cancelled, they can order again.

---

### Edge Cases

- **Cancel and staff change at the same moment**: exactly one wins. If staff moved the order to Preparing first, the customer's cancellation is refused (Story 3 #5). If the customer cancelled first, the staff change is refused as out of date (Story 1 #5) and the admin sees the order is now Cancelled.
- **Customer cancels, then wants it back**: they can't restore it themselves. They place a new order (their cart was emptied at placement) or contact the store; staff can restore a cancelled order under the existing rules.
- **Cancelling a same-day order**: allowed while Pending. The freed slot becomes bookable again for others only if it is still within the booking window (012's 2-hour lead time).
- **Order whose product was deleted**: the customer can still cancel it; there is no stock to return for that line.
- **Many backward and forward staff changes**: the timeline stays one line of four steps plus the cancelled state; it does not list every change. Staff see the full list of changes on the admin order page.
- **Order page opened in a stale tab**: the cancel control may still show after staff moved the order; confirming is refused with the current status (Story 3 #5), never acted on.
- **Logged out while on the order page**: confirming a cancellation sends the customer to log in and returns them to the order page, with nothing changed.
- **Admin who is also the customer**: cancelling their own Pending order from the storefront counts as a customer cancellation ("Cancelled by you").
- **No JavaScript**: the timeline, the cancel control, its confirmation step and every message work as plain pages and form posts.
- **Repeated attempts**: cancellation attempts are limited by the customer's own orders (at most 5 open), so no extra throttle is needed beyond the existing per-request rules.

## Requirements *(mandatory)*

### Functional Requirements

**Statuses**

- **FR-001**: An order's status MUST be one of Pending, Preparing, Out for delivery, Delivered and Cancelled. Existing orders keep their status. The set MUST stay extensible for later phases (constitution V).
- **FR-002**: Placing an order MUST still create it as Pending. "Open" orders are those that are Pending, Preparing or Out for delivery.
- **FR-003**: Staff MUST be able to change an order from any status to any other after the existing two-step confirmation; a change based on an out-of-date view MUST be refused with the current status shown (as in 008).
- **FR-004**: The admin order list MUST offer a filter for each of the five statuses (and "all"), working without JavaScript and kept in the page address as today.
- **FR-005**: Every status shown anywhere (customer pages, admin pages, filters, confirmations) MUST have a translated name in English and Arabic and MUST NOT be distinguished by color alone.

**Timeline**

- **FR-006**: The customer's order page MUST show a timeline of four steps: Placed (Pending), Preparing, Out for delivery and Delivered, marking each as done, current or not reached, in reading order for the page's direction (right to left in Arabic).
- **FR-007**: Each done or current step MUST show the latest date and time the order entered that status, formatted for the page's language in the store's time zone. The Placed step MUST show when the order was placed. A step the order passed over without entering it MUST show as done without a time.
- **FR-008**: Steps after the current status MUST show as not reached, even if the order had reached them before a backward change.
- **FR-009**: A cancelled order MUST show a Cancelled state with its date and time and who cancelled it, as "you" (the customer) or "the store" (any staff member), keeping the steps reached before it as done and showing no upcoming steps. Customers MUST never see which staff member made a change.
- **FR-010**: The current step MUST be identified for assistive technology (announced as the current step), not only visually.
- **FR-011**: The admin order page MUST show the order's full status history in order, each change with its time, its old and new status, and who made it: the named admin or "Customer".

**Customer cancellation**

- **FR-012**: The customer's own order page MUST offer "Cancel order" while, and only while, the order is Pending. There is no other time limit.
- **FR-013**: Cancelling MUST take two steps: a confirmation showing the order number, delivery date and slot, stating that the customer can't restore it, and offering "Yes, cancel order" and "Keep order". Choosing "Keep order" MUST change nothing.
- **FR-014**: Confirming MUST, as one indivisible step, check that the order belongs to the logged-in customer and is still Pending, set it to Cancelled, return its units to stock (FR-018), and record the change as made by the customer. If the order is no longer Pending, nothing MUST change and a translated message MUST show the current status.
- **FR-015**: A cancellation for an order that isn't the customer's, or without a session, MUST be refused exactly as for an unknown order; a logged-out customer MUST be sent to log in and back to the order page.
- **FR-016**: Repeating a confirmed cancellation MUST NOT cancel or return stock twice; the customer sees that the order is already cancelled.
- **FR-017**: For Preparing and Out for delivery orders, the order page MUST explain, in place of the cancel control, that the order is already being prepared or on its way and can no longer be cancelled online.

**Stock, slots and limits**

- **FR-018**: Cancelling a Pending order (by staff or customer) MUST return each line's quantity to its product's stock in the same step; lines whose product was deleted are skipped. The order MUST record that its units were returned (as in 011).
- **FR-019**: Cancelling a Preparing, Out for delivery or Delivered order MUST NOT change stock, and the staff confirmation step MUST say the items will not be returned to stock.
- **FR-020**: Changes among Pending, Preparing, Out for delivery and Delivered MUST NOT change stock.
- **FR-021**: Restoring a cancelled order to any other status MUST follow 011: units are taken again only if they were returned, and the change is refused with the short products named if stock is short. The 012 warning for restoring into a full slot still applies.
- **FR-022**: The open-orders limit (5 per customer) MUST count Pending, Preparing and Out for delivery orders. A cancelled order MUST stop counting toward slot bookings and "most popular" immediately, as today.

**Quality**

- **FR-023**: All new text (status names, timeline labels, cancel control, confirmation, messages, admin history) MUST exist in both English and Arabic.
- **FR-024**: The cancel action MUST show a pending state while in progress, and every error the customer can see MUST be translated and say what to do next.
- **FR-025**: The cancel control, its confirmation and the timeline MUST work on phone-width screens, by keyboard, and without JavaScript.
- **FR-026**: Customer cancellations and the new status changes MUST be logged with order ids, order numbers and user ids only, never names, phones, addresses or gift messages.
- **FR-027**: The status rules (who may change what, when stock returns, what the limit counts) and customer cancellation, including the concurrent cancel/staff-change case, MUST be covered by automated tests (constitution IV).

### Key Entities

- **Order** (exists): its status now has five values. It still records whether its units are out of stock, so restoring takes them back only when they were returned.
- **Order status change** (exists): one change of an order's status, with the old and new status and its time. It now also records whether a customer or a staff member made it (and which admin, as today). The timeline and the admin history are built from these changes plus the order's placement time.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A customer can cancel a Pending order from its page in at most 2 actions after opening it (Cancel order, then confirm), in under 30 seconds.
- **SC-002**: In 100% of automated checks, no order that is Preparing, Out for delivery, Delivered or Cancelled can be cancelled by a customer, including when staff change it at the same moment.
- **SC-003**: After any sequence of orders placed, status changes (by staff or customers) and restorations, each product's stock equals the starting stock plus staff changes, minus units in non-cancelled orders, minus units in orders cancelled from a status other than Pending, in 100% of automated checks.
- **SC-004**: On any order page, a customer can tell the current status and when it was reached at a glance, in both languages, on a phone-width screen and with a screen reader.
- **SC-005**: Every status change shown to the customer matches what staff set, on the customer's next page load.
- **SC-006**: All new pages and controls pass the existing automated accessibility checks in both languages.

## Assumptions

- Emails and refunds are out of scope: customers aren't notified of status changes, and since payment is cash on delivery, nothing has been paid when a Pending order is cancelled. Customers check the order page themselves.
- Customers can't give a reason for cancelling, can't partly cancel an order (single lines or quantities), and can't edit an order; these are out of scope.
- The timeline shows statuses only. Live courier tracking, delivery photos and estimated arrival times are out of scope (012 also excluded live tracking).
- Staff keep a single admin level; any admin can set any status. No new staff screen is added beyond the new statuses, filters, the history and the stock warning on the existing order page.
- Orders placed before this feature have recorded staff changes but no record of who among customers and staff made them; all of those were made by staff, so they show as "the store".
- The admin overview and any order counts by status include the two new statuses wherever they list statuses today.
- "My orders" stays a list with each order's status; the timeline appears only on the order page.

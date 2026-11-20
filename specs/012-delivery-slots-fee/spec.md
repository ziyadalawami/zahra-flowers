# Feature Specification: Delivery Time Slots and Delivery Fee

**Feature Branch**: `012-delivery-slots-fee`

**Created**: 2026-11-20

**Status**: Draft

**Input**: User description: "Delivery time slots and delivery fee. Customers choose a time slot at checkout: morning, afternoon, or evening. Each slot has a maximum number of orders per day; full slots and fully booked days can't be selected. A delivery fee is shown at checkout and in the order summary. Admin manages slots, their capacity, and the delivery fee. Out of scope: different fees per area, courier assignment, and live tracking."

## Context: what already exists

- Logged-in customers check out with cash on delivery (007). The details form collects the recipient, the address, a delivery **date** (from a calendar, today until the 2 pm store-time cut-off, otherwise tomorrow, up to 60 days ahead) and an optional gift message. A review page shows the summary, and "Place order" creates a Pending order in one indivisible step. The recipient pays the order total in cash. No time of day is collected (007 FR-013 left room for slots).
- The order total today is the sum of its lines; there is no fee of any kind. Prices and every amount are whole numbers in the store's one currency (constitution VIII).
- Customers can pick a saved address at checkout (009); placing an order takes stock (011) and is refused if the cart changed since review.
- Staff (008) see and filter all orders, change their status between Pending, Delivered and Cancelled after a confirmation, and edit products, categories and occasions. There is no page for store settings yet.

This feature adds a time slot and a delivery fee to that checkout. It does not replace it.

## Clarifications

### Session 2026-11-20

- Q: When can customers still book a slot for today, now that delivery has time slots? → A: Each slot on today can be booked until 2 hours before it starts (store time). This replaces the single 2 pm same-day cut-off of 007. With the starting times, Morning closes at 07:00, Afternoon at 10:00 and Evening at 14:00.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Customers choose a delivery time slot (Priority: P1)

At checkout, after choosing the delivery date, the customer chooses when in that day the flowers should arrive: Morning, Afternoon or Evening, each shown with its time range in their language. Slots that are full, switched off, or too late for today are shown as unavailable with the reason, and days on which no slot is left can't be picked in the calendar. The chosen slot appears on the review page, the order confirmation, "My orders" and the admin order page.

**Why this priority**: Flowers are often a gift timed for a moment (before a dinner, during working hours at an office). A time window is the main value of this feature, and capacity only matters once slots exist.

**Independent Test**: With all three slots on and plenty of room, check out choosing tomorrow and "Afternoon". Check the review page, the order page and the admin order page all show "Afternoon" with its times, in both languages and without JavaScript. Try placing the order with no slot chosen and with a made-up slot sent by hand; both are refused with a translated message.

**Acceptance Scenarios**:

1. **Given** the checkout details form, **When** the customer has chosen a delivery date, **Then** they see the store's slots for that date in a fixed order (Morning, Afternoon, Evening), each with its name and time range formatted for the current language, as a required single choice.
2. **Given** a slot that is switched off by staff, full for that date, or no longer orderable today, **Then** it is shown as unavailable with a translated reason ("Fully booked", "Not available", "Too late for today") and can't be chosen.
3. **Given** a date on which every slot is unavailable, **Then** the calendar shows that day as unavailable ("Fully booked" where that is the reason), and the store refuses it if sent anyway.
4. **Given** the customer submits the form without a slot, or with a slot that is unavailable for the chosen date, **Then** nothing is saved, the slot field shows a translated message, and everything typed is kept.
5. **Given** a valid date and slot, **When** the customer continues, **Then** the review page shows the date and the slot ("Saturday, 22 November 2026, Afternoon 12:00–16:00" in the current language's format), and "Edit details" brings back the same choices.
6. **Given** the customer changes the date on the form, **Then** the slot choice is checked against the new date; a slot that is unavailable on the new date is cleared and the customer is told.
7. **Given** JavaScript is off, **Then** the customer can still pick a date and a slot (the slots list shows availability for every slot and the store checks the pair when the form is sent), and the same messages appear.
8. **Given** a placed order, **Then** its slot is shown wherever its delivery date is shown: the confirmation page, the order page, "My orders" and the admin order list and order page.

---

### User Story 2 - Slots never take more orders than they can deliver (Priority: P1)

Each slot can take at most a set number of orders per day. When a slot fills up for a date, no one else can book it for that date. If two customers try to take the last place in a slot at the same moment, only one order is placed; the other customer is sent back to choose another slot, with what they typed kept.

**Why this priority**: Without a limit, slots are a promise the store can't keep. Overbooking a slot means late gifts, which is worse than no slots at all.

**Independent Test**: Set Morning's capacity to 1. Place an order for tomorrow morning, then start a second checkout and check tomorrow's Morning slot shows "Fully booked". Cancel the first order in the admin panel and check the slot is open again. With capacity 1, have two customers press "Place order" for the same date and slot at the same moment and check exactly one order exists.

**Acceptance Scenarios**:

1. **Given** a slot with capacity 3 and 3 non-cancelled orders for a date, **Then** that slot is "Fully booked" for that date and can't be chosen; other dates and other slots are unaffected.
2. **Given** a customer reached the review page with a slot that has since filled up, **When** they press "Place order", **Then** no order is created, no stock is taken, and they are taken back to the details form with a translated notice that the slot is now full, the slot cleared, and every other detail kept.
3. **Given** two customers placing the last place in the same slot and date at the same moment, **Then** exactly one order is created and the slot never holds more orders than its capacity.
4. **Given** the same checkout submitted twice (a double click or two tabs), **Then** only one order is created and it counts once against the slot (007).
5. **Given** an order is cancelled by staff, **Then** its place in the slot is freed at once. Pending and Delivered orders both hold their place.
6. **Given** a cancelled order that staff change back to Pending or Delivered while its slot is full, **Then** the change is allowed (staff decide), the confirmation step warns that the slot will go over its capacity, and the slot stays "Fully booked" for customers.
7. **Given** staff lower a slot's capacity below the number of orders it already holds for a date, **Then** existing orders are kept and the slot is "Fully booked" for that date until enough are cancelled.
8. **Given** a slot is fully booked when the customer opens the form, **Then** it is shown as unavailable from the start, so the customer doesn't learn it is full only when placing the order.

---

### User Story 3 - Customers see and pay a delivery fee (Priority: P1)

Every order carries the store's delivery fee. The customer sees it on the cart page and the checkout as a separate line under the products, with the total including it, so the amount the recipient pays in cash is never a surprise. The fee is saved with the order, so changing it later never changes orders already placed.

**Why this priority**: The fee is money the recipient hands to the courier. Showing a total that is wrong by the fee would break the cash-on-delivery promise of 007.

**Independent Test**: Set the fee to 5.00. Check the cart summary, the checkout and the review page show "Subtotal", "Delivery fee 5.00" and a total 5.00 higher than the products, in both languages. Place the order, then change the fee to 7.00 and check the order page still shows 5.00. Set the fee to 0 and check the summary says "Free delivery" instead of an amount.

**Acceptance Scenarios**:

1. **Given** a cart with products worth 40.00 and a delivery fee of 5.00, **Then** the review page shows Subtotal 40.00, Delivery fee 5.00 and Total 45.00, each formatted in the store currency for the current language, and the cash-on-delivery confirmation names 45.00.
2. **Given** the cart page, **Then** its summary shows the subtotal, the delivery fee and the total including it.
3. **Given** a placed order, **Then** the order stores its subtotal, its delivery fee and its total, and every order view (confirmation, order page, "My orders", admin pages) shows the stored amounts.
4. **Given** staff change the fee while a customer is on the review page, **When** the customer presses "Place order", **Then** no order is created and the summary refreshes with the new fee and total and a translated notice, as when the cart changes (007), so the customer only confirms an amount they saw.
5. **Given** a fee of 0, **Then** the fee line reads "Free delivery" and the total equals the subtotal.
6. **Given** orders placed before this feature, **Then** they show a delivery fee of 0 ("Free delivery") and their totals don't change.

---

### User Story 4 - Staff manage slots, capacity and the delivery fee (Priority: P2)

A staff member opens a "Delivery" page in the admin panel. For each of the three slots they can change its time range, its capacity (orders per day) and whether it is offered at all. On the same page they set the delivery fee. Changes take effect for the next customer who opens the checkout and never change placed orders.

**Why this priority**: The store can launch with sensible starting values (P1 stories), but staff need to adjust them as the business learns its delivery pace.

**Independent Test**: As an admin, change Evening to 17:00–21:00 with capacity 4 and the fee to 7.50, save, and check the checkout shows the new times and fee. Switch Morning off and check the checkout shows it unavailable. Try capacity −1, letters, a start after the end and a fee of 2.555; each is refused with a translated message and nothing changes. Repeat in Arabic and without JavaScript, and check a customer account cannot open the page or send the form.

**Acceptance Scenarios**:

1. **Given** an admin opens the Delivery page, **Then** they see the three slots in order with their name, start and end time, capacity and on/off state, the current delivery fee, and how many orders each slot holds for each of the next 7 days.
2. **Given** an admin enters a capacity from 0 to 999 and saves, **Then** that is the slot's capacity for every day from then on. 0 means the slot takes no new orders.
3. **Given** start and end times in whole or half hours, with the start before the end and slots not overlapping each other and in order Morning, Afternoon, Evening, **When** saved, **Then** checkout shows the new times. Otherwise nothing is saved and the field shows a translated error.
4. **Given** an admin switches a slot off, **Then** customers can't choose it on any date; existing orders in it are kept and still show it.
5. **Given** an admin enters a delivery fee from 0 to 1,000.00 in the store currency, with at most the currency's number of decimals, **When** saved, **Then** it applies to every order placed from then on. A negative, too large or badly formatted amount is refused with a translated error.
6. **Given** two admins edit the Delivery page at the same time, **When** the second saves from an out-of-date copy, **Then** the save is refused with a translated message and their typed values are kept, as for products (008 FR-013).
7. **Given** a slot's times are changed, **Then** placed orders keep showing the times they were booked with.
8. **Given** a logged-out visitor or a customer, **Then** they can't open the page or save its form (008 FR-002, FR-003).

---

### User Story 5 - Staff see the slot on orders (Priority: P3)

In the admin order list, each order shows its delivery date and slot, and staff can filter orders by delivery date and slot, so the team can prepare the morning's deliveries.

**Why this priority**: The slot already shows on each admin order page (Story 1); a filter speeds up daily preparation but is not needed to deliver on time.

**Independent Test**: Place orders for tomorrow morning and tomorrow evening. In the admin order list, filter by tomorrow and "Morning" and check only the morning order is listed, in both languages and without JavaScript.

**Acceptance Scenarios**:

1. **Given** the admin order list, **Then** every row shows the delivery date and slot name.
2. **Given** a delivery date and an optional slot filter, **Then** the list shows only orders for that date (and slot), combined with the existing status filter and order-number search.

---

### Edge Cases

- **Today's slots**: a slot on today's date can be booked until 2 hours before it starts (FR-003a). Today stays selectable in the calendar while at least one of its slots is still bookable, and becomes unavailable once the last one closes. A slot that closes while the customer is reviewing is refused at "Place order" like a full slot (FR-008), with the "Too late for today" reason.
- **Staff move a slot's start time** on the same day: the 2-hour rule uses the slot's current start time, so an earlier start can close today's slot sooner; orders already placed are kept.
- **The day turns over** while the customer is on the review page: "Place order" checks again. If the date itself has left the allowed range, the review page shows the existing translated "date unavailable" message with a link back to the details form (007 FR-012). If the date is still allowed but the slot has closed (too late, full or switched off), the customer is sent back to the form with the slot cleared (FR-008).
- **All slots switched off or capacity 0 everywhere**: no day can be chosen; the checkout shows a translated notice that delivery is not available right now, instead of an empty calendar.
- **Store time zone**: slot times, "today" and capacity days all use the store's configured time zone, never the customer's device.
- **Checkout drafts from before this feature** have no slot: the details form asks for one before the review page can open.
- **Orders placed before this feature** have no slot: they show the date only (no "slot" line), don't count against any slot's capacity, and are listed under "No slot" in the admin date filter.
- **Fee changes between the cart page and checkout**: every page shows the fee in force when it is rendered; only "Place order" compares it with what the customer reviewed.
- **Slot times changed or slot switched off** while a customer is reviewing: if the slot is switched off, placing is refused as for a full slot; if only its times changed, placing is refused and the summary refreshes with the new times, so the customer confirms what they saw.
- **Daily order limit (007 FR-020a)** and the 5-pending-orders limit are unchanged and checked as before.
- **Very large orders**: the total with fee stays within the store's existing limits for amounts.
- **Language**: slot names are fixed translated labels (Morning, Afternoon, Evening) in both languages; times use each language's time format with Western digits, like prices.

## Requirements *(mandatory)*

### Functional Requirements

**Slots**

- **FR-001**: The store MUST have exactly three delivery slots, in this order: Morning, Afternoon and Evening. Their names come from the translation files. Each slot has a start time, an end time, a capacity (orders per day) and an on/off state.
- **FR-002**: At release the slots MUST start as Morning 09:00–12:00, Afternoon 12:00–16:00 and Evening 16:00–20:00, each on, with a capacity of 10 orders per day.
- **FR-003**: A slot is **available** for a date when it is on, the date is within the allowed delivery range (007 FR-011), the same-day rule allows it (FR-003a), and its non-cancelled orders for that date are fewer than its capacity. A date is **fully booked** when no slot is available on it.
- **FR-003a**: For today's date, a slot MUST be bookable only until 2 hours before its start time, measured on the store's clock. This replaces the single same-day cut-off of 007 FR-011: today is within the allowed range while at least one of today's slots is still bookable, otherwise the earliest date is tomorrow. The 2-hour lead time MUST be one store setting, not repeated in several places.
- **FR-003b**: The checkout MUST replace the 007 FR-011a hint: on today's date, it says by when each of today's slots must be booked (times formatted for the current language), and once all have closed, that same-day delivery has closed for today.
- **FR-004**: Pending and Delivered orders MUST count against their slot's capacity for their delivery date; Cancelled orders and orders without a slot MUST NOT.

**Checkout**

- **FR-005**: The checkout details form MUST require one slot for the chosen date, shown as a single-choice list with each slot's translated name and its time range formatted for the current language, and unavailable slots shown as unavailable with a translated reason.
- **FR-006**: The calendar MUST show fully booked dates as unavailable, and the store MUST refuse a date with no available slot both when the form is sent and when the order is placed.
- **FR-007**: The store MUST check the chosen date and slot when the details form is sent and again, inside the same indivisible step that creates the order, when "Place order" is pressed. No slot MUST ever end up with more customer-placed orders for a date than its capacity, even when customers place orders at the same moment.
- **FR-008**: When the slot is no longer available at "Place order", no order MUST be created, nothing MUST be taken from stock, and the customer MUST be returned to the details form with a translated notice, the slot cleared and all other details kept.
- **FR-009**: The review page, the order confirmation, the order page, "My orders" and the admin order pages MUST show the order's slot name and time range next to its delivery date.
- **FR-010**: Without JavaScript, choosing the date and slot MUST still work; the store checks the pair on submission.

**Delivery fee**

- **FR-011**: The store MUST have one delivery fee for every order, a whole number of the currency's smallest unit from 0 up to the equivalent of 1,000.00, set by staff. At release it is 0.
- **FR-012**: The cart summary, the checkout review page and the cash-on-delivery confirmation MUST show the subtotal, the delivery fee ("Free delivery" when it is 0) and the total including the fee, all through the locale-aware currency formatter.
- **FR-013**: An order MUST store its subtotal, its delivery fee and its total (subtotal plus fee) when it is placed, computed by the store from its own values, never from values sent by the browser. Later changes to the fee MUST NOT change placed orders.
- **FR-014**: "Place order" MUST compare the fee (and slot times) the customer reviewed with the current ones; when they differ, no order is created and the summary refreshes with a translated notice, as for a changed cart (007).
- **FR-015**: Orders placed before this feature MUST read as having a delivery fee of 0 and keep their totals.
- **FR-016**: The fee and total calculation MUST live in one place, so later features (coupons, per-area fees) can plug in.

**Admin**

- **FR-017**: The admin panel MUST have a "Delivery" page, listed in the admin navigation, where admins edit each slot's start and end time (whole or half hours), capacity (0–999) and on/off state, and the delivery fee. Every value MUST be validated by the store; invalid values show translated, field-specific errors and keep what was typed.
- **FR-018**: Slot times MUST keep the slots in order and not overlapping: each slot starts before it ends, and each slot ends no later than the next one starts.
- **FR-019**: The Delivery page MUST show, for each slot, how many orders it holds and its capacity for each of the next 7 days.
- **FR-020**: A save based on an out-of-date copy of the Delivery page MUST be refused with a translated message, keeping the typed values.
- **FR-021**: Changing a slot's times MUST NOT change how placed orders show their slot: each order keeps the name and times it was booked with.
- **FR-022**: Restoring a cancelled order to Pending or Delivered MUST be allowed even if its slot is full, with a warning in the confirmation step; customers still can't book the over-full slot.
- **FR-023**: The admin order list MUST show each order's delivery date and slot, and MUST be filterable by delivery date and slot (including "No slot" for older orders), together with the existing filters.
- **FR-024**: Every admin page and change in this feature MUST be checked for the admin role and recent login on the server (008 FR-002, FR-003a). Logs MUST carry admin and order identifiers only.

**Quality**

- **FR-025**: All new text (slot names, reasons, fee lines, admin labels, errors, notices) MUST exist in English and Arabic, and every new screen MUST work right-to-left, on small screens, with a keyboard and a screen reader, showing pending states while forms are sent.
- **FR-026**: Slot availability, the same-day rule, capacity counting, the fee and total calculation, and the admin input rules MUST be covered by automated tests (constitution IV).

### Key Entities

- **Delivery slot**: one of three fixed slots (Morning, Afternoon, Evening) with a start time, an end time, a capacity per day and an on/off state. Edited by staff; never added or deleted.
- **Delivery settings**: the store-wide delivery fee (an amount in the store currency's smallest unit) and the version used to refuse out-of-date admin saves.
- **Order** (extended): gains the slot it was booked in, a copy of that slot's times at booking, its subtotal and its delivery fee; its total becomes subtotal plus fee. Orders from before this feature have no slot and a fee of 0.
- **Checkout draft** (extended): also holds the chosen slot.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: No slot ever holds more customer-placed orders for a day than its capacity, including when many customers place orders for the last place at the same moment (verified with concurrent attempts).
- **SC-002**: A customer can choose a date and slot and reach the review page in under 30 seconds more than the checkout takes today.
- **SC-003**: In 100% of placed orders, the amount the recipient is told to pay equals the stored subtotal plus the stored delivery fee, and matches the amount the customer saw on the review page.
- **SC-004**: A fee or slot change by staff appears at the next checkout visit and never alters a placed order's amounts or slot times.
- **SC-005**: A customer never discovers a slot is full only at the last step unless it filled while they were reviewing.
- **SC-006**: Staff can change a slot's capacity or the fee in under one minute, and see the next 7 days' bookings per slot on one page.
- **SC-007**: Every new screen passes the project's automated accessibility checks in both languages and works with JavaScript turned off.

## Assumptions

- The three slots are fixed: staff change their times, capacity and on/off state but can't add, remove or rename slots. Per-date overrides (closing one day, extra capacity on a busy day) are out of scope; staff can switch a slot off for all days.
- Capacity counts orders, not products or bouquets: one order is one delivery.
- One flat fee applies to every order regardless of address, size or slot. Free delivery above an amount, per-area fees and per-slot fees are out of scope (per-area fees are explicitly excluded).
- The recipient pays the fee in cash together with the products; there is still no online payment.
- The fee starts at 0 so the store's totals don't change at release until staff set one.
- Existing orders and drafts keep working: older orders have no slot and a fee of 0; older drafts must choose a slot before review.
- The 60-day delivery window, the per-customer pending limit and the daily order limit from 007 stay as they are. Only the same-day cut-off changes (FR-003a).
- Courier assignment, route planning, live tracking and delivery notifications are out of scope.
- The constitution lists delivery time slots as a future phase (Principle V); this spec is that phase's own feature spec, so building it is allowed.

# Feature Specification: Online Card Payments (Test Mode)

**Feature Branch**: `015-card-payments`

**Created**: 2026-11-22

**Status**: Draft

**Input**: User description: "Online card payments in test mode. At checkout, customers choose between paying online by card or cash on delivery. Orders have a payment status: unpaid, paid, or failed. If payment fails or is cancelled, the customer can try again. When paid online, the gift recipient pays nothing on delivery; checkout text reflects this. Admin sees each order's payment method and status. Out of scope: real money, saved cards, digital wallets, and automatic refunds."

## Context: what already exists

- Logged-in customers check out with **cash on delivery only** (007): details form → review page → a cash-on-delivery confirmation box → "Place order". The order is saved as Pending, its stock and delivery slot are taken, and the cart is emptied in one step.
- The review page, the order page and the confirmation email (014) say who pays and how much on delivery ("You pay {total} in cash…" or "The recipient pays {total}…", depending on "I'm the recipient").
- Orders already record a payment method, which is always cash on delivery today, and five statuses (013): Pending, Preparing, Out for delivery, Delivered, Cancelled. Customers can cancel a Pending order, which returns its stock and frees its slot.
- Limits: at most 5 open orders per customer and 10 orders per store day.
- The constitution lists online payments as a future phase that needs its own spec; this is that spec.

## Clarifications

### Session 2026-11-22

- Q: When a customer picks card payment, is the order saved before payment or only after it succeeds? → A: Saved first as Unpaid (stock and slot taken), then paid; an unpaid card order is held for 30 minutes and then cancelled automatically.
- Q: When does a cash-on-delivery order become Paid? → A: Automatically when marked Delivered; moving it out of Delivered makes it Unpaid again.
- Q: For a card order, when is the confirmation email sent? → A: Once, when the payment succeeds, saying the order is paid; an order never paid gets only the cancellation email when its window ends.
- Q: What does the store record when a paid card order is cancelled? → A: A "Paid but cancelled: refund needed" warning until staff confirm "Refunded by hand", which records the time.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pay for an order by card (Priority: P1)

On the review page, the customer chooses "Pay online by card" instead of "Cash on delivery". Pressing "Place order and pay" saves the order and takes them to a secure card payment page. They enter a test card, the payment succeeds, and they come back to their order page, which says the order is paid. The page, the confirmation email and the order list all say the recipient has nothing to pay on delivery.

**Why this priority**: Paying online is the feature. Without it, nothing else in this spec has a purpose.

**Independent Test**: With a test card that succeeds, place a card order and check that the order page shows "Paid", the confirmation email says nothing is due on delivery, and no real money moves.

**Acceptance Scenarios**:

1. **Given** a customer on the review page, **When** they look at the payment section, **Then** they can choose "Pay online by card" or "Cash on delivery", with cash on delivery chosen by default, and the text below changes to match the choice.
2. **Given** "Pay online by card" is chosen, **When** the customer places the order, **Then** the order is saved with payment status Unpaid and they are taken to the card payment page for exactly the order total, including the delivery fee, in the store currency.
3. **Given** the card payment succeeds, **When** the customer comes back, **Then** their order page shows payment status Paid and "Nothing to pay on delivery", and they get one confirmation email that says the order is paid.
4. **Given** a card order, **When** the recipient is someone else, **Then** the review page, order page and email never ask the recipient to pay anything.
5. **Given** the store is in test mode, **When** the customer reaches the payment page, **Then** a clear notice says no real money will be taken and test card numbers must be used.

---

### User Story 2 - Try again after a failed or cancelled payment (Priority: P1)

The card is declined, or the customer closes the payment page or presses "Back". They return to their order page, which says the payment did not go through and offers "Try paying again". They can also switch the order to cash on delivery. The order, its flowers and its delivery time are kept for them for a limited time while it is unpaid.

**Why this priority**: Declined and abandoned payments are common. Without a way to retry, customers would lose their order and the flowers would stay blocked.

**Independent Test**: Use a test card that is declined, check the order shows "Payment failed" with a retry button, then pay with a working card and check it becomes Paid. Separately, switch an unpaid order to cash on delivery.

**Acceptance Scenarios**:

1. **Given** a declined test card, **When** the customer comes back to the store, **Then** the order page shows payment status Failed, a short reason in plain words, and a "Try paying again" button.
2. **Given** the customer cancels on the payment page, **When** they come back, **Then** the order page shows the payment was not completed (Unpaid) and offers "Try paying again".
3. **Given** an Unpaid or Failed card order, **When** the customer presses "Try paying again" and pays with a working card, **Then** the order becomes Paid, and only one payment is ever taken for it.
4. **Given** an Unpaid or Failed card order, **When** the customer chooses "Pay cash on delivery instead" and confirms, **Then** the order becomes a cash-on-delivery order and the page and emails show the cash amount again.
5. **Given** a card order that is still unpaid when its payment window ends, **When** the window ends, **Then** the order is cancelled automatically, its stock and slot are released, and the customer is told (on the order page and by the usual cancellation email).
6. **Given** a customer with an unpaid card order, **When** they open "My orders", **Then** that order is clearly marked as waiting for payment, with a way to pay.

---

### User Story 3 - Staff see how and whether each order was paid (Priority: P2)

In the admin panel, the order list and order page show each order's payment method (Card or Cash on delivery) and payment status (Unpaid, Paid or Failed). Staff can filter the list by payment status, and they are warned before moving an unpaid card order forward.

**Why this priority**: Staff need to know whether to collect cash and whether a card order was really paid before preparing it, but the store can run a day without filters.

**Independent Test**: Create one paid card order, one failed card order and one cash order; check the admin list and pages show the right method and status, and the filter narrows the list.

**Acceptance Scenarios**:

1. **Given** the admin order list, **When** it loads, **Then** every row shows the payment method and payment status, in both languages.
2. **Given** an order page in the admin panel, **When** staff open it, **Then** it shows the payment method, the payment status, when it was paid (if paid), and for a card order the payment reference staff can look up in the payment provider's dashboard.
3. **Given** the order list, **When** staff filter by Paid, Unpaid or Failed, **Then** only those orders are listed.
4. **Given** an Unpaid or Failed card order, **When** staff change its status to Preparing, Out for delivery or Delivered, **Then** the confirmation step warns that the order has not been paid.

---

### User Story 4 - Checkout text matches how the order is paid (Priority: P2)

Every place that talks about payment uses the right words for the chosen method: the review page's confirmation box and payment note, the "Place order" button, the order page, "My orders", the confirmation and status emails, and the staff order page.

**Why this priority**: Wrong payment text could make a recipient pay twice or a courier ask for money that was already paid.

**Independent Test**: Place one order of each method with "I'm the recipient" on and off, and read every page and email for that order.

**Acceptance Scenarios**:

1. **Given** cash on delivery is chosen, **When** the customer reviews the order, **Then** the existing cash-on-delivery text and confirmation box are shown, unchanged.
2. **Given** card is chosen, **When** the customer reviews the order, **Then** the cash confirmation box is replaced by a note that they will be taken to a secure page to pay {total} now, and the button reads "Place order and pay".
3. **Given** a paid card order, **When** anyone reads its order page or emails, **Then** they say it was paid online and nothing is due on delivery; they never mention cash.

---

### Edge Cases

- **Payment succeeds but the customer never comes back** (closed the tab, lost connection): the order still becomes Paid, from the payment provider's confirmation, and the confirmation email is sent.
- **The customer comes back to the "paid" address without paying** (or edits the address): the order stays Unpaid. Only the payment provider's confirmation can mark an order as paid.
- **Two tabs, or "Try paying again" twice**: at most one successful payment per order. A second attempt for an order that is already Paid shows that it is paid instead of starting a new payment.
- **Payment confirmed after the order was cancelled** (the window ended, or the customer or staff cancelled it): the order stays cancelled, its payment status becomes Paid, and staff see a "Paid but cancelled: refund needed" warning on the order. Refunds are made by hand in the payment provider's dashboard (automatic refunds are out of scope).
- **A paid order is cancelled** (by the customer while Pending, or by staff): it is cancelled as today. Its payment stays Paid, and staff see the same "refund needed" warning. The customer's cancellation confirmation and email say the store will refund the payment.
- **The payment service is down**: the order is kept as Unpaid within its 30-minute window, and the customer lands on its order page with a clear "online payment isn't available right now" notice offering to try again or pay cash on delivery instead. No payment is started and nothing else about the order changes.
- **The total changes between review and payment** (price, fee): the existing review checks run before the order is saved, so the amount sent to the payment page is always the saved order total.
- **Limits**: an unpaid card order counts towards the 5 open orders and the 10 orders a day, like any Pending order.
- **Staff restore a cancelled card order that isn't paid** (it expired, or its payment was refunded by hand): it becomes a cash-on-delivery order with payment status Unpaid and no payment window, so it is never cancelled again for not being paid online. The confirmation step warns staff that the money will be collected on delivery.
- **Orders from before this feature**: they are cash-on-delivery orders, shown as Unpaid until delivered (see Assumptions).

## Requirements *(mandatory)*

### Functional Requirements

**Choosing how to pay**

- **FR-001**: The review page MUST offer two payment methods, "Pay online by card" and "Cash on delivery", with cash on delivery selected by default. The choice MUST work without JavaScript.
- **FR-002**: For cash on delivery, the review page, its confirmation box, the order and the emails MUST behave exactly as today.
- **FR-003**: For card payment, the cash-on-delivery confirmation box MUST be replaced by a note saying the customer will pay {total} now on a secure page, and the button MUST read "Place order and pay".

**Paying by card**

- **FR-004**: Placing a card order MUST save the order exactly as a cash order is saved today (same checks, stock, slot and limits), with payment method Card and payment status Unpaid, and then take the customer to a card payment page for the saved order total, in the store currency.
- **FR-005**: Card details MUST be entered only on the payment provider's page. The store MUST NOT receive, store or log card numbers or security codes.
- **FR-006**: An order's payment status MUST become Paid or Failed only from a confirmation the store has verified as coming from the payment provider, never from the customer's browser returning to the store.
- **FR-007**: Each order MUST be paid at most once. A payment attempt for an order that is already Paid MUST NOT start.
- **FR-008**: While the store runs in test mode, no real money MUST move, only the provider's test cards MUST be accepted, and the store MUST show a visible "Test mode: no real money is taken" notice wherever card payment is offered (the review page and the order page's "Try paying again"); the provider's own page shows its own test-mode badge. Switching to real payments is out of scope.

**Payment status**

- **FR-009**: Every order MUST have a payment status: Unpaid, Paid or Failed. Card orders start Unpaid; a successful payment makes them Paid; a declined or errored attempt makes them Failed. Cancelling on the payment page leaves them Unpaid.
- **FR-010**: Cash-on-delivery orders MUST be Unpaid until the order is marked Delivered, and Paid from then on (the courier collected the cash). Moving a cash order out of Delivered MUST make it Unpaid again.
- **FR-011**: The store MUST record when an order was paid and the payment provider's reference for the payment.

**Retrying**

- **FR-012**: For a card order that is Unpaid or Failed and still Pending, the customer's order page MUST offer "Try paying again", which starts a new payment attempt for the same order and amount.
- **FR-013**: For the same orders, the customer MUST be able to switch to cash on delivery after a confirmation step. The order then becomes a cash-on-delivery order, its texts follow FR-002, and the cash-on-delivery confirmation email is sent at that moment (a card order that was never paid has not had one).
- **FR-014**: An unpaid card order MUST be held, with its stock and delivery slot, for a payment window of 30 minutes from placement. When the window ends and the order is still not Paid, it MUST be cancelled automatically, returning its stock and freeing its slot, as a store cancellation. The order page MUST show how long is left to pay.
- **FR-015**: "My orders" MUST mark Unpaid and Failed card orders as waiting for payment, with a link to pay.

**Paid orders and cancellations**

- **FR-016**: A paid card order MUST be cancellable in the same cases as today (customer while Pending, staff at any time). Its payment status stays Paid, and the order MUST show staff a "Paid but cancelled: refund needed" warning until staff mark the refund as done. No money is returned automatically.
- **FR-017**: Staff MUST be able to mark a "refund needed" order as refunded by hand, after a confirmation step. The order then shows "Refunded by hand" with the time.
- **FR-017a**: When staff restore a cancelled card order that is not Paid (including one refunded by hand), it MUST become a cash-on-delivery order with payment status Unpaid, no payment deadline and refund state none, and the confirmation step MUST warn staff about this.
- **FR-018**: A customer cancelling a paid order MUST be told, on the confirmation step, the order page and the cancellation email, that the store will refund the payment.

**Texts and emails**

- **FR-019**: For card orders, the order page, "My orders", the confirmation email and every status email MUST show the payment method and say nothing is due on delivery once Paid; they MUST NOT mention cash for a card order.
- **FR-020**: For card orders, the confirmation email (014) MUST be sent when the order becomes Paid, not when it is placed. An unpaid card order that is cancelled at the end of its window gets only the usual cancellation email.
- **FR-021**: Every new text MUST exist in English and Arabic, and amounts MUST use the site's currency formatting.

**Staff**

- **FR-022**: The admin order list and order page MUST show each order's payment method and payment status. The order page MUST also show the paid time and payment reference for card orders, and any refund warning.
- **FR-023**: The admin order list MUST be filterable by payment status (Paid, Unpaid, Failed), together with the existing filters, and the filter MUST work without JavaScript.
- **FR-024**: When staff move an Unpaid or Failed card order to Preparing, Out for delivery or Delivered, the confirmation step MUST warn that the order has not been paid. The change is still allowed.

**Safety and records**

- **FR-025**: Logs about payments MUST carry only order ids, order numbers, payment references and statuses; never card data, names, addresses or emails.
- **FR-026**: Payment confirmations MUST be handled safely when they arrive twice, late or out of order: a Paid order never goes back to Unpaid or Failed because of an older or repeated message.

### Key Entities

- **Order (changed)**: gains a payment status (Unpaid, Paid, Failed), the time it was paid, the payment provider's reference, a payment deadline for unpaid card orders, and a refund state (none, refund needed, refunded by hand, with its time). Its payment method can now be Card or Cash on delivery.
- **Order status change (changed)**: can now be made by the store system itself (the automatic cancellation of an unpaid card order), shown to customers as "Cancelled because the payment wasn't completed in time" and to staff as "Cancelled automatically: not paid in time".
- **Payment attempt**: one try at paying a card order: which order, when it started, its outcome (succeeded, failed, cancelled, still open) and the provider's reference. An order can have several attempts but at most one that succeeded.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A customer can choose card payment, pay with a test card and see their order as Paid in under 2 minutes from the review page.
- **SC-002**: 100% of orders paid on the payment page end up Paid in the store within 1 minute, even when the customer never returns to the store.
- **SC-003**: No order is ever charged twice, and no order is ever marked Paid without a verified payment confirmation (checked by trying repeated, forged and out-of-order confirmations).
- **SC-004**: After a declined card, a customer can pay successfully, or switch to cash on delivery, in under 1 minute without placing a new order.
- **SC-005**: Unpaid card orders are cancelled, and their stock and slot freed, no later than 5 minutes after their 30-minute payment window ends when the store's hosting runs scheduled jobs every 5 minutes; on hosting without frequent scheduled jobs, no later than the next visit by anyone to checkout, the cart, an order page or the admin orders pages.
- **SC-006**: In both languages, every page and email for a paid card order says nothing is due on delivery, and none mentions cash.
- **SC-007**: Staff can tell an order's payment method and payment status from the order list without opening the order.
- **SC-008**: No real money is taken by any payment while the store is in test mode.

## Assumptions

- **Order first, then payment**: the order is saved (stock and slot taken) when the customer places it, and payment follows. This keeps the existing checkout checks in one place and lets a customer retry without losing the flowers or the slot. The 30-minute window stops unpaid orders from blocking stock for long.
- **One payment provider** with a hosted card payment page and a test mode is used. Which provider is a planning decision; it must support verified server-to-server payment confirmations.
- **Cash on delivery becomes Paid on Delivered**: there is no separate "cash collected" step. If staff move a delivered cash order back, it is Unpaid again.
- **Refunds stay manual** in the provider's dashboard; the store only records that one is needed and that staff did it.
- **No partial payments, tips, split payments or payment-method changes after a card order is Paid.**
- Orders placed before this feature are cash-on-delivery orders; their payment status follows FR-010 from their current status.
- Saved cards, digital wallets (Apple Pay, Google Pay), real money and automatic refunds are out of scope, as are SMS and receipts beyond the existing emails.

# Contract: Pages and Texts

**Feature**: [../spec.md](../spec.md)

Every string below gets a key in both `messages/en.json` and `messages/ar.json`. Amounts go
through `Price` or `formatStorePrice`; times are shown in `STORE_TIME_ZONE`.

## Review page (`/checkout/review`): `place-order-form.tsx`

```text
How would you like to pay?                          (checkout.payment.methodLegend)
( ) Pay online by card                              (checkout.payment.card)
    Pay {total} now on a secure payment page.       (checkout.payment.cardNote)
    [Test mode] No real money is taken. Use a       (checkout.payment.testModeNotice)
    test card.
(•) Cash on delivery                                (checkout.payment.cashOnDelivery, existing)
    You pay / The recipient pays {total} in cash…   (existing buyerPays / recipientPays)
    [ ] I understand …                              (existing codConfirmed, cash only)

[ Place order ]          shown for cash             (existing)
[ Place order and pay ]  shown for card             (checkout.placeOrderAndPay)
```

- Native radios named `paymentMethod`. The panels and button labels switch with CSS `:has()`
  (research R14). Keyboard and screen-reader order follows the visual order.
- When card is chosen, the card panel says nothing about paying on delivery (FR-003, FR-019), and
  for a gift recipient it adds "The recipient pays nothing on delivery."
  (`checkout.payment.recipientPaysNothing`).

## Customer order page (`/orders/{n}`)

- A **Payment** section (`orders.payment.*`) with:
  - the method: "Card" or "Cash on delivery";
  - a status badge: "Paid", "Waiting for payment" (Unpaid) or "Payment failed";
  - one line of text:
    - paid card: "Paid online on {date}. Nothing to pay on delivery.";
    - unpaid or failed card: "Pay within {minutes} minutes (by {time}) or the order will be
      cancelled." (FR-014). The time is computed on the server; no live countdown, no JavaScript;
    - cash: the existing buyer or recipient cash sentence.
- A failed attempt adds a reason from a short list keyed by decline code: `card_declined`,
  `insufficient_funds`, `expired_card`, `incorrect_cvc`, `processing_error`, or `generic` for
  anything else.
- Unpaid or failed card orders that are still Pending and before their deadline show:
  - **Try paying again**: a POST form;
  - **Pay cash on delivery instead**: a two-step form whose confirm text shows the cash amount and
    who pays.
- The cancel confirmation for a paid order adds "We'll refund your card payment. Refunds are made
  by hand and can take a few days." (FR-018).
- An order cancelled by `SYSTEM` shows "Cancelled because the payment wasn't completed in time."
- The `?payment=` notices are listed in [payments.md](./payments.md).

## My orders (`/orders`)

- Every row shows the payment method and a payment status badge (FR-019).
- Unpaid or failed card orders that are still Pending also show a **Pay now** link to the order
  page (FR-015).

## Emails (014 templates)

- **Confirmation, card order**: the payment note is "Paid online by card. Nothing to pay on
  delivery." (`emails.orderConfirmation.paidOnline`), sent when the order becomes Paid.
- **Confirmation, cash order**: unchanged (sent at placement, or when the customer switches to
  cash).
- **Status emails**: card orders get a payment line, "Payment: Paid online" or "Payment: not
  received". They never mention cash for a card order.
- **Customer cancel of a paid order**: adds `emails.orderStatus.refundNote`.

## Admin

- **Order list**: a "Payment" column with the method and a status badge, plus a "Refund needed"
  badge. The filter form gets "Payment: Any | Paid | Unpaid | Failed" (`payment=` GET parameter).
- **Order page**: a payment panel with:
  - the method, status, paid time and reference (`pi_…`, copyable text);
  - the deadline while unpaid;
  - an attempts table (started, outcome, decline code);
  - an amount-mismatch warning, if any;
  - the "Paid but cancelled: refund needed" alert with a **Mark as refunded** two-step form;
  - after that, "Refunded by hand on {date}".
- **Status confirmation**:
  - "This order hasn't been paid online yet." (`admin.orders.statusForm.unpaidCardWarning`) when
    moving an unpaid or failed card order to Preparing, Out for delivery or Delivered;
  - "This order wasn't paid online. Restoring it makes it a cash-on-delivery order, and the
    courier collects {total}." (`restoreAsCashWarning`), when restoring a cancelled card order
    that isn't Paid, including one refunded by hand (FR-017a).
- **History**: `SYSTEM` rows read "Cancelled automatically: not paid in time".
- **Overview**: a "Refunds needed: N" line linking to the list filtered by the refund badge
  (`payment=paid&status=CANCELLED`).

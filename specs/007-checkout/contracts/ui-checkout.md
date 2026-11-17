# Contract: Checkout UI, Components and Messages

Phone layout first. Logical utilities only. Every string comes from `messages/{en,ar}.json`.
Components are built from `src/components/ui/` and theme tokens, with Lucide icons at
`strokeWidth={1.25}`. Each new component gets a sample on `/style-guide`.

## Components

| Component | File | Kind | Contract |
|-----------|------|------|----------|
| `CheckoutSteps` | `src/components/checkout/checkout-steps.tsx` | Server | Two steps, "Details" → "Review", as an ordered list with `aria-current="step"` |
| `CheckoutDetailsForm` | `…/checkout-details-form.tsx` | Client | `useActionState(saveCheckoutDetailsAction)`; hidden `locale`. Fields in order: "I'm the recipient" checkbox, recipient name, phone (`type="tel"`, `inputMode="tel"`, `autoComplete="tel"`, `dir="ltr"`), street, area, city, notes (textarea), delivery date, gift message (textarea with a remaining-characters counter, `aria-describedby` on the counter and hint). Each field shows its error under it (`aria-invalid`, `aria-describedby`). After an invalid submit, focus moves to the first invalid field (FR-009). The submit button reads "Continue to summary" and is disabled while pending |
| `DeliveryDateField` | `…/delivery-date-field.tsx` | Client | Server render: native `<input type="date" min max name="deliveryDate">`. After hydration: a button showing the formatted date, opening a Radix Popover with `Calendar` (research R3), plus a hidden `deliveryDate`. A hint below says `checkout.date.hintOpen` (cut-off time formatted for the locale) or `checkout.date.hintClosed` (FR-011a). Unavailable days are `aria-disabled`, and the popover traps focus and closes on Escape |
| `Calendar` | `src/components/ui/calendar.tsx` | Client | shadcn-style wrapper over react-day-picker 10.0.2, themed with tokens, `dir` and locale from props, Western digits, navigation chevrons with `rtl:-scale-x-100`, labels passed in as props |
| `GiftMessageField` | `…/gift-message-field.tsx` | Client | Textarea `dir="auto"` + counter "N characters left", always visible; a separate `aria-live="polite"` region is updated only when within 20 of the limit, counted in code points (research R8) |
| `CheckoutCartList` | `…/checkout-cart-list.tsx` | Server | Compact lines (photo, name, quantity × price, line total) and the total. Used on `/checkout` and in `OrderSummary` |
| `OrderSummary` | `…/order-summary.tsx` | Server | Sections, each with a heading: Products (`CheckoutCartList`), Deliver to (name, phone `dir="ltr"`, address lines, notes), Delivery date (long format, store calendar date), Gift message (`dir="auto"`, `whitespace-pre-line`, or `checkout.summary.noGiftMessage`), Payment ("Cash on delivery" + explanation). An "Edit details" link goes to `/checkout` |
| `PlaceOrderForm` | `…/place-order-form.tsx` | Client | `useActionState(placeOrderAction)`; hidden `locale`, `checkoutKey`, `reviewedLines`. Required checkbox `codConfirmed`, unticked, labelled `checkout.confirm.recipientPays` or `.buyerPays` with the formatted total (FR-015a). "Place order" button, pending state, disabled while pending. Errors appear in an `Alert` above the button with `role="alert"`, and `cartChanged` lists the product names per group |
| `CheckoutEmpty` | `…/checkout-empty.tsx` | Server | `checkout.empty.*` with a link to the shop |
| `OrderLimitNotice` | `…/order-limit-notice.tsx` | Server | `Alert` with `checkout.limits.pending` or `.daily`, with links to `/orders` and `/contact` |
| `OrderConfirmation` | `src/components/orders/order-confirmation.tsx` | Server | Heading "Thank you, your order is placed" (shown only when reached by redirect, via `?placed=1`; otherwise "Order {number}"). Shows the order number (grouped, `dir="ltr"`), status badge, delivery date, recipient, address, gift message, products (snapshot names in the current language), the total and the cash-on-delivery explanation, and a link to the shop and to "My orders" (FR-023) |
| `CartCountReset` | `src/components/orders/cart-count-reset.tsx` | Client | On mount: `useCart().setTotalQuantity(0)` when `placed` is true (research R10) |
| `OrderList` | `src/components/orders/order-list.tsx` | Server | One card per order: number, placed date, delivery date, total, `OrderStatusBadge`; the whole card is a link to `/orders/{number}`, newest first. No action buttons (FR-024a) |
| `OrdersEmpty` | `…/orders-empty.tsx` | Server | `orders.empty.*` with a link to the shop |
| `OrderStatusBadge` | `…/order-status-badge.tsx` | Server | `orders.status.{pending,delivered,cancelled}`; text with an icon, never color alone |
| `CartSummary` (changed) | `src/components/cart/cart-summary.tsx` | Server | Adds a full-width `Button asChild` → `Link href="/checkout"` labelled `cart.summary.checkout`, with `PendingLinkIndicator` |
| `AccountMenu`, phone menu account section (changed) | `src/components/layout/account-menu.tsx`, `header-account.tsx` | Client | Add a "My orders" link (`accountMenu.orders`, `role="menuitem"` in the desktop menu) before "Log out" |

Every link to `/checkout`, `/checkout/review`, `/orders` or `/orders/{number}` (Edit details,
order cards, My orders links, alert and notice links) includes `PendingLinkIndicator`, because
these pages have no `loading.tsx` (research R11, constitution III).

`OrderConfirmation` takes `?placed=1` only for the heading and the count reset. It is set by the
redirect after placement and is harmless when reused.

## Message keys (both files; camelCase; ICU)

```text
checkout.title, checkout.description, checkout.reviewTitle, checkout.reviewDescription
checkout.steps.{label, details, review}
checkout.recipient.{heading, isBuyer, name, phone, phoneHint}
checkout.address.{heading, street, area, city, notes, notesHint}
checkout.date.{label, choose, hintOpen ({time}), hintClosed ({time}), calendarLabel, previousMonth, nextMonth, unavailable}
checkout.gift.{label, hint, remaining ({count, plural})}
checkout.submit, checkout.submitting
checkout.summary.{heading, products, deliverTo, deliveryDate, giftMessage, noGiftMessage, payment, cashOnDelivery, editDetails}
checkout.payment.{recipientPays ({total}), buyerPays ({total})}
checkout.confirm.{recipientPays ({total}), buyerPays ({total}), required}
checkout.placeOrder, checkout.placing
checkout.empty.{title, message, shopLink}
checkout.limits.{pending ({max}), daily ({max}), ordersLink, contactLink}
checkout.errors.{required, tooLong ({max}), singleLine, invalidPhone, invalidDate, dateOutOfRange ({earliest}, {latest}), cartEmpty, confirmationRequired, deliveryDateUnavailable, pendingLimit, dailyLimit, unexpected}
checkout.changed.{title, removed ({names}), added ({names}), quantityChanged ({names}), priceChanged ({names}), reviewAgain}
orders.title, orders.description, orders.placedOn ({date}), orders.deliveryOn ({date}), orders.total
orders.empty.{title, message, shopLink}
orders.status.{pending, delivered, cancelled}
orders.confirmation.{placedTitle, title ({number}), number, status, payment, backToShop, myOrders}
orders.line.{quantity ({count})}
accountMenu.orders
auth.login.reasons.{checkout, orders}
cart.summary.checkout
```

Names in `checkout.changed.*` are joined with `Intl.ListFormat` for the locale (through next-intl's
`format.list`). Dates use `format.dateTime(…, { dateStyle: "full", timeZone: "UTC" })` on the
stored calendar date, so the displayed day never shifts. The cut-off time uses `format.dateTime`
with `{ hour: "numeric", minute: "2-digit" }`.

## Accessibility checks (axe, both locales)

`/checkout` (form, errors shown, date picker open), `/checkout/review`, `/orders`,
`/orders/{number}`, and the account menu with "My orders". No serious or critical violations
(SC-006).

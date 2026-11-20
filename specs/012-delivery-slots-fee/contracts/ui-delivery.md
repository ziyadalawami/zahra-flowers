# Contract: Delivery UI Components

**Feature**: `012-delivery-slots-fee`. Every string comes from `messages/{en,ar}.json`; every
layout uses logical utilities; every component is checked on `/en/style-guide` and
`/ar/style-guide` and by axe in both locales.

## `DeliverySlotField` (new, client, `src/components/checkout/delivery-slot-field.tsx`)

- `<fieldset>` with `<legend>` "Delivery time", three native `<input type="radio"
  name="deliverySlot">` cards in slot order, stacked on phones, three columns from `sm`.
- Each card: slot name (`delivery.slots.morning`), time range (`delivery.timeRange` with times
  formatted by `formatSlotTime`, Western digits), and for an unavailable slot the reason text
  ("Fully booked", "Not available", "Too late for today") with the radio `disabled`. The reason is
  part of the label, so screen readers read it (not color alone).
- Props: `field` (id, error, default value), `slots` (key, start, end), `availability`
  (date → key → `SlotStatus`), and the current date from `DeliveryDateField` (lifted into the
  details form state once hydrated).
- After hydration, a date change updates the cards; a checked slot that becomes unavailable is
  unchecked and `aria-live="polite"` announces `checkout.slot.cleared`.
- Before hydration (no JS): statuses for the default date, plus the hint "Availability is checked
  when you continue".
- Field error under the legend, linked with `aria-describedby`; focus moves there when it is the
  first invalid field (007 FR-009).

## `DeliveryDateField` (changed)

- The calendar's `disabled` matcher adds dates whose `dayStatus` isn't `available`; `full` dates
  get a `modifiers.full` class and an accessible label suffix "Fully booked".
- The hint is replaced (FR-003b): when today is open, "For today, order by {time} for morning,
  {time} for afternoon …" (one ICU list per open slot); when none is, "Same-day delivery has
  closed for today."

## `DeliveryCharges` (new, server, `src/components/checkout/delivery-charges.tsx`)

- A `<dl>` with Subtotal, Delivery fee (or "Free delivery") and Total, all through `Price`.
- Used by `CartSummary` (replacing its single Total row), `OrderSummary` (review page), the order
  confirmation and order page, and the admin order detail. Takes `{ subtotalMinor,
  deliveryFeeMinor, totalMinor }` from `orderTotals` or from the stored order.

## `DeliverySlotText` (new, server/shared, `src/components/orders/delivery-slot-text.tsx`)

- Renders "Afternoon, 12:00 PM – 4:00 PM" from a key and stored minutes, or nothing for an order
  without a slot. Used next to the date in `OrderSummary`, `OrderConfirmation`, `OrderList`,
  `AdminOrderDetail` and `AdminOrderTable`.

## Admin Delivery page (`src/app/[locale]/admin/delivery/page.tsx`)

- `AdminPageHeader` "Delivery".
- `DeliverySettingsForm` (client, `src/components/admin/delivery-settings-form.tsx`): one card
  per slot with "Starts" and "Ends" selects (half-hour options, labels formatted per locale),
  "Orders per day" number input, "Offered" checkbox; then a "Delivery fee" input with the
  currency shown through the formatter's parts; hidden `version` and `locale`; `SubmitButton`
  with a pending state. Field errors next to each field; a stale-save error at the top.
  Remounted with `key={state.nonce}`.
- `DeliveryBookingsTable` (server, `src/components/admin/delivery-bookings-table.tsx`): a `<table>`
  with a caption, one row per day for the next 7 days (formatted dates), one column per slot,
  cells "{booked} / {capacity}" plus a "Full" badge or "Off" text. Scrolls inside its own box on
  phones.

## Admin order list (changed)

- `OrderListFilters`: + native date input "Delivery date" and select "Time slot" (Any, Morning,
  Afternoon, Evening, No slot).
- `AdminOrderTable`: the Delivery cell shows date and `DeliverySlotText`.

## Order status form (changed)

- In the confirm step, when the review returned `slotOverCapacity`, an `Alert variant="warning"`:
  "This slot already has {booked} of {capacity} orders for that day. Restoring the order puts it
  over capacity."

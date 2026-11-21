# Contract: UI for Status Tracking and Cancellation

**Feature**: [../spec.md](../spec.md) | **Research**: R6, R9, R10, R11

All text comes from `messages/en.json` and `messages/ar.json` (same keys). Logical classes only; theme tokens only; Lucide icons at `strokeWidth={1.25}`.

## Message keys (new or changed)

| Key | English |
|-----|---------|
| `orders.status.preparing` | Preparing |
| `orders.status.outForDelivery` | Out for delivery |
| `admin.orders.status.preparing`, `admin.orders.status.outForDelivery` | Same as above |
| `orders.timeline.heading` | Order progress |
| `orders.timeline.placed` | Placed |
| `orders.timeline.preparing` | Preparing |
| `orders.timeline.outForDelivery` | Out for delivery |
| `orders.timeline.delivered` | Delivered |
| `orders.timeline.cancelled` | Cancelled |
| `orders.timeline.stateDone` / `stateCurrent` / `stateUpcoming` | Done / Current step / Not yet (visually hidden) |
| `orders.timeline.cancelledByYou` / `cancelledByStore` | Cancelled by you / Cancelled by the store |
| `orders.cancel.button` | Cancel order |
| `orders.cancel.confirmTitle` | Cancel this order? |
| `orders.cancel.confirmBody` | Order {number}, for delivery on {date}{slot, select, none {} other {, {slot}}}, will be cancelled. You can't restore it yourself afterwards. |
| `orders.cancel.confirm` | Yes, cancel order |
| `orders.cancel.keep` | Keep order |
| `orders.cancel.pending` | Cancelling… |
| `orders.cancel.error` | Something went wrong and your order wasn't cancelled. Please try again. |
| `orders.cancel.tooLatePreparing` | We're already preparing this order, so it can no longer be cancelled online. |
| `orders.cancel.tooLateOnTheWay` | This order is on its way, so it can no longer be cancelled online. |
| `orders.cancel.contactLink` | Contact us |
| `orders.notice.cancelled` | Your order has been cancelled. |
| `orders.notice.alreadyCancelled` | This order is already cancelled. |
| `orders.notice.notCancellable` | This order can no longer be cancelled online: it's now {status}. Please contact us. |
| `admin.orders.history.customer` | Customer |
| `admin.orders.confirm.stockNoRestock` | This order is {from}: its items will not go back to stock. |

`admin.orders.confirm.stockDeliveredNoRestock` is removed (replaced by `stockNoRestock`). The checkout limit text keeps its key. Its Arabic copy must not say "pending" only.

## `OrderStatusBadge` (changed)

| Status | Icon | Border/text tokens |
|--------|------|--------------------|
| Pending | `Clock` | `border-warning/40 text-foreground` (as today) |
| Preparing | `Scissors` | `border-accent/50 text-foreground` |
| Out for delivery | `Truck` | `border-leaf/50 text-foreground` |
| Delivered | `CircleCheck` | as today |
| Cancelled | `CircleX` | as today |

Icon plus word, never color alone. `data-status` carries the enum value (tests use it).

## `OrderTimeline` (new, Server Component)

`src/components/orders/order-timeline.tsx`, props `{ timeline: OrderTimelineView }` where times are already formatted strings (`localize-order.ts` formats them with `formatPlacedDate`, store time zone, Western digits).

```text
<section aria-labelledby="timeline-heading">
  <h2 id="timeline-heading">Order progress</h2>
  <ol data-slot="order-timeline">
    <li data-state="done|current|upcoming" aria-current="step"(current only)>
      [icon: Check (done) | filled dot with ring (current) | outline dot (upcoming)]
      <span>Placed</span> <span class="sr-only">Done</span>
      <time dateTime="ISO">21 Nov 2026, 10:42</time>   (omitted when null)
    </li>
    …
    (cancelled orders only) <li data-state="cancelled"> CircleX · Cancelled · time · Cancelled by you </li>
  </ol>
</section>
```

- Phone: vertical list with the connector line on the start edge (`border-s`, `ps-`).
- `md` and up: horizontal row (`md:flex-row`), with steps running in the reading direction, so right to left in Arabic.
- Done connectors use `bg-primary`; upcoming ones use `bg-border`. Current gets `ring-2 ring-primary/30`.
- Cancelled orders show only the reached steps, then the cancelled row in `text-muted-foreground`. No upcoming steps.

## `CancelOrderForm` (new, client component)

`src/components/orders/cancel-order-form.tsx`, `useActionState(cancelOrderAction, INITIAL)`, `key={state.nonce}`. Hidden `locale`, `orderNumber`.

- **idle / error**: `Button variant="outline"` "Cancel order" (`name="intent" value="review"`). On `error`, a destructive `Alert` with `orders.cancel.error` sits above it.
- **confirm**: a `Card` with `role="group"` and `aria-labelledby` on its title, which receives focus on mount. It shows the title and body (order number, date, slot) and two buttons: `Button variant="destructive"` "Yes, cancel order" (`intent=confirm`, pending label "Cancelling…") and `Button variant="outline"` "Keep order" (`intent=keep`).
- Buttons are full width on phones and inline from `sm`. Every button is reachable by keyboard and shows a pending state.

Without JavaScript, each button is a normal form post. The `confirm` answer re-renders the page with the panel, and confirming redirects.

## Order page notices

The `Alert` at the top of the order page is driven by `?notice=` ([routes-and-actions.md](./routes-and-actions.md)): success variant for `cancelled`, default for `alreadyCancelled`, warning for `notCancellable`.

## Admin

- `OrderStatusForm`: the `<select>` lists the five statuses in progress order. The confirmation shows `stockNoRestock` when given.
- `OrderListFilters`: the five statuses plus "All".
- `AdminOrderDetail` history: "Customer" for customer rows.

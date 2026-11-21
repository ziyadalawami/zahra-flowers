# Contract: Routes and Server Actions

**Feature**: [../spec.md](../spec.md) | **Data model**: [../data-model.md](../data-model.md)

No new routes. One new Server Action, and changes to one existing action and three existing pages.

## `/[locale]/orders/{orderNumber}` (changed)

Still dynamic, `noindex`, no `loading.tsx`. Someone else's order, an unknown number and no session all 404 alike (007).

**New reads**: the order's status changes (`fromStatus`, `toStatus`, `changedAt`, `actor`, oldest first) are added to the owner read. `buildOrderTimeline` turns them into the view.

**Query string** (any other value is ignored):

| Param | Values | Shows |
|-------|--------|-------|
| `placed` | `1` | Existing "order placed" message (007). |
| `notice` | `cancelled` | Success `Alert`: "Your order has been cancelled." |
| | `alreadyCancelled` | Info `Alert`: "This order is already cancelled." |
| | `notCancellable` | Warning `Alert`: "This order can no longer be cancelled online: it's now {status}. Please contact us." |

**Page body additions**, in order:
1. The status timeline, under the heading and badge.
2. While Pending: `CancelOrderForm`.
3. While Preparing or Out for delivery: the "can no longer be cancelled online" note with a contact link.

## `cancelOrderAction` (new)

File: `src/app/[locale]/orders/[orderNumber]/actions.ts`. Passed straight to `useActionState` (no `.bind()`).

**Form fields**:

| Field | Rule |
|-------|------|
| `locale` | `parseActionLocale`; invalid → `error`. |
| `orderNumber` | `parseOrderNumberParam`; invalid → redirect to `/orders` (the list). |
| `intent` | `review` (default for anything else) \| `confirm` \| `keep`. |

**Steps**:
1. `keep` → return `{ status: "idle" }` (no reads).
2. No session → `redirect` to `/login?next=/orders/{n}&reason=orders`.
3. `review` → read the order for the owner:
   - not theirs or unknown → `redirect` to `/orders/{n}` (404s);
   - Cancelled → `redirect` to `?notice=alreadyCancelled`;
   - not Pending → `redirect` to `?notice=notCancellable`;
   - else return `{ status: "confirm", data: { orderNumber, deliveryDate, slot } }` (already-formatted strings).
4. `confirm` → `cancelOrderByCustomer({ userId: session.user.id, orderNumber })`:
   - `cancelled` → `updateTag("popularity")`; `revalidateCatalog()` if `restocked` is non-empty; log; `redirect` to `?notice=cancelled`;
   - `alreadyCancelled` → `redirect` to `?notice=alreadyCancelled`;
   - `notCancellable` → log `order cancel refused` with the current status; `redirect` to `?notice=notCancellable`;
   - `notFound` → `redirect` to `/orders/{n}`.
5. Unexpected error → log `unexpected error` (`reason: cancelOrder:<describeError>`); return `{ status: "error" }` (translated "Something went wrong. Please try again.").

`redirect` is next-intl's (`@/i18n/navigation`) with the action's locale, called outside `try/catch`.

**State type**: `CancelOrderState = { status: "idle" | "confirm" | "error"; nonce?: string; data?: { orderNumber: string; deliveryDate: string; slot: string | null } }`, stamped with a nonce so the form remounts per answer (as `withNonce`).

**Logs** (`logCheckoutEvent`, ids only): `order cancelled by customer` {userId, orderId, orderNumber}, `stock released` {userId, orderId, productIds}, `order cancel refused` {userId, orderNumber, reason: current status}.

## `changeOrderStatusAction` (changed, admin)

- `newStatus` and `expectedStatus` accept all five statuses.
- `stockNote` values: `stockRelease` | `stockTake` | `stockNoRestock` (replaces `stockDeliveredNoRestock`; shown for Preparing, Out for delivery or Delivered → Cancelled, with `fromStatus` in `data`).
- A stale result can now be caused by the customer's cancellation. The existing stale message, which shows the current status, covers it.
- The store call passes `actor: "STAFF"`.

## `/[locale]/admin/orders` (changed)

`status` query param accepts `PENDING`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED`; anything else is ignored (as today).

## `/[locale]/admin/orders/{orderNumber}` (changed)

History rows show "{admin name}" for `STAFF` (or the existing deleted-account label) and "Customer" for `CUSTOMER`.

## `/[locale]/checkout` (behaviour change only)

The limit notice appears when the customer has 5 orders in Pending, Preparing or Out for delivery combined (refusal reason stays `pendingLimit`).

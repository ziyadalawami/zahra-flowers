# Research: Order Status Tracking and Cancellation

**Feature**: [spec.md](./spec.md) | **Plan**: [plan.md](./plan.md) | **Date**: 2026-11-21

The spec's four open points were settled with the owner (spec Clarifications). Technical Context has no `NEEDS CLARIFICATION`; the items below record the design choices and why.

## R1. Adding the two statuses to the existing enum

**Decision**: Extend the PostgreSQL enum `order_status` in place with `ALTER TYPE order_status ADD VALUE 'PREPARING' BEFORE 'DELIVERED'` and `ADD VALUE 'OUT_FOR_DELIVERY' BEFORE 'DELIVERED'`. Prisma's `OrderStatus` lists them in the same order. No data changes: existing orders keep their status.

**Rationale**: The enum is already the status type for `orders.status`, `order_status_changes.from_status` and `to_status`. PostgreSQL 17 allows `ADD VALUE` inside the migration transaction as long as the new value isn't used in the same transaction, and this migration doesn't use it. `BEFORE 'DELIVERED'` keeps the enum's sort order equal to the progress order, which keeps `ORDER BY status` meaningful in psql.

**Alternatives considered**:
- A status lookup table: more flexible, but every status has fixed code behaviour (stock, cancel, timeline), so a table adds joins without letting staff add statuses safely.
- A text column with a CHECK: loses the Prisma enum type in TypeScript.

## R2. Recording who made a status change

**Decision**: Add `order_status_changes.actor`, a new enum `status_change_actor` (`STAFF`, `CUSTOMER`), NOT NULL. The migration adds it with `DEFAULT 'STAFF'` (every existing row was made by an admin through 008), then drops the default so every new row states its actor. `changed_by_id` keeps the user who made it: the admin for staff changes, the customer for their own cancellation.

**Rationale**: The customer timeline needs "Cancelled by you" or "by the store", and the admin history needs "Customer". Inferring it from `changed_by_id = orders.user_id` fails for an admin cancelling their own order from the panel (spec Edge Cases: from the storefront it counts as a customer cancellation, from the panel as staff), and after a later account deletion sets `changed_by_id` to null.

**Alternatives considered**: a boolean `by_customer`. Fine today, but an enum leaves room for a later actor (for example an automatic expiry) without a second column (constitution V).

## R3. One shared, pure status module

**Decision**: Move the order-wide status rules out of `src/lib/admin/order-status-rules.ts` into a new pure module `src/lib/checkout/order-status.ts`:
- `ORDER_STATUSES` (five, progress order), `OrderStatusValue`, `orderStatusKey` (now camelCase, so `OUT_FOR_DELIVERY` maps to the message key `outForDelivery`, not `out_for_delivery`);
- `OPEN_ORDER_STATUSES` (Pending, Preparing, Out for delivery);
- `TIMELINE_STEPS` (Pending, Preparing, Out for delivery, Delivered);
- `stockEffect`, `stockHeldAfter`, the new `cancelStockNote`;
- `canCustomerCancel(status)` (Pending only);
- `buildOrderTimeline` (R5).

`order-status-rules.ts` keeps what is admin-only (`canChangeStatus`, the input and list query schemas, `ORDERS_PER_PAGE`, `slotOverflowOnRestore`) and imports the rest. `localize-order.ts` drops its own copy of `OrderStatusValue`. Callers import from the new module directly; there are no re-exports.

**Rationale**: Customer pages and actions now need the same rules as the admin panel. Importing customer code from `src/lib/admin/` would blur the boundary that 008 set up, and two copies of the status list (today `localize-order.ts` already has its own) drift.

**Stock rule check**: the existing `stockEffect` already does what the clarification asks, with no change to its logic: only `PENDING → CANCELLED` releases (when `stockHeld`); any other `→ CANCELLED` leaves `stockHeld` true; `CANCELLED → anything` takes again only when `stockHeld` is false; moves among the four open/delivered statuses do nothing. The unit tests are extended to every pair of the five statuses to prove it.

## R4. The guarded status change, shared by staff and customers

**Decision**: Extract the body of `changeOrderStatus` (guarded `updateMany` on the expected status, stock move, `stock_held` update, change record) into `applyStatusChange(tx, { orderId, from, to, actor, changedById })` in a new server-only module `src/lib/checkout/order-status-store.ts`. The admin store calls it with `actor: "STAFF"`. The new `cancelOrderByCustomer({ userId, orderNumber })` calls it inside its own transaction with `from: "PENDING"`, `to: "CANCELLED"`, `actor: "CUSTOMER"`, after scoping the order to the user:

1. `updateMany({ where: { orderNumber, userId, status: "PENDING" }, data: { status: "CANCELLED" } })`.
2. Count 1: release stock (always `release` when `stockHeld`), set `stock_held = false`, record the change. Result `cancelled`.
3. Count 0: read the order by number and user. None: `notFound`. `CANCELLED`: `alreadyCancelled`. Other: `notCancellable` with the current status.

**Rationale**: The status `WHERE` makes the update the lock and the check at once. Under READ COMMITTED, if staff and the customer update the same row at the same moment, the second update waits for the first to commit, re-checks its `WHERE` against the new row, and matches nothing (count 0). So exactly one change happens (SC-002, spec Edge Cases), with no extra `FOR UPDATE`. Lock order is order row, then product rows (in id order, inside `releaseStock`), the same as the admin path. `placeOrder` never locks an existing order row, so no new deadlock cycle appears.

**Alternatives considered**:
- `SELECT … FOR UPDATE` on the order first, then check the status in code: one more round trip for the same guarantee.
- Calling the admin `changeOrderStatus` from the customer action: it takes an `adminId` and lives in `src/lib/admin/`; the customer path also needs the `userId` scope in the same `WHERE`.

## R5. Building the timeline from recorded changes

**Decision**: `buildOrderTimeline({ placedAt, status, changes })` is pure. `changes` are the order's status changes (oldest first: `fromStatus`, `toStatus`, `changedAt`, `actor`). It returns:

- `steps`: the four `TIMELINE_STEPS`, each `{ status, state: "done" | "current" | "upcoming", at: Date | null }`.
- `cancelled`: `null`, or `{ at: Date | null, by: "customer" | "store" | null }`.

Rules (spec FR-006–FR-009):
- The **reached step** is the current status. For a cancelled order it is the `fromStatus` of the latest change into `CANCELLED`, or `PENDING` when no such change was recorded.
- Steps before the reached step are `done`. The reached step is `current`, or `done` when the order is cancelled. Later steps are `upcoming`, and for a cancelled order they are left out.
- A step's time is the `changedAt` of the latest change into that status. For `PENDING` it falls back to `placedAt`. With no recorded change into that status, the time is `null` (a skipped step, or an order changed outside the panel before 008).
- `cancelled.by` comes from the actor of the latest change into `CANCELLED` (`CUSTOMER` is "customer", `STAFF` is "store"), and it is `null` when no change was recorded. The page then shows "Cancelled" with neither a time nor a "by" line, so nothing is invented.

**Rationale**: The change table already holds every staff change since 008, so no new timeline table is needed. Keeping the rule pure makes the odd cases (backward moves, skipped steps, missing history) unit-testable. Times can be out of order after a backward move (an earlier step re-entered later). That is truthful, and the spec asks for the latest entry.

**Alternatives considered**:
- Storing a timestamp column per status on `orders` (`preparing_at`, …): duplicates the change table and needs a rule for backward moves anyway.
- Listing every change to customers: the spec keeps the customer view to four steps. Staff see the full list (FR-011).

## R6. The customer cancel flow (no JavaScript first)

**Decision**: The order page shows a `CancelOrderForm` (client component, `useActionState` with `cancelOrderAction` passed directly, no `.bind()`). It uses the two-post pattern of the saved-address delete (009):
- **First step**: a "Cancel order" button posts `intent=review`. The action checks the session and that the order is the user's and still Pending, and returns `confirm`. The form then shows the confirmation panel (order number, delivery date and slot, "can't be undone by you") with "Yes, cancel order" (`intent=confirm`) and "Keep order" (`intent=keep`, back to idle). Nothing is written.
- **Confirm**: calls `cancelOrderByCustomer`, then **redirects** to `/orders/{number}?notice=cancelled|alreadyCancelled|notCancellable`. The page renders the fresh timeline and the notice.
- **Errors**:
  - No session: redirect to `/login?next=/orders/{number}&reason=orders`.
  - Not the user's order or unknown: redirect to `/orders/{number}`, which 404s like any unknown number (FR-015).
  - Unexpected error: return `error` with a translated "try again" message.

Hidden fields are `locale` and `orderNumber` only. The user comes from the session, and the expected status is always `PENDING`.

**Rationale**: A redirect after confirming gives a fully re-rendered page (badge, timeline, notice, no cancel form) with or without JavaScript, and makes a refresh harmless (it doesn't re-post). The review step also re-checks the status, so a stale tab finds out before confirming, and confirm checks again in the transaction.

**Framework check (T001)**: the Next 16 docs (`01-getting-started/07-mutating-data.md`, `09-revalidating.md`) match how `checkout/actions.ts` already works: `redirect` throws a control-flow exception, so it goes outside `try/catch`, and `updateTag` (Server Actions only) is called before it.

**Alternatives considered**:
- A Radix `AlertDialog`: it needs JavaScript and would need a no-JS fallback anyway. The inline two-step panel works everywhere and matches the admin and address flows.
- Returning state plus `refresh()` instead of redirecting: the stale "Pending" page body would flash until the refresh lands, and the no-JS path needs a full render anyway.

## R7. After a cancellation: caches and side effects

**Decision**: After a successful customer cancel, the action:
- calls `updateTag("popularity")` (a cancelled order stops counting, 010 R8);
- calls `revalidateCatalog()` when a product came back in stock (`releaseStock` returns `restocked`, 011 R10);
- logs `order cancelled by customer` (and `stock released` with product ids) through `logCheckoutEvent`.

Slot bookings need nothing: they are counted live from non-cancelled orders and never cached (012). The cart count is unaffected. `revalidateCatalog` stays in `src/lib/admin/revalidate-catalog.ts`; the checkout actions already import it from there.

**Rationale**: The admin status change already does these steps. The customer path needs the same effects, or "most popular" and "Out of stock" labels would lag by up to an hour.

## R8. Open-orders limit

**Decision**: Both checks that count orders toward the limit (`readOrderLimits` and inside `placeOrder`, `order-store.ts`) count `status in OPEN_ORDER_STATUSES` instead of `status = PENDING`. `MAX_PENDING_ORDERS` is renamed `MAX_OPEN_ORDERS` and `pendingCount` becomes `openCount`. The refusal reason `pendingLimit` and the message key `checkout.limit.pending` keep their names. The English text already says "orders waiting for delivery", which fits; the Arabic text is checked and adjusted if it says "pending".

**Rationale**: This is the clarification. Keeping the reason and message key names avoids churn in tests and translations for no user-visible gain.

## R9. Customer-facing messages for non-cancellable orders

**Decision**: In place of the cancel form, the order page shows a short muted note:
- **Preparing**: "We're already preparing this order, so it can no longer be cancelled online. Please contact us."
- **Out for delivery**: "This order is on its way, so it can no longer be cancelled online. Please contact us."

Both link to `/contact`. Delivered and Cancelled orders show nothing. `?notice=notCancellable` shows an `Alert` naming the current status.

**Rationale**: FR-017 and the "actionable errors" rule: the customer learns why and what to do. Linking to the existing contact page needs no new feature.

## R10. Timeline presentation

**Decision**: `OrderTimeline` is a Server Component that renders an `<ol>` of the four steps:
- **Layout**: vertical on phones (the line runs down the start edge) and horizontal from `md` up. It uses logical classes, so in Arabic the steps run right to left.
- **States**: done steps carry a check icon, the current step carries `aria-current="step"` and a stronger ring, and upcoming steps are muted outline circles. The state is also in visually hidden text ("Done", "Current step", "Not yet"), so color is never the only cue.
- **Times**: formatted with `getFormatter` in `STORE_TIME_ZONE` with Western digits, as `formatPlacedDate` already does.
- **Cancelled orders**: a `CircleX` row after the reached steps: "Cancelled · {time} · Cancelled by you / by the store".

`OrderStatusBadge` gains Preparing (`Scissors` icon, accent border) and Out for delivery (`Truck` icon, leaf border), in theme tokens only.

**Rationale**: Mobile-first (constitution III), works without JavaScript, and is accessible: `aria-current="step"` is the standard marker for a progress tracker.

## R11. Admin changes

**Decision**:
- **Status form**: offers the five statuses in `ORDER_STATUSES` order.
- **Confirmation note**: `stockDeliveredNoRestock` becomes `stockNoRestock` with the status name as a parameter. It shows for any change into Cancelled from Preparing, Out for delivery or Delivered (when the units are held), computed by `cancelStockNote` in the shared module.
- **History**: the admin order page labels each change "{admin name}" or "Customer" from `actor`. A staff change by a since-deleted admin keeps the existing "Deleted account" label. Newest first stays.
- **Order list**: the filter offers all five statuses through `ORDER_STATUSES`. The list query schema accepts them automatically.

**Rationale**: The smallest change that meets FR-003, FR-004, FR-011 and FR-019, reusing the 008 form and its two steps.

## R12. Tests

**Decision**:
- **Vitest**:
  - new `order-status.test.ts`: `stockEffect` and `stockHeldAfter` over all 5 × 5 pairs and both `stockHeld` values; `canCustomerCancel`; `cancelStockNote`; `buildOrderTimeline` for the forward path, skipped step, backward move, cancelled from each status, cancelled with no record, and pre-008 orders;
  - `order-rules.test.ts`: the limit with mixed open statuses;
  - `order-status-rules.test.ts`: the new statuses in the input and list schemas;
  - `messages-parity`.
- **Playwright**:
  - new `order-tracking.spec.ts` (US1 and US2: staff move an order through every status, the timeline after each, Arabic, no JS, axe in both locales);
  - new `order-cancel.spec.ts` (US3 and US4: keep, confirm, double submit, stale tab after staff moved it, someone else's order, logged out, no JS, stock and slot count after cancelling, the staff cancel-from-Preparing note and unchanged stock, the open-orders limit with mixed statuses);
  - a race test that fires the customer's confirm and the admin's confirm together and checks exactly one status change and correct stock (SC-002, SC-003).

  The specs that create temporary products to check stock run in the serial `catalog-mutating` project, like `stock-orders.spec.ts`. Existing specs that assert the status list (`admin-orders.spec.ts`) are updated.

**Rationale**: Constitution IV names order logic. The pure rules carry most of the cases cheaply, and the race and no-JS flows can only be proven end to end against PostgreSQL.

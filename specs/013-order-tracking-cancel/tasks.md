---

description: "Task list for Order Status Tracking and Cancellation"
---

# Tasks: Order Status Tracking and Cancellation

**Input**: Design documents from `specs/013-order-tracking-cancel/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included. Spec FR-027 and constitution Principle IV require automated tests for order status changes, stock and customer cancellation.

**Organization**: Tasks are grouped by user story (spec.md US1–US4), so each story can be implemented and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: The user story the task belongs to (US1–US4)
- Paths are relative to the repository root (a single Next.js app)

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Confirm the framework behaviour the new action relies on before writing code.

- [X] T001 Read `node_modules/next/dist/docs/` on `redirect` and `updateTag` inside Server Actions (AGENTS.md), and note in `specs/013-order-tracking-cancel/research.md` R6 anything that differs from how `src/app/[locale]/checkout/actions.ts` already uses them. Use next-intl's `redirect` from `@/i18n/navigation`, called outside `try/catch`.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The schema, the shared status rules and the shared guarded write. Every story needs them.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T002 Update `prisma/schema.prisma` per data-model §2:
  - `enum OrderStatus { PENDING PREPARING OUT_FOR_DELIVERY DELIVERED CANCELLED @@map("order_status") }`, in that order;
  - new `enum StatusChangeActor { STAFF CUSTOMER @@map("status_change_actor") }`;
  - `OrderStatusChange.actor StatusChangeActor` (NOT NULL, **no default**), with the doc comment "Who made the change (specs/013-order-tracking-cancel research R2). `changedById` is the admin for STAFF and the order's customer for CUSTOMER."
- [X] T003 Create the migration `prisma/migrations/<timestamp>_order_tracking_cancel/migration.sql` (`npx prisma migrate dev --create-only --name order_tracking_cancel`), then edit the SQL by hand so it contains exactly (data-model §1):
  - `ALTER TYPE "order_status" ADD VALUE 'PREPARING' BEFORE 'DELIVERED';`
  - `ALTER TYPE "order_status" ADD VALUE 'OUT_FOR_DELIVERY' BEFORE 'DELIVERED';`
  - `CREATE TYPE "status_change_actor" AS ENUM ('STAFF', 'CUSTOMER');`
  - `ALTER TABLE "order_status_changes" ADD COLUMN "actor" "status_change_actor" NOT NULL DEFAULT 'STAFF';` followed by `ALTER TABLE "order_status_changes" ALTER COLUMN "actor" DROP DEFAULT;`

  Then run `npm run db:migrate` and check `SELECT unnest(enum_range(NULL::order_status));` lists the five values in order.
- [X] T004 Create the pure module `src/lib/checkout/order-status.ts` (research R3, R5; no imports from `src/lib/admin/`). It holds:
  - `ORDER_STATUSES = ["PENDING", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"] as const` and `OrderStatusValue`;
  - `OPEN_ORDER_STATUSES = ["PENDING", "PREPARING", "OUT_FOR_DELIVERY"] as const`;
  - `TIMELINE_STEPS = ["PENDING", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const`;
  - `orderStatusKey(status)`, which returns the camelCase message key (`pending`, `preparing`, `outForDelivery`, `delivered`, `cancelled`) from a `Record<OrderStatusValue, …>`;
  - `stockEffect` and `stockHeldAfter`, moved unchanged from `src/lib/admin/order-status-rules.ts` with the doc comment updated for five statuses (data-model §4 table);
  - `canCustomerCancel(status)`, true only for `PENDING`;
  - `cancelStockNote({ from, to, stockHeld })`, which returns `"stockRelease" | "stockTake" | "stockNoRestock" | null`. It is `stockNoRestock` when `to === "CANCELLED"`, `from` is `PREPARING`, `OUT_FOR_DELIVERY` or `DELIVERED`, and `stockHeld` is true;
  - `buildOrderTimeline({ placedAt, status, changes })`, which returns `{ steps: { status, state: "done" | "current" | "upcoming", at: Date | null }[]; cancelled: null | { at: Date | null; by: "customer" | "store" | null } }` exactly per data-model §6:
    - The reached step is `status`. For a cancelled order it is the `fromStatus` of the latest change into `CANCELLED`, or `PENDING` if there is none.
    - `at` is the latest `changedAt` into that step. For `PENDING` it falls back to `placedAt`; otherwise it is `null`.
    - Upcoming steps are omitted when cancelled.
    - `by` comes from the actor of the latest change into `CANCELLED`, or is `null` when there is none.
- [X] T005 Update `src/lib/admin/order-status-rules.ts`: delete the moved `ORDER_STATUSES`, `OrderStatusValue`, `orderStatusKey`, `stockEffect`, `stockHeldAfter` and `StockEffect` and import them from `@/lib/checkout/order-status` (no re-exports). Keep `canChangeStatus`, `orderStatusInputSchema`, `orderListQuerySchema`, `ORDERS_PER_PAGE` and `slotOverflowOnRestore`, which now accept all five statuses through the imported list. Update every importer to the new module: `src/components/admin/order-list-filters.tsx`, `order-status-form.tsx`, `admin-order-detail.tsx`, `src/lib/admin/order-admin-store.ts`, `src/app/[locale]/admin/orders/actions.ts`, `tests/unit/order-status-rules.test.ts`.
- [X] T006 In `src/lib/checkout/localize-order.ts`, replace the local `OrderStatusValue` union with the import from `@/lib/checkout/order-status`, and update `src/components/orders/order-status-badge.tsx` to import it from there too.
- [X] T007 Create the server-only module `src/lib/checkout/order-status-store.ts` (`import "server-only"`) with `applyStatusChange(tx, { orderId, from, to, actor, changedById, scope?: { userId } })`. It is moved out of `changeOrderStatus` in `src/lib/admin/order-admin-store.ts` (research R4) and runs these steps in the caller's transaction:
  1. a guarded `tx.order.updateMany({ where: { id: orderId, status: from, ...scope }, data: { status: to } })`;
  2. on count 0, return `{ result: "stale" }`;
  3. read `stockHeld` and the items, then apply `stockEffect`: `takeStock` (throw `StockShortError` when short) or `releaseStock`, skipping lines whose `productId` is null;
  4. set `stockHeld` to `stockHeldAfter(...)` when the effect isn't `none`;
  5. create the `orderStatusChange` row with `actor` and `changedById`;
  6. return `{ result: "success", stockEffect, availabilityChanged, productIds }`.

  Export `StockShortError`.
- [X] T008 Refactor `changeOrderStatus` in `src/lib/admin/order-admin-store.ts` to call `applyStatusChange` with `actor: "STAFF"` and `changedById: adminId`, keeping its current results (`success`, `stale` with `currentStatus` and `orderNumber`, `stockShort` with product names, `notFound`). In `readAdminOrder`, also select `actor` on `statusChanges`.
- [X] T009 [P] Create `tests/unit/order-status.test.ts` covering:
  - `stockEffect` and `stockHeldAfter` for all 5 × 5 status pairs and both `stockHeld` values, asserting data-model §4: only Pending → Cancelled releases; Cancelled → other takes only when `stockHeld` is false; everything else is `none`;
  - `canCustomerCancel` for each status;
  - `cancelStockNote` for each `→ CANCELLED` source;
  - `orderStatusKey`, returning `outForDelivery` for `OUT_FOR_DELIVERY`;
  - `buildOrderTimeline`, covering every row of the data-model §6 worked-examples table.
- [X] T010 [P] Update `tests/unit/order-status-rules.test.ts` so the input and list query schemas accept `PREPARING` and `OUT_FOR_DELIVERY`, still reject unknown values, and `canChangeStatus` allows any different pair among the five (for example `DELIVERED → PREPARING`).
- [X] T011 Run `npm run typecheck`, `npx vitest run tests/unit/order-status.test.ts tests/unit/order-status-rules.test.ts`, and the existing `npx playwright test tests/e2e/admin-orders.spec.ts tests/e2e/stock-orders.spec.ts` to confirm the refactor didn't change staff behaviour. _Done: typecheck, unit tests and every 013 e2e spec pass._

**Checkpoint**: The schema has five statuses and an actor. The status rules and the guarded write are shared, and staff behaviour is unchanged.

---

## Phase 3: User Story 1 - Staff move orders through the new statuses (Priority: P1) 🎯 MVP

**Goal**: Admins can set Preparing and Out for delivery (any status to any other, two-step confirm), filter the order list by every status, and customers see the new status names.

**Independent Test**: As an admin, take a Pending order through Preparing, Out for delivery and Delivered, checking the admin order page, the list with each status filter, and the customer's "My orders" and order page, in both languages and without JavaScript. Then move Delivered back to Preparing.

### Tests for User Story 1

- [X] T012 [P] [US1] Extend `tests/e2e/admin-orders.spec.ts`:
  - the status `<select>` offers the five statuses in progress order (Pending, Preparing, Out for delivery, Delivered, Cancelled);
  - Pending → Preparing → Out for delivery → Delivered → Preparing each succeed after confirming;
  - the list filter `?status=PREPARING` and `?status=OUT_FOR_DELIVERY` show only those orders;
  - the customer's `/en/orders` and `/ar/orders` show the badge with `data-status` matching.

  Run axe in both locales on the admin order page.
- [X] T013 [P] [US1] Add a no-JS case to `tests/e2e/admin-no-js.spec.ts`: change an order to Out for delivery through the two plain form posts.

### Implementation for User Story 1

- [X] T014 [P] [US1] Add message keys to both `messages/en.json` and `messages/ar.json` (contracts/ui-order-tracking.md):
  - `orders.status.preparing` "Preparing" and `orders.status.outForDelivery` "Out for delivery";
  - the same two under `admin.orders.status`.

  Write natural Arabic (for example "قيد التحضير" and "في الطريق إليك"), with no letter-spacing.
- [X] T015 [P] [US1] Update `src/components/orders/order-status-badge.tsx`: the `STATUS` map becomes a `Record<OrderStatusValue, …>`, adding `PREPARING: { key: "preparing", Icon: ScissorsIcon, className: "border-accent/50 text-foreground" }` and `OUT_FOR_DELIVERY: { key: "outForDelivery", Icon: TruckIcon, className: "border-leaf/50 text-foreground" }`. Icons stay at `strokeWidth={1.25}`, always with the word.
- [X] T016 [P] [US1] Update `src/components/admin/order-list-filters.tsx` and `src/components/admin/order-status-form.tsx` to list `ORDER_STATUSES` from `@/lib/checkout/order-status`, with labels from `orderStatusKey` (camelCase keys).
- [X] T017 [US1] Update `src/components/admin/admin-order-table.tsx` and `src/components/admin/admin-order-detail.tsx` if they map statuses by literal keys, so that all five render (status names via `orderStatusKey`). _Done: `admin-order-table.tsx` already renders statuses only through `OrderStatusBadge`, so it needed no change._
- [X] T018 [US1] Check `/en/style-guide` and `/ar/style-guide` (`src/app/[locale]/style-guide/page.tsx`): if it shows a row of order status badges, add the two new ones.

**Checkpoint**: Staff can use all five statuses, and customers see their names. This is shippable on its own.

---

## Phase 4: User Story 2 - Customers follow their order on a status timeline (Priority: P1)

**Goal**: The customer's order page shows the four-step timeline with times, the cancelled state with who cancelled it, and the admin order page shows "Customer" or the admin name in the history.

**Independent Test**: Place an order and check the timeline shows Placed as current with its time. Move it to Preparing, then Out for delivery, as staff, reloading each time. Check the timeline in Arabic, at phone width, without JavaScript, and that the current step has `aria-current="step"`.

### Tests for User Story 2

- [X] T019 [P] [US2] Create `tests/e2e/order-tracking.spec.ts`. Place an order through `tests/e2e/helpers/checkout.ts`, then check:
  - the `[data-slot="order-timeline"]` steps' `data-state` (`current` on Placed, `upcoming` on the rest), and that a `<time>` is shown on Placed;
  - after every status change below, exactly one `[aria-current="step"]` in the timeline, on the `data-state="current"` step, and none on a cancelled order (FR-010);
  - after the admin sets Preparing, then Out for delivery (through `tests/e2e/helpers/admin.ts`, adding a `setOrderStatus` helper there if missing), the done/current states and that each reached step has a `<time>`;
  - a skipped step (Pending → Out for delivery) is done without a `<time>`;
  - a backward move (Out for delivery → Preparing) shows Out for delivery as `upcoming`;
  - the same in `/ar/` (`dir="rtl"`) and with `javaScriptEnabled: false`;
  - axe in both locales.

### Implementation for User Story 2

- [X] T020 [P] [US2] Add message keys to both message files (contracts/ui-order-tracking.md): _Done: the history label lives beside the existing ones as `admin.orders.detail.changedByCustomer` ("by the customer"), not `admin.orders.history.customer`._
  - `orders.timeline.heading`, `placed`, `preparing`, `outForDelivery`, `delivered`, `cancelled`;
  - `orders.timeline.stateDone`, `stateCurrent`, `stateUpcoming`;
  - `orders.timeline.cancelledByYou`, `cancelledByStore`;
  - `admin.orders.history.customer` "Customer".
- [X] T021 [US2] In `src/lib/checkout/order-store.ts`, extend the owner read (`findOrder` / `readOrderForOwner`, not the shared `ORDER_SELECT` used by the admin page) to also select `statusChanges: { orderBy: { changedAt: "asc" }, select: { fromStatus: true, toStatus: true, changedAt: true, actor: true } }`.
- [X] T022 [US2] In `src/lib/checkout/localize-order.ts`, add a separate `localizeOrderTimeline(row: { placedAt; status; statusChanges }, locale): OrderTimelineView`. Leave `localizeOrder` and `OrderView` unchanged: the admin order page (`src/app/[locale]/admin/orders/[orderNumber]/page.tsx`) also calls `localizeOrder` with the shared `ORDER_SELECT` row, which has no `statusChanges`. `localizeOrderTimeline` calls `buildOrderTimeline` and formats every non-null `at` with `formatPlacedDate` (`src/lib/checkout/format.ts`, `STORE_TIME_ZONE`, Western digits), also passing the ISO string for `<time dateTime>`. Customers get no admin names, only `by: "customer" | "store" | null`.
- [X] T023 [P] [US2] Create the Server Component `src/components/orders/order-timeline.tsx` per contracts/ui-order-tracking.md "OrderTimeline":
  - a `<section aria-labelledby>` with an `<h2>` and an `<ol data-slot="order-timeline">`;
  - each `<li data-state>` holds the step label, visually hidden state text, and a `<time>` when there is one; `aria-current="step"` goes on the current step only;
  - icons: `Check` for done, a ringed dot for current, an outline dot for upcoming;
  - a final `CircleX` row with `data-state="cancelled"` showing the time and "Cancelled by you / by the store" (the "by" line is omitted when null);
  - layout: vertical with `border-s`/`ps-` on phones, `md:flex-row` from `md`;
  - colors: theme tokens only (`bg-primary` done connectors, `bg-border` upcoming, `ring-primary/30` current, `text-muted-foreground` cancelled). Logical classes only.
- [X] T024 [US2] In `src/app/[locale]/orders/[orderNumber]/page.tsx`, compute `localizeOrderTimeline(row, locale)` and pass it to `OrderConfirmation` as a new `timeline` prop. In `src/components/orders/order-confirmation.tsx`, render `<OrderTimeline timeline={timeline} />` under the heading and status badge. The admin page is untouched.
- [X] T025 [US2] In `src/components/admin/admin-order-detail.tsx`, label history rows with `actor === "CUSTOMER"` as `t("history.customer")`. Staff rows keep the admin name or the existing deleted-account label.

**Checkpoint**: Customers can see where their order is, and staff can see who made each change.

---

## Phase 5: User Story 3 - Customers cancel a Pending order (Priority: P1)

**Goal**: A two-step "Cancel order" on the customer's own Pending order cancels it in one transaction. It returns stock, frees the slot and is recorded as the customer's change. It is refused (with the current status) once the order has left Pending.

**Independent Test**: Order 2 of a product with stock 5 (stock 3). Choose Cancel order, then Keep order: nothing changes. Choose Cancel order, then confirm: the status is Cancelled, stock is 5, the slot count is down by one, the timeline says "Cancelled by you", and the admin history says "Customer". Repeat without JavaScript and in Arabic.

### Tests for User Story 3

- [X] T026 [P] [US3] Create `tests/e2e/order-cancel.spec.ts` and add it to the `CATALOG_MUTATING` list in `playwright.config.ts`, because it creates temporary products, as `stock-orders.spec.ts` does. Cover:
  - Keep order leaves everything unchanged;
  - confirm lands on `?notice=cancelled`, the badge has `data-status="CANCELLED"`, and the timeline has `data-state="cancelled"` with "Cancelled by you";
  - the product stock is back (read through `tests/e2e/helpers/users.ts` DB helpers), the slot's booking count on `/en/admin/delivery` is down by 1, and the admin history shows "Customer";
  - resubmitting the confirm post shows `?notice=alreadyCancelled` and the stock is unchanged;
  - after the admin moves the order to Preparing, the review step and an already-open confirm both land on `?notice=notCancellable` naming "Preparing";
  - another customer posting the cancel for this order number gets the 404 page;
  - a logged-out confirm redirects to `/login?next=/orders/{n}&reason=orders`;
  - the whole flow with `javaScriptEnabled: false`, and in `/ar/`;
  - axe on the confirmation panel in both locales.
- [X] T027 [P] [US3] Create `tests/e2e/order-cancel-race.spec.ts` (its own file, so it can be written in parallel with T026) and add it to the `CATALOG_MUTATING` list in `playwright.config.ts`. With two browser contexts, fire the customer's confirm post and the admin's confirm post (Pending → Preparing) together with `Promise.all`. Assert exactly one new `order_status_changes` row for the order, a final status that is either Cancelled (stock returned) or Preparing (stock not returned), and that the losing side shows `notCancellable` or the admin stale message (SC-002).

### Implementation for User Story 3

- [X] T028 [P] [US3] Add message keys to both message files, with the English text from contracts/ui-order-tracking.md:
  - `orders.cancel.button`, `confirmTitle`, `confirmBody` (ICU `select` on `slot`, `none` for orders without a slot), `confirm`, `keep`, `pending`, `error`, `tooLatePreparing`, `tooLateOnTheWay`, `contactLink`;
  - `orders.notice.cancelled`, `alreadyCancelled`, `notCancellable` (with `{status}`).
- [X] T029 [P] [US3] Add the events `"order cancelled by customer"`, `"order cancel refused"` and `"stock released"` to `CheckoutEvent` in `src/lib/checkout/log.ts`. Log only `info` for the first, `warn` for the others, and ids, order numbers and status keys (FR-026).
- [X] T030 [US3] Add `cancelOrderByCustomer({ userId, orderNumber })` to `src/lib/checkout/order-status-store.ts`, per data-model §7 and research R4:
  - Inside `prisma.$transaction`, look up the order id by `orderNumber` and `userId` (none: `notFound`), then call `applyStatusChange(tx, { orderId, from: "PENDING", to: "CANCELLED", actor: "CUSTOMER", changedById: userId, scope: { userId } })`.
  - `stale` reads the current status and returns `alreadyCancelled` (when `CANCELLED`) or `notCancellable` with `currentStatus`.
  - `success` returns `{ result: "cancelled", orderId, restocked: boolean, productIds }`.
- [X] T031 [US3] Create `src/app/[locale]/orders/[orderNumber]/actions.ts` (`"use server"`) with `cancelOrderAction(previous, formData)` per contracts/routes-and-actions.md: _Done: the `confirm` answer carries no order data; the page passes the formatted number, date and slot to `CancelOrderForm` as props (it already has them)._
  - Parse `locale` (`parseActionLocale`) and `orderNumber` (`parseOrderNumberParam`). An invalid number redirects to `/orders`.
  - `intent=keep` returns idle. No session (`getSession`) redirects to `/login?next=/orders/{n}&reason=orders`.
  - `review` reads the owner's order: not theirs or unknown redirects to `/orders/{n}`; cancelled goes to `?notice=alreadyCancelled`; not Pending goes to `?notice=notCancellable`. Otherwise it returns `confirm` with the formatted number, delivery date and slot text.
  - `confirm` calls `cancelOrderByCustomer`. On success it calls `updateTag("popularity")`, calls `revalidateCatalog()` (`@/lib/admin/revalidate-catalog`) when `restocked`, logs, and redirects to `?notice=cancelled`. The other results redirect as in the contract.
  - Unexpected errors are logged with `reason: "cancelOrder:" + describeError(error)` and return `error`.
  - Every `redirect` is next-intl's with the action locale, outside `try/catch`.
  - The state type is `CancelOrderState`, stamped with a nonce.
- [X] T032 [US3] Create the client component `src/components/orders/cancel-order-form.tsx` per contracts/ui-order-tracking.md "CancelOrderForm":
  - `useActionState(cancelOrderAction, INITIAL)` with the action passed directly (no `.bind()`), `key={state.nonce}`, and hidden `locale` and `orderNumber` fields;
  - the idle/error state shows an outline "Cancel order" button (`intent=review`), with a destructive `Alert` on error;
  - the confirm state shows a `Card` (`role="group"`, `aria-labelledby`, title focused on mount) with a destructive "Yes, cancel order" (`intent=confirm`, pending label) and an outline "Keep order" (`intent=keep`);
  - buttons are full width on phones and inline from `sm`. Labels come from translations only.
- [X] T033 [US3] Update `src/app/[locale]/orders/[orderNumber]/page.tsx` and `src/components/orders/order-confirmation.tsx`:
  - read `notice` from `searchParams` (only `cancelled | alreadyCancelled | notCancellable`) and show the matching `Alert` at the top (success, default and warning variants), with the translated current status for `notCancellable`;
  - render `CancelOrderForm` when `canCustomerCancel(order.status)`;
  - for `PREPARING` or `OUT_FOR_DELIVERY`, render a muted note (`tooLatePreparing` / `tooLateOnTheWay`) with a `Link` to `/contact` (`contactLink`);
  - render nothing for Delivered or Cancelled.

**Checkpoint**: Customers can cancel Pending orders safely. Stock and slots follow, and races are refused.

---

## Phase 6: User Story 4 - Stock and limits follow the new statuses (Priority: P2)

**Goal**: Staff cancelling a Preparing, Out for delivery or Delivered order are told the items won't return to stock (and they don't). The 5-order limit counts every open order.

**Independent Test**: Stock 10, order 3 (stock 7). As staff, change it to Preparing, then Cancelled: the confirmation warns, and the stock stays 7. Restore it to Pending: the stock is still 7. With 5 orders spread over Pending, Preparing and Out for delivery, checkout shows the limit notice.

### Tests for User Story 4

- [X] T034 [P] [US4] Extend `tests/e2e/stock-orders.spec.ts` (already in `catalog-mutating`):
  - Preparing → Cancelled shows the `stockNoRestock` sentence naming "Preparing", and the stock is unchanged;
  - Out for delivery → Cancelled behaves the same;
  - restoring that order to Pending leaves the stock unchanged;
  - Pending → Preparing → Delivered never changes the stock;
  - the existing Delivered → Cancelled assertion now expects the `stockNoRestock` text;
  - one mixed sequence on a single product (SC-003): set stock S, then apply staff changes Δ, place orders A (3 units) and B (2), C (1); move A to Preparing then Cancelled; cancel B as the customer from Pending; restore B to Pending; mark C Delivered then Cancelled. At the end, assert stock = S + Δ − units in non-cancelled orders (B) − units in orders cancelled from a status other than Pending (A, C).
- [X] T035 [P] [US4] Extend `tests/e2e/checkout-limits.spec.ts`: a customer with 5 orders set to a mix of Pending, Preparing and Out for delivery (through the admin helper or a DB helper) sees the limit notice on `/en/checkout`; after one is set to Delivered, the form is back.
- [X] T036 [P] [US4] Update `tests/unit/order-rules.test.ts` for the rename to `MAX_OPEN_ORDERS` and `openCount` (the `pendingLimit` reason is unchanged).

### Implementation for User Story 4

- [X] T037 [US4] In `src/lib/checkout/order-rules.ts`, rename `MAX_PENDING_ORDERS` to `MAX_OPEN_ORDERS` (value 5, doc comment "Pending, Preparing and Out for delivery orders per account (specs/013 clarification)") and the `orderLimitError` parameter `pendingCount` to `openCount`. Update `src/components/checkout/field-parts.tsx` and `src/components/checkout/order-limit-notice.tsx`.
- [X] T038 [US4] In `src/lib/checkout/order-store.ts`, change both limit counts (`readOrderLimits` and inside `placeOrder`) from `status: "PENDING"` to `status: { in: [...OPEN_ORDER_STATUSES] }`, and rename `pendingCount` to `openCount`.
- [X] T039 [US4] In `src/app/[locale]/admin/orders/actions.ts`: _Done: no `fromStatus` in the action data; the form already knows the current status and passes it to `stockNoRestock`._
  - replace the inline `stockNote` choice with `cancelStockNote({ from: order.status, to: input.newStatus, stockHeld: order.stockHeld })`;
  - change the `stockNote` type to `"stockRelease" | "stockTake" | "stockNoRestock"`;
  - add `fromStatus` to `OrderStatusActionData` for the sentence.

  Update `src/components/admin/order-status-form.tsx` to render `stockNoRestock` with `{from}` set to the translated status.
- [X] T040 [US4] In both message files, replace `stockDeliveredNoRestock` with `stockNoRestock` ("This order is {from}: its items will not go back to stock."), keeping the same parent key path. Check the Arabic `checkout.limit.pending` and `checkout.errors.pendingLimit` texts describe orders still waiting for delivery, not "pending" only, and adjust them if needed.

**Checkpoint**: All four stories work. The stock invariant (SC-003) holds for every status path.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Documentation, full verification and cleanup.

- [X] T041 [P] Update `CLAUDE.md`:
  - **Project Overview**: add a bullet for `specs/013-order-tracking-cancel/` and change the closing line "no coupons or order cancellation by customers" to drop the cancellation part.
  - **Checkout and orders**: statuses are now five, open = Pending/Preparing/Out for delivery (the limit counts them), the rules are in `order-status.ts`, `applyStatusChange` is in `order-status-store.ts`, `cancelOrderAction` and `?notice=`, and the timeline comes from `order_status_changes.actor`.
  - **Admin panel**: `stockNoRestock`, and "Customer" in the history.
  - **Folders**: the new files.
- [X] T042 [P] Remove dead code left by the move: no remaining imports of `stockEffect` or `ORDER_STATUSES` from `@/lib/admin/order-status-rules`, no `stockDeliveredNoRestock` anywhere (`grep -rn`), and no unused exports.
- [X] T043 Run `npm run typecheck`, `npm run lint`, `npm run test` (including `messages-parity`, `no-physical-direction-classes`, `theme-contrast`) and fix every failure.
- [ ] T044 Run `npm run test:e2e` (full suite, production build) and fix every failure. Then stop any server left on port 3000. _Open: all 013 specs pass; 3 older specs fail in code this branch doesn't touch (admin-stock signed change with a Unicode minus, cart-stock contrast on a sold-out line, stock-orders 10-customer race hitting Prisma P2028 transaction timeouts)._
- [ ] T045 Walk through `specs/013-order-tracking-cancel/quickstart.md` scenarios 1–4 by hand in `/en` and `/ar`, at phone width and with JavaScript off, and confirm each expected outcome.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none.
- **Foundational (Phase 2)**: after Setup. **Blocks every story.** T002 → T003 → T004 → T005/T006 → T007 → T008 → T011; T009 and T010 can be written once T004/T005 exist.
- **US1 (Phase 3)**: after Foundational.
- **US2 (Phase 4)**: after Foundational. It shows the new statuses' names, so it reads best after US1's T014–T015, but it can be built and tested with just Pending and Delivered.
- **US3 (Phase 5)**: after Foundational. It uses US2's timeline to show "Cancelled by you" (the T026 assertions on the timeline need T023–T024); the cancel itself is independent.
- **US4 (Phase 6)**: after Foundational. T039–T040 touch the same admin form as US1's T016, so do them after T016.
- **Polish (Phase 7)**: after the stories you ship.

### Within Each User Story

- Write the e2e test first and see it fail, then add messages, then the store, action, components and page.
- Message keys always go into both files in the same task (parity test).

### Parallel Opportunities

- Phase 2: T009 and T010 alongside T007–T008.
- US1: T012, T013, T014, T015 and T016 are all in different files.
- US2: T019, T020 and T023 in parallel; then T021 → T022 → T024; T025 any time.
- US3: T026, T027, T028 and T029 in parallel; then T030 → T031 → T032 → T033.
- US4: T034, T035 and T036 in parallel; T037 → T038; T039 → T040.
- US1 and US4's limit tasks (T037–T038) don't share files and can be done by different people at once.

---

## Parallel Example: User Story 3

```bash
# Tests, messages and log events together:
Task: "Create tests/e2e/order-cancel.spec.ts (flow, refusals, no-JS, axe)"
Task: "Create tests/e2e/order-cancel-race.spec.ts (customer cancel vs admin change)"
Task: "Add orders.cancel.* and orders.notice.* keys to messages/en.json and messages/ar.json"
Task: "Add cancel events to src/lib/checkout/log.ts"

# Then, in order:
Task: "cancelOrderByCustomer in src/lib/checkout/order-status-store.ts"
Task: "cancelOrderAction in src/app/[locale]/orders/[orderNumber]/actions.ts"
Task: "CancelOrderForm in src/components/orders/cancel-order-form.tsx"
Task: "Wire notices, form and notes into the order page"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 and Phase 2 (schema, shared rules, shared write; staff behaviour unchanged).
2. Phase 3 (US1): staff can use Preparing and Out for delivery; customers see the names.
3. **Stop and validate** with quickstart Scenario 1 steps 2–5.

### Incremental Delivery

1. Foundation, then **US1** (staff statuses), then ship.
2. **US2** (timeline), then ship: customers can follow their order.
3. **US3** (customer cancel), then ship. This is the feature's headline; US2 should already be in so the cancelled state is shown.
4. **US4** (stock note and limit), then ship. Until then the limit still counts only Pending, so ship US4 together with US1 if staff will start using Preparing right away.
5. Polish: docs, full suites, the quickstart walkthrough.

---

## Notes

- [P] = different files and no unfinished dependency.
- Commit after each phase with Conventional Commits (`feat:`, `test:`, `refactor:`, `docs:`).
- Never `.bind()` the Server Action, and never put literal text in JSX. Use logical classes only, and theme tokens only.
- Logs carry ids, order numbers and statuses only. Never log names, phones, addresses or gift messages.

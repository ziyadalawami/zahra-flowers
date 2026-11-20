# Research: Delivery Time Slots and Delivery Fee

Decisions for [plan.md](./plan.md). Each one lists what was chosen, why, and what was rejected.
Code references are to the state of `main` at 7bc85d6.

## R1. Where slots and the fee live

**Decision**: two new tables, filled by the migration, never by the seed:

- `delivery_slots`: exactly three rows, keyed by a Prisma enum `DeliverySlotKey`
  (`MORNING`, `AFTERNOON`, `EVENING`), with `position`, `start_minute`, `end_minute`, `capacity`
  and `enabled`.
- `delivery_settings`: exactly one row (`id = 1`, enforced by a CHECK), holding `fee_minor` and a
  `version` used for the admin page's stale-save check (R9).

Times are minutes after midnight in the store's time zone (`STORE_TIME_ZONE`), multiples of 30.

**Rationale**:
- The spec fixes the three slots (FR-001), so an enum key gives type-safe references from orders
  and drafts and makes "add or delete a slot" impossible by construction.
- Minutes after midnight are a plain integer: no time zone or date part to get wrong, CHECK-able,
  and trivially compared with "now" in store time.
- Inserting the rows in the migration (not the seed) means a production deploy works without
  running the seed, and the seed stays create-only and catalog-only (008 research R15).

**Alternatives**:
- Environment variables for the fee and slots: staff must change them in the panel (FR-017).
- A generic key/value `settings` table: loses types and CHECKs for a handful of values.
- Storing times as `TIME` columns: Prisma maps them to `DateTime` with a dummy date, which invites
  time zone bugs.

## R2. The same-day rule (clarification Q1)

**Decision**: a new pure module `src/lib/checkout/delivery-slots.ts` holds
`SAME_DAY_LEAD_MINUTES = 120` and the availability rules. `SAME_DAY_CUTOFF_HOUR` and its 2 pm hint
are removed from `delivery-date.ts` and `format.ts`.

- `storeDateTime` gains `minute` (minutes after midnight in store time).
- `slotStatus({ date, slot, now, booked })` returns one of `available`, `off`, `tooLate`, `full`,
  in that precedence (`off` wins, so a switched-off slot never reads "Fully booked"). `tooLate`
  applies only when `date` is today and `now.minute > slot.startMinute - SAME_DAY_LEAD_MINUTES`.
- `deliveryWindow(now, timeZone, slots)` returns `{ today, earliest, latest, nowMinute }`:
  `earliest` is today when at least one enabled slot is still open for today by time, otherwise
  tomorrow. `sameDayOpen` is removed. The checkout page derives the hint's per-slot last booking
  times (FR-003b) from `nowMinute` and `slotLastOrderMinute`; the window itself doesn't carry them.
- A date is **fully booked** when every slot's status is `full` or `off` with at least one `full`;
  it is **closed** when every slot is `off` (or too late). The calendar treats both as unavailable,
  labelling only the first "Fully booked".

**Rationale**: one function decides availability, and the details form, the review page,
`placeOrder`, the calendar and the unit tests all call it with `now` passed in, as `deliveryWindow`
already does (007 research R2). Capacity (`booked`) is an input, so the rule stays pure.

**Alternatives**: computing "too late" in SQL (untestable without a clock); keeping the 2 pm rule
alongside (rejected in clarification Q1).

## R3. Counting bookings

**Decision**: a slot's bookings for a date are its orders with `status <> 'CANCELLED'` and that
`delivery_date` and `delivery_slot` (FR-004). One `groupBy` over `[deliveryDate, deliverySlot]` for
the date range reads every count the checkout page and the admin Delivery page need. A new index
`orders (delivery_date, delivery_slot, status)` serves it. Orders without a slot (before this
feature) have `delivery_slot IS NULL` and never count.

**Rationale**: a computed count can't drift from the orders it counts, and cancelling an order
frees its place with no extra write (US2 scenario 5). At the store's scale (tens of orders a day)
the query is a few rows from an index.

**Alternatives**: a `slot_bookings (date, slot, count)` counter table updated on every order and
status change: faster to read, but every status transition would have to keep it in step, and a
missed path silently overbooks or blocks slots.

## R4. Never overbooking (FR-007, SC-001)

**Decision**: inside `placeOrder`'s existing transaction, after the user-row lock and the draft,
date and limit checks, and before the reviewed-cart comparison and taking stock:

1. `SELECT … FROM delivery_settings WHERE id = 1 FOR SHARE` (the fee and version can't change
   until the order is created; R6).
2. `SELECT … FROM delivery_slots WHERE key = $slot FOR UPDATE` (parameterized), which serializes
   every placement into the same slot, on any date.
3. Count the slot's bookings for the draft's date inside the transaction and call `slotStatus`
   with the locked row. Anything but `available` returns `{ ok: false, error: "slotUnavailable",
   reason }` and writes nothing.

Slot availability is checked **before** the reviewed-cart and delivery comparisons (R7): a
customer whose slot is gone goes straight back to choose another, rather than first confirming a
refreshed summary that still can't be placed.

Lock order is always user → settings → slot → products (011 research R3), and the admin save
takes settings → slots (R9), so the two can't deadlock.

**Rationale**: with READ COMMITTED, two transactions counting at once would both see room. Locking
the slot row makes the second wait until the first commits, and its count then includes the
first order. Serializing per slot (not per slot and date) is simpler than advisory locks and
costs nothing at this order volume.

**Alternatives**: `pg_advisory_xact_lock(hash(date, slot))` (finer-grained, but hash collisions
and a second locking style in the codebase); SERIALIZABLE isolation for the transaction (needs a
retry loop around every placement); a unique index can't express "at most N".

## R5. Returning a customer whose slot filled (FR-008)

**Decision**: on `slotUnavailable`, the action clears the draft's slot in a separate small update
(`clearDraftSlot(userId, checkoutKey)`) and redirects to `/checkout?notice=slot{Reason}`
(`slotFull`, `slotOff`, `slotTooLate`). The details form shows the notice, the slot group shows
"required", and every other field comes back from the draft. Stock isn't touched, because the
slot check runs before `takeStock`.

When the draft has no slot at all (drafts from before this feature, edge case), `placeOrder`
returns `draftMissing`, which already redirects to `/checkout`.

**Rationale**: the transaction must write nothing on failure (FR-008), so clearing the slot
happens after it. Redirecting to the form, not refreshing the review page, puts the customer
where they can choose again.

## R6. The fee: one price calculation, snapshotted on the order

**Decision**:
- A new pure module `src/lib/checkout/order-pricing.ts`: `orderTotals({ lines, deliveryFeeMinor })`
  returns `{ subtotalMinor, deliveryFeeMinor, totalMinor }`, using `cartTotalMinor` for the
  subtotal. The cart summary, the review page, the confirmation text and `placeOrder` all call it
  (FR-016, constitution V "price calculation isolated in one place").
- `orders` gains `subtotal_minor` and `delivery_fee_minor`; `total_minor` stays and becomes their
  sum, guarded by a CHECK `orders_total_parts` (`total_minor = subtotal_minor +
  delivery_fee_minor`). Existing rows are backfilled `subtotal_minor = total_minor`,
  `delivery_fee_minor = 0` (FR-015).
- The fee is read from `delivery_settings` on every render of the cart and checkout pages (they
  are already dynamic), not cached, so a change shows on the next visit (SC-004).

**Rationale**: keeping `total_minor` means every existing reader ("My orders", admin list, the
`orders_total_positive` CHECK) keeps working; the CHECK makes a mismatched total impossible.

**Alternatives**: deriving the fee from the current setting when showing old orders (would rewrite
history, FR-013); a separate `order_charges` table (premature until coupons or per-area fees
exist; constitution V forbids building for them now).

## R7. Comparing what the customer reviewed

**Decision**: the hidden `reviewedLines` snapshot (007 research R6) gains a `delivery` object:
`{ feeMinor, slot, startMinute, endMinute }`, and its `totalMinor` becomes the total including the
fee. `diffReviewedCart` is unchanged, but `placeOrder` now runs it **after** the settings and slot
locks (R4), with `live.totalMinor` built by `orderTotals({ lines, deliveryFeeMinor })` from the
locked fee. Both totals therefore include the fee: a fee-only difference still makes the totals
differ, and the delivery comparison below says why. A new pure
`diffReviewedDelivery(reviewed, live)` returns `{ feeChanged, slotTimesChanged }` or null. In `placeOrder`, a delivery difference returns the
existing `cartChanged` error with these two flags added to `CheckoutChanges`; the action
refreshes the page as it does today, and the notice gains two sentences ("The delivery fee is
now …", "The delivery times have changed").

A different slot key can't happen (the slot comes from the draft, not the form); a switched-off
slot is `slotUnavailable` (R4), not a change.

**Rationale**: reuses the one "your summary changed" path customers already know (007 FR-018),
so the cash confirmation is always for an amount they saw (SC-003).

## R8. Checkout form: slot field with and without JavaScript

**Decision**:
- The checkout page computes availability for every date in the window (at most 61 × 3 entries)
  from one `groupBy` (R3) and passes it to the details form as a compact map
  `{ [date]: { MORNING: status, … } }`, plus the slot list with times.
- `DeliverySlotField` (new, client) renders a `fieldset` of three native radio inputs named
  `deliverySlot`, each with its translated name, time range and, when unavailable, the reason and
  `disabled`.
- With JavaScript, the statuses follow the chosen date instantly from the map; if the checked slot
  becomes unavailable on the new date, it is unchecked and a polite live region says so (US1
  scenario 6). The calendar disables dates with no available slot, with an accessible
  "Fully booked" label (react-day-picker `modifiers`).
- Without JavaScript, the radios render for the draft's (or earliest) date; the form note says
  availability is checked when sending. The native date input can't disable single days, so the
  server check (FR-006) does the work and returns field errors on `deliveryDate` (`dateFull`) or
  `deliverySlot` (`slotFull`, `slotOff`, `slotTooLate`).
- `checkoutDetailsSchema` gains `deliverySlot` (`z.enum` of the lowercase keys, error `required`).
  The action loads slots and counts and calls `slotStatus` after the date check.

**Rationale**: the map makes the JS experience instant without a new endpoint (a new route would
need its own auth and caching rules); the payload is a few kilobytes. Native radios keep it
working before hydration (CLAUDE.md "Forms").

**Alternatives**: a `GET /api/delivery-availability?date=` endpoint (an extra request per date
change and another public surface); a second GET form "Show slots for this date" without JS
(adds a step for everyone without JS; the server check already gives a precise message).

## R9. Admin Delivery page

**Decision**:
- Route `/admin/delivery` (dynamic, `noindex, nofollow`, no `loading.tsx`), added to `AdminNav`
  after Orders. `requireAdmin` on the page, `authorizeAdminAction` in the action (008).
- One form, `saveDeliverySettingsAction`, posting all three slots (`slots[MORNING][start]` …) and
  `fee`, plus the hidden `version`. Times are `<select>`s of half-hour steps from 00:00 to 23:30,
  so only valid values can be chosen; capacity is a number input; "Offered" is a checkbox.
- Validation in pure `src/lib/admin/delivery-settings-input.ts` (Zod): times are multiples of 30 in
  `[0, 1410]`; each slot `start < end`; `MORNING.end <= AFTERNOON.start`,
  `AFTERNOON.end <= EVENING.start` (FR-018); capacity integer 0–999 (Arabic digits normalized
  through `toLatinDigits`); the fee through `parseMoneyInput` with zero allowed, at most
  `majorToMinor(1000, STORE_CURRENCY)`.
- The store (`delivery-settings-store.ts`, server-only) saves in one transaction:
  `UPDATE delivery_settings SET fee_minor = $1, version = version + 1 WHERE id = 1 AND version =
  $expected` (Prisma `updateMany`, count 0 → `stale`), then updates the three slot rows. Errors
  return `AdminActionState` with field errors and the typed values (`withAdminNonce`,
  `key={state.nonce}`).
- The page also shows a 7-day bookings table (FR-019): rows are days from today, columns are the
  slots, cells "n / capacity" with a "Full" badge (text, not color alone).

**Rationale**: one version for the whole page matches "the Delivery page is out of date" (FR-020)
and is simpler than per-slot versions. Selects make the half-hour rule impossible to break in the
browser while the server still checks.

**Alternatives**: one form per slot (three saves for one change of plan, and the overlap rule
spans slots).

## R10. What an order keeps (FR-021)

**Decision**: `orders` gains `delivery_slot` (`DeliverySlotKey`, nullable), `slot_start_minute`
and `slot_end_minute` (nullable), with a CHECK that the three are all null or all set. The name
comes from the key's translation; the times from the copy. `ORDER_SELECT`, `localizeOrder`,
`localizeOrderListItem` and the admin reads add them.

**Rationale**: the name is fixed per key (Morning stays Morning), but staff can move times, and
the customer was promised the times they saw.

## R11. Restoring a cancelled order into a full slot (FR-022)

**Decision**: staff are allowed. The status form's review step (`intent=review`) computes the
slot's current bookings for the order's date; a pure `slotOverflowOnRestore({ from, to, booked,
capacity, hasSlot })` says whether to show the warning "This slot already has N of M orders; restoring
this order puts it over capacity". The confirm step doesn't recheck (the decision is the
admin's).

**Rationale**: the store may have promised the customer by phone; the spec leaves it to staff.

## R12. Admin order list filters (FR-023)

**Decision**: `orderListQuerySchema` gains `date` (`YYYY-MM-DD`, `isRealIsoDate`, invalid →
ignored) and `slot` (`morning|afternoon|evening|none`, invalid → ignored; `slot` without `date`
is allowed). `listAdminOrders` adds them to `where`. The filter form (GET, works without JS) adds
a native date input and a slot select; the table adds a "Delivery" cell with date and slot name.

## R13. Tests and shared state

**Decision**:
- **Unit** (Vitest): new `delivery-slots.test.ts` (status precedence, the 2-hour rule at
  boundaries, `deliveryWindow` earliest/today, fully booked vs closed), `order-pricing.test.ts`,
  `delivery-settings-input.test.ts` (times, overlap, capacity, fee); extended `order-rules`
  (`diffReviewedDelivery`), `order-status-rules` (`slotOverflowOnRestore`), `checkout-schema`
  (`deliverySlot`), `delivery-date` (window with slots).
- **E2E** (Playwright): the delivery settings are global, and capacity 10 per slot would make
  existing checkout specs fail once a slot fills. Global setup sets every slot to capacity 999,
  enabled, times at their defaults and the fee to 0 (a helper `resetDeliverySettings`). Specs that
  change settings (`admin-delivery`, `slot-capacity`, `delivery-fee`) run in the serial
  `catalog-mutating` project and restore the defaults in `afterAll`. Capacity tests use dates
  50+ days ahead so other specs' orders never count.
- The checkout helper (`tests/e2e/helpers/checkout.ts`) picks a slot, so existing specs keep
  passing with one change.
- "Too late for today" depends on the clock: unit tests cover it with `now` passed in; e2e does
  not.

## R14. Messages

New keys in both files: `delivery.slots.{morning,afternoon,evening}`, `delivery.timeRange`
(`{start}–{end}`), `checkout.slot.*` (legend, reasons, hints per today's slots, notices),
`checkout.errors.{dateFull,slotFull,slotOff,slotTooLate}`, `cart.summary.{subtotal,deliveryFee,
freeDelivery}`, `checkout.summary.deliverySlot`, `checkout.changes.{fee,slotTimes}`,
`admin.nav.delivery`, `admin.delivery.*`, `admin.orders.filters.{date,slot,slotNone}`,
`admin.orders.restoreOverCapacity`. Times are formatted with `format.dateTime` on a UTC date with
`numberingSystem: "latn"` (like `formatCutoffTime` today), so Arabic shows Western digits.

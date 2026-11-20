---

description: "Task list for 012-delivery-slots-fee"
---

# Tasks: Delivery Time Slots and Delivery Fee

**Input**: Design documents from `specs/012-delivery-slots-fee/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/routes-and-actions.md](./contracts/routes-and-actions.md),
[contracts/ui-delivery.md](./contracts/ui-delivery.md), [quickstart.md](./quickstart.md)

**Tests**: Included. Constitution Principle IV names delivery date validation, price and total
calculation, and order creation. Spec FR-026 and plan.md require unit tests for the pure slot,
pricing and admin-input rules, and e2e checks against PostgreSQL, including the concurrent
last-place race (SC-001), without JavaScript and in RTL.

**Organization**: Tasks are grouped by user story, numbered as in spec.md:
- US1: customers choose a delivery time slot
- US2: slots never take more orders than they can deliver
- US3: customers see and pay a delivery fee
- US4: staff manage slots, capacity and the fee
- US5: staff see and filter the slot on orders

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: The user story the task belongs to (US1–US5)

## Conventions for every task

- **Next.js**: read the relevant guide in `node_modules/next/dist/docs/` before relying on
  `redirect` and `refresh` inside a Server Action (AGENTS.md).
- **CLAUDE.md rules**:
  - `Link`, `redirect` and `useRouter` come from `@/i18n/navigation`.
  - No literal text in JSX, and no literal `aria-label`/`alt`/`title`/`placeholder`.
  - Logical Tailwind utilities only (`start-*`, `ms-*`, `text-start`, `text-end`).
  - No `any`.
  - Lucide icons at `strokeWidth={1.25}`; transitions 150–200 ms.
  - Every new message key goes into **both** `messages/en.json` and `messages/ar.json`, with
    camelCase keys, natural Arabic and no letter-spacing.
- **Times**: minutes after midnight in store time (`STORE_TIME_ZONE`). Shown only through
  `formatSlotTime` / `formatSlotRange` (`format.dateTime` on a UTC date, `timeZone: "UTC"`,
  `numberingSystem: "latn"`).
- **Money**: integers in minor units of `STORE_CURRENCY`; shown only through `Price` /
  `formatStorePrice`; totals only from `orderTotals` (research R6). The fee is never read from a form
  on the customer side.
- **Server Actions**: passed straight to `useActionState`, never bound with `.bind()`; the locale
  goes in a hidden field.
- **Raw SQL**: only `$queryRaw` / `$executeRaw` tagged templates (parameterized).
- **Lock order** in transactions: user → `delivery_settings` → `delivery_slots` → products
  (research R4). The admin save takes `delivery_settings` → `delivery_slots`.
- **No `loading.tsx`** anywhere touched here. Links show `PendingLinkIndicator`.
- **e2e specs**:
  - Check axe with `expectNoSeriousA11yIssues` (`tests/e2e/helpers/axe.ts`) in `/en` and `/ar`.
  - SQL goes through `sql` from `tests/e2e/helpers/users.ts`, with parameters.
  - Reuse `customerWithCart`, `fillCheckoutDetails`, `continueToReview`, `placeOrder`,
    `submitPlaceOrder`, `setDeliveryDate`, `comfortableDate`, `findOrders` (checkout.ts) and
    `signUpAdminAndLogIn` (admin.ts).
  - Capacity tests use dates 50–60 days ahead, so other specs' orders never count (research R13).
- **Logs**: ids, keys and integers only (FR-024).

---
f
## Phase 1: Setup (Shared Infrastructure)

**Purpose**: The schema change and the test fixtures every story depends on.

- [X] T001 Update `prisma/schema.prisma` per data-model.md §2–§5:
  - `enum DeliverySlotKey { MORNING AFTERNOON EVENING }`.
  - `model DeliverySlot` (`@@map("delivery_slots")`): `key DeliverySlotKey @id`, `position Int`, `startMinute Int @map("start_minute")`, `endMinute Int @map("end_minute")`, `capacity Int`, `enabled Boolean`, `updatedAt DateTime @updatedAt @map("updated_at")`. `///` comments: "Minutes after midnight, store time, multiples of 30, 0–1410 (CHECK delivery_slots_time_range)"; "Orders per day, 0–999 (CHECK delivery_slots_capacity_range)".
  - `model DeliverySettings` (`@@map("delivery_settings")`): `id Int @id @default(1)` ("exactly one row, CHECK delivery_settings_single_row"), `feeMinor Int @map("fee_minor")` ("≥ 0; upper limit 1,000.00 checked in code"), `version Int @default(1)`, `updatedAt`.
  - `Order`: `subtotalMinor Int @map("subtotal_minor")`, `deliveryFeeMinor Int @default(0) @map("delivery_fee_minor")`, `deliverySlot DeliverySlotKey? @map("delivery_slot")`, `slotStartMinute Int? @map("slot_start_minute")`, `slotEndMinute Int? @map("slot_end_minute")`, and `@@index([deliveryDate, deliverySlot, status])`. Update the `totalMinor` comment: "subtotal + delivery fee (CHECK orders_total_parts)".
  - `CheckoutDraft`: `deliverySlot DeliverySlotKey? @map("delivery_slot")` ("null for drafts from before 012 and after a slotUnavailable refusal, research R5").
- [X] T002 Create the migration with `npx prisma migrate dev --create-only --name delivery_slots_fee` and edit `prisma/migrations/<timestamp>_delivery_slots_fee/migration.sql` so that, after the generated DDL, it (data-model.md §1):
  1. makes `subtotal_minor` safe for existing rows: generate it as nullable or edit to `ADD COLUMN "subtotal_minor" INTEGER;`, then `UPDATE "orders" SET "subtotal_minor" = "total_minor";`, then `ALTER COLUMN "subtotal_minor" SET NOT NULL;`
  2. inserts the slots: `('MORNING',1,540,720,10,true)`, `('AFTERNOON',2,720,960,10,true)`, `('EVENING',3,960,1200,10,true)` with `updated_at = now()`;
  3. inserts `delivery_settings (id 1, fee_minor 0, version 1, updated_at now())`;
  4. adds the CHECKs: `delivery_slots_time_range` (`start_minute >= 0 AND end_minute <= 1410 AND start_minute < end_minute AND start_minute % 30 = 0 AND end_minute % 30 = 0`), `delivery_slots_capacity_range` (`capacity BETWEEN 0 AND 999`), `delivery_settings_single_row` (`id = 1`), `delivery_settings_fee_range` (`fee_minor >= 0`), `orders_delivery_fee_nonnegative` (`delivery_fee_minor >= 0`), `orders_total_parts` (`total_minor = subtotal_minor + delivery_fee_minor`), `orders_slot_complete` (all three slot columns null or all set).

  Run `npm run db:migrate`, confirm `npx prisma migrate dev` reports no drift, and run the quickstart "Setup" SQL checks.
- [X] T003 [P] Create `tests/e2e/helpers/delivery.ts` with `DEFAULT_SLOTS` (the three starting rows), `resetDeliverySettings({ capacity = 999 } = {})` (restores the default times, `enabled = true`, the given capacity and `fee_minor = 0`, and bumps `version`), `setSlot(key, patch)`, `setDeliveryFee(minor)`, `farDate(offsetDays)` (an `IsoDate` 50–60 days ahead in store time, via `currentWindow()` from checkout.ts) and `countSlotBookings(date, key)` — all through `sql`.
- [X] T004 In `tests/e2e/global-setup.ts`, after the seed, call `resetDeliverySettings({ capacity: 999 })` so existing checkout specs never fill a slot (research R13). Add a comment citing 012 research R13.
- [X] T005 [P] Extend `tests/e2e/helpers/checkout.ts`: `CheckoutDetailsInput` gains `deliverySlot: "morning" | "afternoon" | "evening"` (default `"afternoon"` in `DEFAULT_DETAILS`); `fillCheckoutDetails` checks that radio (`input[name="deliverySlot"][value=…]`) after setting the date; add `chooseSlot(page, slot)`. `OrderRow` and `findOrders` gain `delivery_slot`, `subtotal_minor` and `delivery_fee_minor`. Update `createOrdersFor` to insert `subtotal_minor = total_minor` (the CHECK `orders_total_parts` needs it).

**Checkpoint**: migration applied; `npm run typecheck` fails only where `subtotalMinor` is now required (fixed in T012).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The pure slot and pricing rules, the reads, the formatting and the order writes all stories share.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T006 [P] Write `tests/unit/delivery-slots.test.ts` first (it must fail before T007). Cover:
  - `slotStatus` precedence `off` > `tooLate` > `full` > `available`;
  - the 2-hour rule only on today: with a slot starting at 720, `now.minute` 600 → available, 601 → `tooLate`; tomorrow at any minute → not `tooLate`;
  - `full` when `booked >= capacity`, including capacity 0 and booked above capacity;
  - `slotLastOrderMinute` (`startMinute − 120`, negative allowed);
  - `dayStatus`: `available` when any slot is; `full` when none is and at least one is `full`; `closed` otherwise;
  - `availabilityMap(dates, slots, counts, now)` returns one status per date and key.
- [X] T007 [P] Create `src/lib/checkout/delivery-slots.ts` (pure; no Next or Prisma imports; header citing 012 research R2, R3): `SAME_DAY_LEAD_MINUTES = 120`, `DELIVERY_SLOT_KEYS = ["MORNING","AFTERNOON","EVENING"] as const`, `type DeliverySlotKeyValue`, `slotParam(key)` / `parseSlotParam(value)` (lowercase form ↔ key), `type SlotConfig = { key; startMinute; endMinute; capacity; enabled }`, `type SlotStatus = "available" | "off" | "tooLate" | "full"`, `slotStatus({ date, slot, now: { date, minute }, booked })`, `slotLastOrderMinute(slot)`, `type DayStatus = "available" | "full" | "closed"`, `dayStatus(statuses)`, `bookingKey(date, key)`, `availabilityMap(...)`.
- [X] T008 Update `src/lib/checkout/delivery-date.ts` and `tests/unit/delivery-date.test.ts` (research R2): `storeDateTime` also returns `minute` (minutes after midnight); remove `SAME_DAY_CUTOFF_HOUR`; `deliveryWindow(now, timeZone, slots: readonly SlotConfig[])` returns `{ today, earliest, latest, nowMinute }` where `earliest` is today when at least one enabled slot is not `tooLate` for today, else tomorrow. Replace the 2 pm cases in the test with: all slots open → today; after Evening's last order minute → tomorrow; all slots off → tomorrow; DST-independent day arithmetic still holds.
- [X] T009 [P] Write `tests/unit/order-pricing.test.ts` then create `src/lib/checkout/order-pricing.ts` (pure, header citing research R6 and constitution V): `orderTotals({ lines: readonly { unitPriceMinor; quantity }[], deliveryFeeMinor })` → `{ subtotalMinor, deliveryFeeMinor, totalMinor }`, subtotal via `cartTotalMinor`. Tests: fee 0, fee > 0, empty lines, large amounts stay integers.
- [X] T010 Create `src/lib/checkout/delivery-store.ts` (`server-only`): `readDeliveryConfig()` → `{ slots: SlotConfig[] (ordered by position), feeMinor, version }`; `readBookingCounts(from: IsoDate, to: IsoDate)` → `Map<bookingKey, number>` from one `prisma.order.groupBy({ by: ["deliveryDate","deliverySlot"], where: { status: { not: "CANCELLED" }, deliverySlot: { not: null }, deliveryDate: { gte, lte } } })` (research R3). No caching (SC-004).
- [X] T011 [P] In `src/lib/checkout/format.ts`, remove `formatCutoffTime` and add `formatSlotTime(format, minute)` and `formatSlotRange(format, startMinute, endMinute)` (the latter through message `delivery.timeRange` is done by the caller; this returns both formatted times). Update every former `formatCutoffTime` caller to compile (the hint itself is reworked in T020).
- [X] T012 In `src/lib/checkout/order-store.ts` `placeOrder`, compute totals with `orderTotals({ lines, deliveryFeeMinor: 0 })`, use its `totalMinor` as `live.totalMinor` for `diffReviewedCart` (replacing the direct `cartTotalMinor` call), and write `subtotalMinor`, `deliveryFeeMinor` and `totalMinor` from it (the fee is wired in US3, T041). Add `subtotalMinor`, `deliveryFeeMinor`, `deliverySlot`, `slotStartMinute`, `slotEndMinute` to `ORDER_SELECT`. Extend `src/lib/checkout/localize-order.ts` `OrderView` / `OrderListItem` with `subtotalMinor`, `deliveryFeeMinor` and `slot: { key; startMinute; endMinute } | null`.
- [X] T013 [P] Create `src/components/orders/delivery-slot-text.tsx` (server-safe, no hooks besides the formatter passed in or `getFormatter`): renders "{name}, {start} – {end}" from `delivery.slots.{morning|afternoon|evening}` and `delivery.timeRange`, or nothing when `slot` is null (contracts/ui-delivery.md).
- [X] T014 [P] Add the shared message keys to `messages/en.json` and `messages/ar.json`: `delivery.slots.morning|afternoon|evening` ("Morning"/"الصباح", "Afternoon"/"الظهيرة", "Evening"/"المساء"), `delivery.timeRange` (`{start} – {end}`), `delivery.slotWithTime` (`{name}, {range}`).
- [X] T015 [P] Add log events: `src/lib/checkout/log.ts` gains `slotUnavailableAtPlacement` (userId, slot key, reason) and `deliveryChangedAtPlacement` (userId, feeChanged, slotTimesChanged); `src/lib/admin/log.ts` gains `deliverySettingsSaved` (adminId, version) and `orderRestoredOverCapacity` (adminId, orderId). Ids, keys and integers only.

**Checkpoint**: `npx vitest run tests/unit/delivery-slots.test.ts tests/unit/delivery-date.test.ts tests/unit/order-pricing.test.ts` passes; `npm run typecheck` passes; existing checkout still places orders (no slot yet).

---
 
## Phase 3: User Story 1 - Customers choose a delivery time slot (Priority: P1) 🎯 MVP

**Goal**: The details form requires a slot for the date; the review page, the order pages and the admin order page show it; the order keeps its slot and times.

**Independent Test**: Check out tomorrow + Afternoon; review, order page, "My orders" and admin order page all show "Afternoon" with times, in both languages and without JavaScript; no slot or a made-up slot is refused with a translated message.

### Tests for User Story 1

- [X] T016 [P] [US1] Extend `tests/unit/checkout-schema.test.ts`: `deliverySlot` accepts `morning|afternoon|evening`, rejects missing (`required`) and other values (`required`); `CHECKOUT_FIELDS` includes it.
- [X] T017 [P] [US1] Write `tests/e2e/delivery-slots.spec.ts`:
  - the three slots render in order with formatted times in `/en` and `/ar` (Western digits, mirrored layout);
  - submitting without a slot shows the slot error with everything else kept and focus on the slot group;
  - a forged value (`evaluate` to change a radio value to `night`) is refused;
  - choosing Afternoon reaches review showing "Afternoon" and the time range; "Edit details" keeps it checked; placing the order shows it on the order page, "My orders" and (as an admin) `/admin/orders/{number}`; `findOrders` shows `delivery_slot = 'AFTERNOON'` with the copied minutes;
  - with JavaScript, after `setSlot("MORNING", { enabled: false })`, Morning shows "Not available" and is disabled; changing the date to one where the checked slot is unavailable unchecks it and announces it (restore with `resetDeliverySettings` in `afterAll`);
  - without JavaScript (`javaScriptEnabled: false` context), the radios work and a switched-off slot sent by hand returns `slotOff`;
  - an old draft without a slot (`UPDATE checkout_drafts SET delivery_slot = NULL`) redirects `/checkout/review` to `/checkout`;
  - axe in both locales.

  Add it to `CATALOG_MUTATING` in `playwright.config.ts` (it switches a slot off).

### Implementation for User Story 1

- [X] T018 [US1] `src/lib/checkout/checkout-schema.ts`: add `deliverySlot` to `CHECKOUT_FIELDS` and `checkoutDetailsSchema` (`z.unknown()` → `parseSlotParam`, error `required`), and add `slotFull`, `slotOff`, `slotTooLate`, `dateFull` to `CHECKOUT_ERROR_KEYS`. `CheckoutDetails.deliverySlot` is the enum key.
- [X] T019 [US1] `src/lib/checkout/order-store.ts`: `readDraft` returns `deliverySlot` (key or null); `saveDraft` writes it; add `clearDraftSlot(userId, checkoutKey)` (used in US2). In `placeOrder`, after the draft check, return `draftMissing` when `draft.deliverySlot` is null; read the slot row (plain read for now; locked in US2, T033) and copy `deliverySlot`, `slotStartMinute`, `slotEndMinute` into `order.create`.
- [X] T020 [US1] `src/components/checkout/delivery-date-field.tsx` and `src/app/[locale]/checkout/page.tsx`: the page loads `readDeliveryConfig()` and `readBookingCounts(window.today, window.latest)`, builds `availabilityMap` for every date in the window, and passes slots, the map and `todaySlots` (`slotLastOrderMinute` per enabled slot still open today) to the form. The date field's `disabled` matcher excludes dates whose `dayStatus` isn't `available`, with `modifiers.full` and the accessible suffix "Fully booked" for `full`. Replace the 2 pm hint with `checkout.date.hintToday` (an ICU list of "{slot} by {time}") or `checkout.date.hintClosed` (FR-003b). When no date in the window is available, render `checkout.slot.unavailableEverywhere` instead of the form.
- [X] T021 [US1] Create `src/components/checkout/delivery-slot-field.tsx` ("use client") per contracts/ui-delivery.md: a `fieldset`/`legend` with three native radio cards `name="deliverySlot"`, value `slotParam(key)`, name + `formatSlotRange` + reason text when unavailable (radio `disabled`); stacked on phones, `sm:grid-cols-3`; error under the legend with `aria-describedby`; after hydration statuses follow the chosen date from the map, and a checked slot that becomes unavailable is unchecked with `checkout.slot.cleared` in a polite live region; before hydration, statuses for the default date and the hint `checkout.slot.checkedOnSend`.
- [X] T022 [US1] `src/components/checkout/checkout-details-form.tsx`: lift the chosen date into form state (the date field reports changes), render `DeliverySlotField` after `DeliveryDateField`, include `deliverySlot` in field state, error mapping and first-invalid-field focus order.
- [X] T023 [US1] `src/app/[locale]/checkout/actions.ts` `saveCheckoutDetailsAction`: build the window with `readDeliveryConfig().slots`; after the range check, read `readBookingCounts(date, date)` and call `slotStatus` for the chosen slot → field error `slotFull` / `slotOff` / `slotTooLate`; when no slot is available on that date set `deliveryDate: "dateFull"` instead. Keep `deliverySlot` in `formValues`. Save it with the draft.
- [X] T024 [US1] `src/app/[locale]/checkout/review/page.tsx` and `src/components/checkout/order-summary.tsx`: redirect to `/checkout` when `draft.deliverySlot` is null; compute the window with slots and check `slotStatus` for the draft's date and slot (counts for that date) — if not `available`, show the existing alert with the reason (`checkout.errors.slotFull|slotOff|slotTooLate`) and hide Place order; `OrderSummary` shows `DeliverySlotText` under the date (`checkout.summary.deliverySlot` heading or inline per contracts).
- [X] T025 [US1] Show the slot next to the date in `src/components/orders/order-confirmation.tsx`, `src/components/orders/order-list.tsx` and `src/components/admin/admin-order-detail.tsx` (via `DeliverySlotText`; nothing for orders without a slot). `src/lib/admin/order-admin-store.ts` `readAdminOrder` already uses `ORDER_SELECT` (T012).
- [X] T026 [US1] Add US1 message keys to both files: `checkout.slot.legend` ("Delivery time"), `checkout.slot.reason.full|off|tooLate` ("Fully booked", "Not available", "Too late for today"), `checkout.slot.cleared`, `checkout.slot.checkedOnSend`, `checkout.slot.unavailableEverywhere`, `checkout.date.hintToday`, `checkout.date.hintClosed`, `checkout.date.fullyBooked`, `checkout.errors.slotFull|slotOff|slotTooLate|dateFull`, `checkout.summary.deliverySlot`; remove the now-unused 2 pm hint keys from both files.
- [X] T027 [US1] Add `DeliverySlotField` (all four states) and `DeliverySlotText` examples to `src/app/[locale]/style-guide/page.tsx`; check `/en/style-guide` and `/ar/style-guide`.
- [X] T028 [US1] Run `tests/e2e/delivery-slots.spec.ts`, `checkout.spec.ts`, `checkout-date.spec.ts` (update its 2 pm hint assertions to the new hint), `checkout-no-js.spec.ts`, `checkout-saved-address.spec.ts` and `orders.spec.ts`; fix until they pass.

**Checkpoint**: US1 independently testable; orders carry a slot.

---

## Phase 4: User Story 2 - Slots never take more orders than they can deliver (Priority: P1)

**Goal**: Capacity is enforced at the form and, under a lock, at placement; cancelling frees a place; restoring into a full slot warns.

**Independent Test**: Capacity 1 on a far date: the second customer sees "Fully booked"; two simultaneous placements give exactly one order; cancelling reopens the slot; restoring warns.

### Tests for User Story 2

- [X] T029 [P] [US2] Extend `tests/unit/order-status-rules.test.ts` with `slotOverflowOnRestore`: true only for CANCELLED → PENDING/DELIVERED with a slot and `booked >= capacity`; false without a slot, for other transitions, and below capacity.
- [X] T030 [P] [US2] Write `tests/e2e/slot-capacity.spec.ts` (add to `CATALOG_MUTATING`; `beforeAll` sets capacity 1 for the slot under test via `setSlot`, `afterAll` calls `resetDeliverySettings({ capacity: 999 })`):
  - customer A orders `farDate(55)` Morning; customer B's form shows Morning "Fully booked" and disabled on that date;
  - with all three slots at capacity 1 and filled, the calendar marks `farDate(56)` "Fully booked" and the server refuses it (`dateFull`) without JavaScript;
  - race: two customers on the review page for the same far date and slot, `Promise.all` of `submitPlaceOrder` → `countSlotBookings` is 1; the loser lands on `/checkout?notice=slotFull` with the slot unchecked and other fields kept, and no stock was taken for them (`readStock` unchanged for their product);
  - as an admin, cancel A's order → B can choose Morning again on reload;
  - restoring a cancelled order into a full slot shows the over-capacity warning in the confirm step and succeeds;
  - lowering capacity below existing bookings keeps the orders and shows the slot full;
  - axe in both locales on the notice.

### Implementation for User Story 2

- [X] T031 [P] [US2] In `src/lib/admin/order-status-rules.ts`, add `slotOverflowOnRestore({ from, to, hasSlot, booked, capacity })` (data-model §6).
- [X] T032 [P] [US2] In `src/lib/checkout/action-state.ts`, add the place-order notice type `SlotNotice = "slotFull" | "slotOff" | "slotTooLate"` and `parseSlotNotice(value)` (anything else → null).
- [X] T033 [US2] `src/lib/checkout/order-store.ts` `placeOrder` (contracts "order of checks" steps 5–7, research R4): right after the order-limit check, **move the reviewed-cart comparison below the new slot check**, and before it run `` tx.$queryRaw`SELECT "id" FROM "delivery_settings" WHERE "id" = 1 FOR SHARE` `` and `` tx.$queryRaw`SELECT "key", "start_minute", "end_minute", "capacity", "enabled" FROM "delivery_slots" WHERE "key" = ${slot}::"DeliverySlotKey" FOR UPDATE` ``; count `tx.order.count({ where: { deliveryDate, deliverySlot: slot, status: { not: "CANCELLED" } } })`; call `slotStatus` with `storeDateTime(now)`; anything but `available` returns `{ ok: false, error: "slotUnavailable", reason }` before any write. Only then run the existing reviewed-cart comparison (step 7), then `takeStock`. Copy the slot times from the locked row. The resulting order is: user lock → draft → date → limits → settings/slot locks → availability → cart comparison → stock → create.
- [X] T034 [US2] `src/app/[locale]/checkout/actions.ts` `placeOrderAction`: on `slotUnavailable`, log `slotUnavailableAtPlacement`, call `clearDraftSlot(userId, checkoutKey)` (its own try/catch; a failure is logged and ignored), then `redirect` to `/checkout?notice=slot{Full|Off|TooLate}`.
- [X] T035 [US2] `src/app/[locale]/checkout/page.tsx`: read `notice` with `parseSlotNotice` and show a translated `Alert` above the form (`checkout.slot.notice.slotFull|slotOff|slotTooLate`), linked to the slot group.
- [X] T036 [US2] `src/lib/admin/order-admin-store.ts` and `src/app/[locale]/admin/orders/actions.ts`: on `intent=review` for a restore, read the order's slot, its date's non-cancelled count for that slot and the slot's capacity, and return `slotOverCapacity: { booked, capacity }` when `slotOverflowOnRestore` is true; on confirm, log `orderRestoredOverCapacity` when it applied. No capacity check on confirm (FR-022).
- [X] T037 [US2] `src/components/admin/order-status-form.tsx`: in the confirm step, show `Alert variant="warning"` with `admin.orders.restoreOverCapacity` (`{booked}`, `{capacity}` as ICU numbers) when present.
- [X] T038 [US2] Add US2 message keys to both files: `checkout.slot.notice.slotFull|slotOff|slotTooLate` (e.g. "The time you chose has just filled up. Please choose another."), `admin.orders.restoreOverCapacity`.
- [ ] T039 [US2] Run `tests/e2e/slot-capacity.spec.ts`, `admin-orders.spec.ts`, `stock-orders.spec.ts` and `checkout-guards.spec.ts`; fix until they pass.

**Checkpoint**: SC-001 holds under the race test; US1 still passes.

---

## Phase 5: User Story 3 - Customers see and pay a delivery fee (Priority: P1)

**Goal**: The fee appears on the cart, review and order views, is stored with the order, and a fee change during review refreshes the summary.

**Independent Test**: Fee 5.00: cart, review and confirmation show Subtotal, Delivery fee 5.00, Total +5.00; change to 7.00 → the placed order still shows 5.00; changing it during review refreshes with a notice; fee 0 → "Free delivery".

### Tests for User Story 3

- [X] T040 [P] [US3] Extend `tests/unit/order-rules.test.ts`: `reviewedCartSchema` requires `delivery: { feeMinor, slot, startMinute, endMinute }` (rejects missing/negative/non-integer); `diffReviewedDelivery` returns null when equal, `{ feeChanged: true }` for a different fee, `{ slotTimesChanged: true }` for different minutes. Also add `diffReviewedCart` cases for the fee: equal lines with `totalMinor` 4500 on both sides (subtotal 4000 + fee 500) → null; reviewed 4500 vs live 4700 (fee now 700, same lines) → a change with empty line groups (both totals include the fee).
- [X] T041 [P] [US3] Write `tests/e2e/delivery-fee.spec.ts` (add to `CATALOG_MUTATING`; `afterAll` → `resetDeliverySettings`):
  - `setDeliveryFee(500)`: `/en/cart` and `/ar/cart` show subtotal, fee and total (+5.00, formatted per locale); review and the cash confirmation name the total with fee; the placed order (`findOrders`) has `subtotal_minor + delivery_fee_minor = total_minor` and `delivery_fee_minor = 500`;
  - after `setDeliveryFee(700)` the order page still shows 5.00;
  - on the review page, `setDeliveryFee(900)` then Place order → no new order, the summary shows 9.00 and the "fee changed" notice; placing again succeeds;
  - `setSlot` changing the reviewed slot's minutes during review → refresh with the "times changed" notice;
  - `setDeliveryFee(0)` → "Free delivery", total = subtotal;
  - an order from before the feature (insert one with `delivery_fee_minor` default) shows "Free delivery";
  - axe in both locales.

### Implementation for User Story 3

- [X] T042 [US3] `src/lib/checkout/order-rules.ts`: add `delivery` (`feeMinor` int ≥ 0, `slot` enum key, `startMinute`/`endMinute` ints 0–1410) to `reviewedCartSchema`; add `diffReviewedDelivery(reviewed, live)` → `{ feeChanged, slotTimesChanged } | null`. `src/lib/checkout/action-state.ts`: `CheckoutChanges` gains optional `feeChanged` and `slotTimesChanged`.
- [X] T043 [US3] Create `src/components/checkout/delivery-charges.tsx` (server): a `<dl>` with Subtotal, Delivery fee (`Price`, or `cart.summary.freeDelivery` at 0) and Total, from `{ subtotalMinor, deliveryFeeMinor, totalMinor }`.
- [X] T044 [US3] `src/app/[locale]/cart/page.tsx` and `src/components/cart/cart-summary.tsx`: the page reads `readDeliveryConfig().feeMinor`, computes `orderTotals`, and `CartSummary` renders `DeliveryCharges` in place of its single Total row (keep `data-slot="cart-total"` on the total).
- [X] T045 [US3] `src/app/[locale]/checkout/review/page.tsx`, `src/components/checkout/order-summary.tsx`: compute `orderTotals` with the current fee; `OrderSummary` shows `DeliveryCharges`; the cash-confirmation `total` and the hidden snapshot's `totalMinor` are the total with fee; the snapshot gains `delivery` (fee, draft slot, the slot's current minutes).
- [X] T046 [US3] `src/lib/checkout/order-store.ts` `placeOrder` (contracts step 7): read `fee_minor` from the settings row locked in T033 (select it in that `FOR SHARE` query). Compute `orderTotals({ lines, deliveryFeeMinor: fee })` and pass its `totalMinor` as `live.totalMinor` to the existing `diffReviewedCart`, so both sides include the fee. Then run `diffReviewedDelivery` against `{ feeMinor, slot, startMinute, endMinute }` from the locked rows. Either difference → `cartChanged` with the line groups and the flags. Store all three amounts from the same `orderTotals` result. Log `deliveryChangedAtPlacement` from the action.
- [X] T047 [US3] `src/components/checkout/place-order-form.tsx`: the `cartChanged` notice adds `checkout.changes.fee` (with the new fee via `formatStorePrice`, read on the refreshed page) and `checkout.changes.slotTimes` sentences when flagged.
- [X] T048 [US3] Show `DeliveryCharges` from the stored amounts on `src/components/orders/order-confirmation.tsx` and `src/components/admin/admin-order-detail.tsx`.
- [X] T049 [US3] Add US3 message keys to both files: `cart.summary.subtotal`, `cart.summary.deliveryFee`, `cart.summary.freeDelivery`, `checkout.changes.fee`, `checkout.changes.slotTimes`. Update the `CartSummary` header comment (it no longer says there are no delivery rows).
- [ ] T050 [US3] Run `tests/e2e/delivery-fee.spec.ts`, `cart.spec.ts`, `cart-stock.spec.ts`, `checkout.spec.ts` and `orders.spec.ts`; fix until they pass.

**Checkpoint**: SC-003 holds; US1–US3 together are the release point for customers.

---

## Phase 6: User Story 4 - Staff manage slots, capacity and the delivery fee (Priority: P2)

**Goal**: `/admin/delivery` edits times, capacity, on/off and the fee in one versioned form and shows the next 7 days' bookings.

**Independent Test**: Change Evening to 17:00–21:00, capacity 4, fee 7.50 → checkout shows them; invalid values are refused with field errors; a stale save is refused; customers can't open or post it; works in Arabic and without JavaScript.

### Tests for User Story 4

- [X] T051 [P] [US4] Write `tests/unit/delivery-settings-input.test.ts`: valid defaults pass; times not multiples of 30 or outside 0–1410 → `timeFormat`; `start >= end` → `timeOrder`; Morning end after Afternoon start → `overlap` on Afternoon start; capacity `-1`, `1000`, `1.5`, `abc` → `capacityRange` / `capacityFormat`; Arabic digits `٤` → 4; fee `0` allowed, `2.555` → `feeTooManyDecimals`, `1000.01` → `feeTooLarge`, `abc` → `feeFormat` (USD); a missing slot key → `unexpected`.
- [X] T052 [P] [US4] Write `tests/e2e/admin-delivery.spec.ts` (add to `CATALOG_MUTATING`; `afterAll` → `resetDeliverySettings`):
  - an admin changes Evening to 17:00–21:00, capacity 4 and the fee to 7.50, sees "Saved", and a customer's checkout shows the new times and fee;
  - switching Morning off shows it "Not available" at checkout and an existing Morning order still shows Morning;
  - each invalid value from quickstart US4 step 3 shows its field error and nothing changes in `delivery_slots` / `delivery_settings`;
  - two tabs: saving the second shows the stale error with typed values kept;
  - the 7-day table shows "n / capacity" and a "Full" label for a full cell;
  - a customer is sent home from `/en/admin/delivery`, and a forged POST returns `forbidden`;
  - without JavaScript, the form saves and shows errors;
  - `AdminNav` shows "Delivery" with `aria-current` on the page;
  - axe in both locales.

### Implementation for User Story 4

- [X] T053 [P] [US4] Create `src/lib/admin/delivery-settings-input.ts` (pure; header citing research R9): `readDeliverySettingsForm(formData)` (typed values for re-display), `deliverySettingsSchema(currency)` validating per contracts "saveDeliverySettingsAction" — times multiples of 30 in `[0, 1410]`, "each slot starts before it ends, and each slot ends no later than the next one starts" (FR-018), capacity "integer 0–999" through `toLatinDigits`, the fee through `parseMoneyInput` with zero allowed and at most `majorToMinor(1000, currency)`; `version` positive integer; `deliverySettingsFieldErrors(error)`.
- [X] T054 [US4] Create `src/lib/admin/delivery-settings-store.ts` (`server-only`): `saveDeliverySettings({ version, feeMinor, slots })` in one transaction — `prisma.deliverySettings.updateMany({ where: { id: 1, version }, data: { feeMinor, version: { increment: 1 } } })` (count 0 → `{ ok: false, error: "stale" }`), then update the three slot rows in position order; returns the new version. `readDeliveryBookings(today)` → the next 7 days × 3 slots counts via `readBookingCounts`.
- [X] T055 [US4] Create `src/app/[locale]/admin/delivery/actions.ts` with `saveDeliverySettingsAction(previous, formData)`: `authorizeAdminAction` first, parse the hidden `locale`, validate with T053, save with T054, return `withAdminNonce` state (`success` with notice `saved`, or field errors / `stale` with typed values), log `deliverySettingsSaved`. No `.bind()`.
- [X] T056 [US4] Create `src/app/[locale]/admin/delivery/page.tsx`: `resolveLocale`, `requireAdmin(locale, "/admin/delivery")`, `noindex, nofollow` metadata via `buildPageMetadata`, `dynamic = "force-dynamic"`, `AdminPageHeader`, `DeliverySettingsForm` with `readDeliveryConfig()`, and `DeliveryBookingsTable`. No `loading.tsx`.
- [X] T057 [P] [US4] Create `src/components/admin/delivery-settings-form.tsx` ("use client") per contracts/ui-delivery.md: one `Card` per slot with "Starts"/"Ends" `<select>`s of half-hour options (labels via `formatSlotTime`), "Orders per day" number input, "Offered" checkbox; a "Delivery fee" input (`inputmode="decimal"`, initial value via `formatMinorForInput`); hidden `version` and `locale`; `SubmitButton`; field errors with `aria-describedby`; stale/saved notices via `AdminNotice`; remount with `key={state.nonce}`.
- [X] T058 [P] [US4] Create `src/components/admin/delivery-bookings-table.tsx` (server): `<table>` with caption, 7 day rows (formatted dates, Western digits), one column per slot, cells "{booked} / {capacity}" with a `Badge` "Full" or the text "Off"; wrapped in an `overflow-x-auto` box.
- [X] T059 [US4] Add `{ href: "/admin/delivery", key: "delivery" }` after Orders in `ITEMS` in `src/components/admin/admin-nav.tsx`.
- [X] T060 [US4] Add US4 message keys to both files: `admin.nav.delivery`, `admin.delivery.*` (title, description, slot card labels, starts, ends, capacity, offered, fee, feeHint, save, saved, stale, bookings caption and column labels, full, off, and every error key from T051: `timeFormat`, `timeOrder`, `overlap`, `capacityRange`, `capacityFormat`, `feeFormat`, `feeTooManyDecimals`, `feeTooLarge`).
- [X] T061 [US4] Run `tests/e2e/admin-delivery.spec.ts`, `admin-access.spec.ts` and `admin-no-js.spec.ts`; fix until they pass.

**Checkpoint**: staff can change every delivery setting without SQL.

---

## Phase 7: User Story 5 - Staff see the slot on orders (Priority: P3)

**Goal**: The admin order list shows each order's delivery date and slot and filters by them.

**Independent Test**: Orders for tomorrow Morning and Evening; `?date=<tomorrow>&slot=morning` lists only the morning one; `slot=none` lists only older orders; works without JavaScript.

### Tests for User Story 5

- [X] T062 [P] [US5] Extend `tests/unit/order-status-rules.test.ts`: `orderListQuerySchema` accepts `date=2026-12-01` and `slot=morning|afternoon|evening|none`, ignores `date=2026-02-30`, `date=abc` and `slot=night`.
- [X] T063 [P] [US5] Write `tests/e2e/admin-order-slot-filter.spec.ts`: create two orders (Morning and Evening) for a far date through checkout; as an admin, filter by that date and Morning → one row; by that date only → two rows; `slot=none` → none of them; the row shows the date and slot; the filter keeps `status` and `q`; works without JavaScript; axe in both locales.

### Implementation for User Story 5

- [X] T064 [US5] `src/lib/admin/order-status-rules.ts` `orderListQuerySchema`: add `date` (`isRealIsoDate`, else `undefined`) and `slot` (`parseSlotParam` or `"none"`, else `undefined`).
- [X] T065 [US5] `src/lib/admin/order-admin-store.ts` `listAdminOrders`: add `date` → `deliveryDate: isoDateToUtcDate(date)` and `slot` → `deliverySlot: key` or `null` for `none`; select `deliverySlot`, `slotStartMinute`, `slotEndMinute`.
- [X] T066 [US5] `src/components/admin/order-list-filters.tsx`, `src/components/admin/admin-order-table.tsx`, `src/components/admin/pagination-links.tsx` and `src/app/[locale]/admin/orders/page.tsx`: a native date input "Delivery date" and a select "Time slot" (Any, Morning, Afternoon, Evening, No slot) in the GET form; pagination and status links keep `date` and `slot`; the Delivery cell shows the date and `DeliverySlotText`.
- [X] T067 [US5] Add US5 message keys to both files: `admin.orders.filters.date`, `admin.orders.filters.slot`, `admin.orders.filters.slotAny`, `admin.orders.filters.slotNone`.
- [X] T068 [US5] Run `tests/e2e/admin-order-slot-filter.spec.ts` and `admin-orders.spec.ts`; fix until they pass.

**Checkpoint**: all five stories work independently.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T069 [P] Update `CLAUDE.md`:
  - add feature 012 to the Project Overview and remove "delivery fees, time slots" from the "There is no…" sentence;
  - **Checkout and orders**: slots (`delivery-slots.ts`, `SAME_DAY_LEAD_MINUTES` replacing the 2 pm cut-off), the availability map, the lock order user → settings → slot → products, `slotUnavailable` → `/checkout?notice=…`, `orderTotals`, the stored subtotal/fee/total and slot copy, the `reviewedLines.delivery` comparison;
  - **Admin panel**: `/admin/delivery`, the versioned save, the restore-over-capacity warning, the order list `date` and `slot` filters;
  - **Folders**: the new files from plan.md;
  - e2e: delivery settings are reset to capacity 999 in global setup; specs that change them are in `CATALOG_MUTATING`.
- [X] T070 [P] Check every existing e2e spec that places orders or inserts them by SQL (`checkout*.spec.ts`, `orders.spec.ts`, `stock-orders.spec.ts`, `admin-orders.spec.ts`, `account-*.spec.ts`, `shop-sort.spec.ts` popularity fixtures): inserts set `subtotal_minor`; selectors that read the cart or review total still match. Don't weaken what they check.
- [X] T071 Run `npm run typecheck`, `npm run lint` and `npm run test`. All must pass, including `messages-parity` and `no-physical-direction-classes`.
- [ ] T072 Run `npm run test:e2e` (full suite, `catalog-mutating` last). All must pass. Afterwards stop any server left on port 3000.
- [ ] T073 Walk through `specs/012-delivery-slots-fee/quickstart.md` by hand in `/en` and `/ar` (including the CHECK failures and the same-day hand check), and check the new pieces on `/en/style-guide` and `/ar/style-guide`.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (Phase 1)**: T002 depends on T001; T003–T005 in parallel after T002 (T004 needs T003).
- **Foundational (Phase 2)**: depends on Setup and blocks every story. T008 needs T007; T010 needs T007; T012 needs T009.
- **US1 (Phase 3)**: depends on Foundational only. MVP.
- **US2 (Phase 4)**: depends on US1 (the draft slot, T019, and the slot field). Without US1 there is no slot to fill.
- **US3 (Phase 5)**: depends on Foundational. T046 builds on T033 (the locks) in `placeOrder`, so do US2 first or take the locks in T046.
- **US4 (Phase 6)**: depends on Foundational; independent of US1–US3 for the settings themselves (checkout display needs US1/US3 to be visible).
- **US5 (Phase 7)**: depends on US1 (orders with a slot).
- **Polish (Phase 8)**: after the stories you ship.

### Shared files (do these in sequence)

- `src/lib/checkout/order-store.ts`: T012 → T019 → T033 → T046
- `src/app/[locale]/checkout/actions.ts`: T023 → T034 → (T046 logging)
- `src/app/[locale]/checkout/page.tsx`: T020 → T035
- `src/app/[locale]/checkout/review/page.tsx` / `order-summary.tsx`: T024 → T045
- `src/lib/admin/order-status-rules.ts`: T031 → T064; its test file T029 → T062
- `src/lib/admin/order-admin-store.ts`: T036 → T065
- `src/components/admin/admin-order-detail.tsx`: T025 → T048
- `src/components/orders/order-confirmation.tsx`: T025 → T048
- `messages/en.json` / `messages/ar.json`: T014, T026, T038, T049, T060, T067 — one at a time.
- `playwright.config.ts` `CATALOG_MUTATING`: T017, T030, T041, T052 — add names one at a time.

### Within each story

- Unit tests first; they fail before the pure function exists.
- Pure rules → stores → actions → components → messages → e2e run.

---

## Parallel Examples

```text
# Phase 1, after T002:
T003 delivery helper | T005 checkout helper    (then T004 global setup)

# Phase 2:
T006 + T007 delivery-slots | T009 order-pricing | T011 format | T013 DeliverySlotText | T014 messages | T015 logs

# US1 tests together:
T016 checkout-schema tests | T017 delivery-slots e2e

# US2:
T029 restore rule tests | T030 capacity e2e | T031 slotOverflowOnRestore | T032 SlotNotice

# US3:
T040 order-rules tests | T041 fee e2e

# US4:
T051 input tests | T052 admin e2e | T053 input schema | T057 form | T058 bookings table

# US5:
T062 query tests | T063 filter e2e
```

---

## Implementation Strategy

### MVP first (User Story 1)

1. Phase 1 + Phase 2.
2. Phase 3 (US1): customers choose a slot and orders keep it.
3. **Stop and validate** with quickstart US1.

US1 alone promises a time window the store may not be able to keep, so release US1–US3 together:
US2 makes the promise safe (SC-001) and US3 makes the cash total right (SC-003). The fee starts
at 0, so US3 changes nothing visible until staff set one.

### Incremental delivery

1. Setup + Foundational → US1 → demo slot choice.
2. US2 → capacity and the race are safe.
3. US3 → fee lines and snapshots. **Release point.**
4. US4 → staff edit everything in the panel (until then, settings change by SQL as in the quickstart).
5. US5 → daily preparation filter.
6. Polish → CLAUDE.md, the full suite, the quickstart walk-through.

## Notes

- [P] tasks touch different files and have no dependency on incomplete tasks.
- Commit after each task or logical group, with Conventional Commits (`feat:`, `test:`, `docs:`).
- Work on a `012-delivery-slots-fee` branch, not `main`.
- Don't create backup copies of files; git is the backup.

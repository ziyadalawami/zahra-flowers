# Implementation Plan: Delivery Time Slots and Delivery Fee

**Branch**: `012-delivery-slots-fee` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/012-delivery-slots-fee/spec.md`

## Summary

Customers choose Morning, Afternoon or Evening for their delivery date, and every order carries a
store-wide delivery fee:
- Each slot has a daily capacity. Full, switched-off and too-late slots can't be chosen, and a
  day with no slot left is unavailable in the calendar.
- For today, a slot can be booked until 2 hours before it starts. This replaces the 2 pm
  same-day cut-off of 007 (clarification Q1).
- Placing an order checks the slot again under a row lock, so a slot never takes more orders than
  its capacity, even when customers race for the last place.
- The cart, the review page and every order view show Subtotal, Delivery fee and Total. Orders
  store all three plus the slot and its times, so later changes never rewrite them.
- Staff edit slot times, capacity, on/off and the fee on a new admin Delivery page, which also
  shows the next 7 days' bookings. The admin order list shows and filters by slot.

Technical approach:
- **Data** (R1, R6, R10): new tables `delivery_slots` (three rows keyed by an enum) and
  `delivery_settings` (one row: fee, version), both filled by the migration. `orders` gains
  `subtotal_minor`, `delivery_fee_minor`, `delivery_slot`, `slot_start_minute`,
  `slot_end_minute` with CHECKs (`total = subtotal + fee`, slot fields all-or-nothing);
  `checkout_drafts` gains `delivery_slot`.
- **Rules** (R2, R3, R6): pure `delivery-slots.ts` (`slotStatus`, `dayStatus`,
  `SAME_DAY_LEAD_MINUTES`, the new `deliveryWindow`) and `order-pricing.ts` (`orderTotals`), unit
  tested. Bookings are counted from orders (non-cancelled), never stored.
- **Placement** (R4, R5, R7): inside `placeOrder`'s transaction, lock settings (`FOR SHARE`) and
  the slot row (`FOR UPDATE`), compare the reviewed fee and times, count bookings, then take
  stock and create the order. A full slot clears the draft's slot and redirects to the form with
  a notice; a changed fee or time refreshes the summary like a changed cart.
- **Checkout UI** (R8): a radio-card slot field driven by an availability map for the whole date
  window (instant with JavaScript, server-checked without it); the calendar disables full days.
- **Admin** (R9, R11, R12): `/admin/delivery` with one versioned form; a restore-over-capacity
  warning in the status confirmation; `date` and `slot` filters on the order list.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: all existing:
- Next.js 16.4.6 (Server Actions, `redirect`, `refresh`) and React 19.3.0
- next-intl 4 (ICU lists and plurals, `useFormatter` / `getFormatter` for times and money)
- Prisma 7.10 (interactive transactions, enums, parameterized `$queryRaw`)
- Zod 4, Tailwind CSS 4.3.3, shadcn/ui (`RadioGroup` not needed: native radios styled as cards),
  react-day-picker 10.0.2 (`disabled` matchers and `modifiers`)

**No new runtime dependency.**

**Storage**: PostgreSQL 17 through Prisma. One migration, `delivery_slots_fee`
([data-model.md](./data-model.md) §1): the enum, two tables with their starting rows, new order and
draft columns with a backfill, CHECKs and one index.

**Testing**:
- **Vitest**: new `delivery-slots.test.ts`, `order-pricing.test.ts`,
  `delivery-settings-input.test.ts`; extended `delivery-date`, `order-rules`
  (`diffReviewedDelivery`), `order-status-rules` (`slotOverflowOnRestore`), `checkout-schema`
  (`deliverySlot`) and `messages-parity`.
- **Playwright**: new `delivery-slots.spec.ts` (US1, including no-JS), `slot-capacity.spec.ts`
  (US2, with the concurrent last-place race for SC-001), `delivery-fee.spec.ts` (US3),
  `admin-delivery.spec.ts` (US4, including no-JS and stale save) and
  `admin-order-slot-filter.spec.ts` (US5). The ones that change settings run in the serial
  `catalog-mutating` project and restore defaults. Global setup sets every slot to capacity 999 so
  the existing checkout specs never fill a slot (R13). The checkout helper chooses a slot. Each
  new spec runs axe in both locales.

**Target Platform**: modern evergreen browsers (e2e on Chromium), phones from 360 px up, a Node
server on Vercel.

**Project Type**: web application (one Next.js app).

**Performance Goals**:
- SC-002: the slot choice adds one tap to checkout; availability changes with the date without a
  request (R8).
- The checkout page adds two small reads (3 slot rows, 1 settings row) and one `groupBy` over at
  most 61 days × 3 slots, served by the new index.
- Placement adds two primary-key row locks and one indexed count to a transaction that already
  locks the user and product rows.

**Constraints**:
- Everything works without JavaScript: the slot radios, the admin Delivery form, the order
  filters (R8, R9, R12).
- No `.bind()` on Server Actions; locale in a hidden field.
- Money only as integers in minor units and shown through `Price` / `formatStorePrice`; the fee
  is computed on the server and only compared, never trusted, from the form.
- Times only through the locale formatter with `numberingSystem: "latn"`.
- Logical (RTL-safe) classes only; raw SQL only parameterized.
- The seed stays create-only and doesn't touch delivery settings (rows come from the migration).
- Read `node_modules/next/dist/docs/` before relying on `redirect` and `refresh` inside Server
  Actions (AGENTS.md).

**Scale/Scope**:
- Three fixed slots, one fee, tens of orders a day.
- One migration; three new pure modules (`delivery-slots.ts`, `order-pricing.ts`,
  `delivery-settings-input.ts`) and one server-only store (`delivery-settings-store.ts`).
- One new route and Server Action (`/admin/delivery`, `saveDeliverySettingsAction`).
- New components: `DeliverySlotField`, `DeliveryCharges`, `DeliverySlotText`,
  `DeliverySettingsForm`, `DeliveryBookingsTable`.
- Changes to `delivery-date.ts`, `format.ts`, `checkout-schema.ts`, `order-rules.ts`,
  `order-store.ts`, `localize-order.ts`, `order-status-rules.ts`, `order-admin-store.ts`, the
  checkout and review pages and actions, `CartSummary`, `OrderSummary`, `PlaceOrderForm`,
  `DeliveryDateField`, the order pages, `AdminNav`, the admin order list, filters, detail and
  status form, and both message files.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | Slot names, reasons, hints, fee lines, admin labels and errors are keys in both message files (R14). Times and dates use the locale formatter with Western digits; amounts use `Price`. Slot cards and the bookings table use logical classes; axe runs in both locales. No new bilingual database text: slot names are fixed translated labels. | ✅ |
| II. Type safety & validation | No `any`. `deliverySlot`, the admin times, capacity and fee are Zod-validated on the server (Arabic digits normalized). The fee and totals are computed on the server from the database; the hidden snapshot is only compared. CHECKs back the ranges and `total = subtotal + fee`. | ✅ |
| III. Mobile-first UX | Slot cards stack on phones; the bookings table scrolls in its own box. Pending states come from existing form `isPending`, `SubmitButton` and `PendingLinkIndicator` (no `loading.tsx`, as for the other checkout and admin routes). Every failure has a translated, actionable message: choose another slot, the new fee, the field to fix. Unavailable slots show the reason as text, not color. | ✅ |
| IV. Tested commerce logic | Delivery date and slot validation, the fee and total calculation, and order creation are named here. `slotStatus`, `dayStatus`, `deliveryWindow`, `orderTotals`, `diffReviewedDelivery`, `slotOverflowOnRestore` and the admin input schema are pure and unit-tested; capacity under concurrency and the fee snapshot are tested end to end against PostgreSQL. | ✅ |
| V. Extensible scope | Delivery time slots are listed as a future phase; this is their own spec, so building them is allowed. The fee goes through one `orderTotals`, so coupons or per-area fees can plug in later; nothing is built for them now (no per-area table, no free-delivery threshold). | ✅ |
| VI. Secure by default | `/admin/delivery` calls `requireAdmin`; its action calls `authorizeAdminAction` first. Customer actions take the user from the session only. Placement locks rows so capacity can't be exceeded by racing. Raw SQL (`FOR SHARE`, `FOR UPDATE`) is parameterized. Logs carry admin, user and order ids only. | ✅ |
| VII. Garden design & content | New UI uses shadcn/ui pieces (`Card`, `Alert`, `Badge`, `Button`, `Input`, `Label`) with theme tokens, `label-caps`, `rounded-sm`, 150–200 ms transitions. No new imagery; no occasion or content changes. | ✅ |
| VIII. Single currency & integer prices | The fee is an integer in minor units of `STORE_CURRENCY`; the 1,000.00 limit is converted with `majorToMinor`; every amount is shown through the locale currency formatter. | ✅ |

**Post-design re-check (after Phase 1)**: still all ✅. The design adds no dependency, no
speculative table and no hard-coded currency. One note for later: Principle V's list of future
phases still names "delivery time slots"; once this feature ships, `/speckit-constitution` can
remove it (PATCH). This plan does not change the
constitution.

## Project Structure

### Documentation (this feature)

```text
specs/012-delivery-slots-fee/
├── plan.md              # This file
├── research.md          # Phase 0: R1–R14
├── data-model.md        # Phase 1: tables, columns, CHECKs, pure rules
├── quickstart.md        # Phase 1: validation guide
├── contracts/
│   ├── routes-and-actions.md
│   └── ui-delivery.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                   # DeliverySlotKey, DeliverySlot, DeliverySettings; Order, CheckoutDraft fields
└── migrations/<timestamp>_delivery_slots_fee/      # tables, rows, backfill, CHECKs, index

src/lib/checkout/
├── delivery-slots.ts            # NEW pure: SAME_DAY_LEAD_MINUTES, slotStatus, dayStatus, availability map
├── order-pricing.ts             # NEW pure: orderTotals
├── delivery-date.ts             # storeDateTime gains minutes; deliveryWindow takes slots; 2 pm rule removed
├── delivery-store.ts            # NEW server-only: readDeliveryConfig, readBookingCounts(range)
├── format.ts                    # formatSlotTime, formatSlotRange; formatCutoffTime removed
├── checkout-schema.ts           # + deliverySlot
├── order-rules.ts               # reviewed snapshot + delivery; diffReviewedDelivery
├── order-store.ts               # draft slot, clearDraftSlot, placeOrder steps 6–9, ORDER_SELECT
├── localize-order.ts            # slot and charges in views
└── action-state.ts              # CheckoutChanges + feeChanged, slotTimesChanged

src/lib/admin/
├── delivery-settings-input.ts   # NEW pure Zod schema for the Delivery page
├── delivery-settings-store.ts   # NEW server-only: versioned save in one transaction
├── order-status-rules.ts        # slotOverflowOnRestore; list query + date, slot
└── order-admin-store.ts         # filters; slot counts for the restore warning

src/app/[locale]/
├── cart/page.tsx                                   # fee in the summary
├── checkout/page.tsx, checkout/actions.ts          # slot field, availability, notices
├── checkout/review/page.tsx                        # slot, charges, redirect without slot
├── orders/…                                        # slot and charges
└── admin/delivery/page.tsx, admin/delivery/actions.ts   # NEW

src/components/
├── checkout/delivery-slot-field.tsx, delivery-charges.tsx   # NEW
├── checkout/delivery-date-field.tsx, checkout-details-form.tsx, order-summary.tsx, place-order-form.tsx
├── cart/cart-summary.tsx
├── orders/delivery-slot-text.tsx                            # NEW; order-confirmation, order-list
└── admin/delivery-settings-form.tsx, delivery-bookings-table.tsx   # NEW; admin-nav, order-list-filters,
                                                                    # admin-order-table, admin-order-detail, order-status-form

messages/en.json, messages/ar.json

tests/unit/   delivery-slots, order-pricing, delivery-settings-input (+ extended existing)
tests/e2e/    delivery-slots, slot-capacity, delivery-fee, admin-delivery, admin-order-slot-filter;
              helpers/checkout.ts (choose a slot), helpers/delivery.ts (reset settings), global-setup.ts
```

**Structure Decision**: the single Next.js app, following the existing split: pure rules in
`src/lib/checkout/` and `src/lib/admin/`, server-only stores beside them, Server Actions next to
their pages, and components under `src/components/{checkout,cart,orders,admin}`.

## Complexity Tracking

No constitution violations to justify.

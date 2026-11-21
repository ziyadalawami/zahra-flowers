# Implementation Plan: Order Status Tracking and Cancellation

**Branch**: `013-order-tracking-cancel` | **Date**: 2026-11-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/013-order-tracking-cancel/spec.md`

## Summary

Orders gain two statuses, Preparing and Out for delivery, between Pending and Delivered. Customers see their order's progress on a four-step timeline and can cancel it themselves while it is Pending:
- Staff still change any status to any other with the existing two-step confirmation (clarification).
- Only cancelling a Pending order returns stock, whoever cancels it. Cancelling a Preparing, Out for delivery or Delivered order doesn't, and the staff confirmation says so (clarification).
- Customers can cancel at any time while Pending, with a confirmation step. A cancellation that loses a race with a staff change is refused with the current status.
- The 5-orders limit counts every open order: Pending, Preparing and Out for delivery (clarification).

Technical approach:
- **Data** (R1, R2): one migration adds `PREPARING` and `OUT_FOR_DELIVERY` to the `order_status` enum, and a NOT NULL `actor` (`STAFF` | `CUSTOMER`) to `order_status_changes`, backfilled as `STAFF`.
- **Rules** (R3, R5): a new pure `src/lib/checkout/order-status.ts` holds the status list, open statuses, `stockEffect` (logic unchanged, now proven for all five), `canCustomerCancel`, `cancelStockNote` and `buildOrderTimeline`, which derives the timeline from `placedAt` and the recorded changes. No timeline table.
- **Writes** (R4): the guarded status change (status in the `WHERE`, stock move, `stock_held`, change row) moves into a shared server-only `applyStatusChange`. Staff and `cancelOrderByCustomer` both use it, so a customer cancel and a staff change on the same order can't both succeed.
- **Customer UI** (R6, R9, R10): an `OrderTimeline` Server Component, a two-step `CancelOrderForm` posting to a new `cancelOrderAction` that redirects back with a `?notice=` (works without JavaScript), notes for Preparing and Out for delivery orders, and two new badge styles.
- **Admin** (R11): the five statuses in the form and the filter, a generalized "won't go back to stock" note, and "Customer" in the history.
- **Limits and caches** (R7, R8): the limit counts open statuses. A customer cancel expires `popularity` and, when a product comes back in stock, the catalog. Slot bookings free themselves (they are counted live).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: all existing:
- Next.js 16.4.6 (Server Actions, `redirect`, `updateTag`) and React 19.3.0 (`useActionState`)
- next-intl 4 (`getFormatter` for times in the store zone, ICU `select` for the optional slot)
- Prisma 7.10 (interactive transactions, enums, guarded `updateMany`)
- Zod 4, Tailwind CSS 4.3.3, shadcn/ui (`Button`, `Card`, `Alert`), lucide-react (`Scissors`, `Truck`, `Check`, `CircleX`)

**No new runtime dependency.**

**Storage**: PostgreSQL 17 through Prisma. One migration, `order_tracking_cancel` ([data-model.md](./data-model.md) §1): two enum values, one new enum, one column with a backfill.

**Testing**:
- **Vitest**:
  - new `order-status.test.ts`: every status pair for stock, customer cancel, the confirmation note, and the timeline examples in data-model §6;
  - extended `order-status-rules.test.ts` (schemas accept five statuses), `order-rules.test.ts` (open-orders limit) and `messages-parity`.
- **Playwright**:
  - new `order-tracking.spec.ts` (US1, US2), covering both locales, no JS and axe;
  - new `order-cancel.spec.ts` (US3): keep, confirm, double submit, stale tab, someone else's order, logged out, no JS, stock and slot count;
  - new `order-cancel-race.spec.ts` (US3): the customer-versus-admin race (SC-002);
  - extended `stock-orders.spec.ts` and `checkout-limits.spec.ts` (US4): staff cancel from Preparing, a mixed sequence checking the SC-003 stock formula, the mixed-status limit;
  - updated `admin-orders.spec.ts` (status list and filter) and `stock-orders.spec.ts` (note rename).

  The specs that create temporary products run in the serial `catalog-mutating` project.

**Target Platform**: modern evergreen browsers (e2e on Chromium), phones from 360 px up, a Node server on Vercel.

**Project Type**: web application (one Next.js app).

**Performance Goals**:
- SC-001: two actions to cancel, each one small form post. Confirm is one transaction that updates one order row and up to 50 product rows.
- The order page adds one indexed read of the order's status changes (tens of rows at most).

**Constraints**:
- Everything works without JavaScript (timeline, cancel, confirmation, notices).
- No `.bind()` on Server Actions; `locale` goes in a hidden field. `redirect` from `@/i18n/navigation`, called outside `try/catch`.
- The user comes from the session only. Someone else's order looks unknown (404).
- Logical (RTL-safe) classes only. Times use the locale formatter in `STORE_TIME_ZONE` with Western digits.
- Logs carry ids, order numbers and statuses only.
- Read `node_modules/next/dist/docs/` on `redirect` and `updateTag` in Server Actions before writing the action (AGENTS.md).

**Scale/Scope**:
- One migration.
- One new pure module (`order-status.ts`) and one new server-only module (`order-status-store.ts`).
- One new Server Action (`cancelOrderAction`) and two new components (`OrderTimeline`, `CancelOrderForm`).
- Changes to:
  - `order-status-rules.ts`, `order-admin-store.ts`, the admin orders action;
  - `order-store.ts` (limit, owner read with changes), `order-rules.ts` (`MAX_OPEN_ORDERS`), `localize-order.ts` (new `localizeOrderTimeline`, customer page only), `log.ts`;
  - `OrderStatusBadge`, `OrderConfirmation`, `OrderStatusForm`, `OrderListFilters`, `AdminOrderDetail`;
  - the order page and both message files.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Check | Status |
|-----------|-------|--------|
| I. Bilingual, full RTL | Status names, timeline labels, the cancel flow, notices and the admin history label are keys in both message files (contracts/ui-order-tracking.md). The timeline uses logical classes and runs right to left in Arabic. Times are formatted by locale with Western digits. axe runs in both locales. No new bilingual database text. | ✅ |
| II. Type safety & validation | No `any`. The new statuses and actor are Prisma enums, so TypeScript catches unhandled cases in `Record<OrderStatusValue, …>` maps. `cancelOrderAction` validates locale, order number and intent on the server and takes the user from the session. The status `WHERE` is the authority: client state is never trusted. | ✅ |
| III. Mobile-first UX | The timeline is vertical on phones. Cancel buttons are full width on phones, with pending labels (`Cancelling…`). Every refusal is translated and actionable ("contact us", the current status). There's no `loading.tsx`: the page is unchanged in that respect, and the post-redirect re-render shows the result. | ✅ |
| IV. Tested commerce logic | Order status changes and stock are commerce logic. `stockEffect` over all 25 pairs, `canCustomerCancel` and `buildOrderTimeline` are pure and unit-tested. The race between a customer cancel and a staff change, and the stock invariant (SC-003), are tested end to end against PostgreSQL. | ✅ |
| V. Extensible scope | Order tracking and customer cancellation aren't listed future phases, and this is their own spec. The status enum and actor enum stay open for later values. Nothing is built for emails, refunds, reasons or partial cancels. | ✅ |
| VI. Secure by default | The customer's cancel is scoped in the same `WHERE` as the status (`order_number`, `user_id`, `PENDING`). Another customer's order or no session behaves like an unknown order. Admin actions still call `authorizeAdminAction` first. Raw SQL: none added. Logs carry ids only (FR-026). | ✅ |
| VII. Garden design & content | New UI uses `Button`, `Card`, `Alert` and the theme tokens (`primary`, `accent`, `leaf`, `muted`), `label-caps` buttons, `rounded-sm`, Lucide icons at 1.25 and 150–200 ms transitions. No imagery or occasion content. | ✅ |
| VIII. Single currency & integer prices | No money is computed or changed. Cancelling doesn't refund (cash on delivery; refunds are out of scope). | ✅ |

**Post-design re-check (after Phase 1)**: still all ✅. The design adds no dependency and no table, and keeps one place for each rule:
- status rules in `order-status.ts`;
- the guarded write in `applyStatusChange`;
- stock in `stock-store.ts`.

## Project Structure

### Documentation (this feature)

```text
specs/013-order-tracking-cancel/
├── plan.md              # This file
├── research.md          # Phase 0: R1–R12
├── data-model.md        # Phase 1: migration, transitions, counts, timeline derivation
├── quickstart.md        # Phase 1: validation guide
├── contracts/
│   ├── routes-and-actions.md
│   └── ui-order-tracking.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                     # OrderStatus + 2 values; StatusChangeActor; OrderStatusChange.actor
└── migrations/<timestamp>_order_tracking_cancel/     # ADD VALUE ×2, CREATE TYPE, ADD COLUMN + backfill

src/lib/checkout/
├── order-status.ts          # NEW pure: ORDER_STATUSES, OPEN_ORDER_STATUSES, TIMELINE_STEPS, orderStatusKey,
│                            #   stockEffect, stockHeldAfter, cancelStockNote, canCustomerCancel, buildOrderTimeline
├── order-status-store.ts    # NEW server-only: applyStatusChange(tx, …), cancelOrderByCustomer
├── order-store.ts           # open-orders count ×2; owner read includes status changes
├── order-rules.ts           # MAX_OPEN_ORDERS
├── localize-order.ts        # status type from order-status.ts; localizeOrderTimeline (customer page only)
└── log.ts                   # cancel events

src/lib/admin/
├── order-status-rules.ts    # imports shared rules; keeps admin schemas, canChangeStatus, slotOverflowOnRestore
└── order-admin-store.ts     # changeOrderStatus → applyStatusChange (actor STAFF); history includes actor

src/app/[locale]/
├── orders/[orderNumber]/page.tsx       # timeline, cancel form or note, ?notice=
├── orders/[orderNumber]/actions.ts     # NEW cancelOrderAction
└── admin/orders/actions.ts             # stockNoRestock

src/components/
├── orders/order-timeline.tsx           # NEW
├── orders/cancel-order-form.tsx        # NEW
├── orders/order-status-badge.tsx, order-confirmation.tsx
└── admin/order-status-form.tsx, order-list-filters.tsx, admin-order-detail.tsx

messages/en.json, messages/ar.json

tests/unit/   order-status (new), order-status-rules, order-rules (extended)
tests/e2e/    order-tracking, order-cancel (new); admin-orders, stock-orders (updated); helpers for setting a status
```

**Structure Decision**: the single Next.js app, following the existing split. The order status rules move to `src/lib/checkout/` because customers and staff now share them (R3). Admin-only schemas stay in `src/lib/admin/`. The Server Action sits next to its page, and components go under `src/components/{orders,admin}`.

## Complexity Tracking

No constitution violations to justify.

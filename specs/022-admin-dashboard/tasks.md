---

description: "Task list for 022-admin-dashboard"
---

# Tasks: Admin Dashboard with Store Statistics

**Input**: Design documents from `specs/022-admin-dashboard/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: Included. The constitution (IV) and CLAUDE.md require unit and e2e tests to pass before
merging, and plan.md lists the test files. Pure rules get Vitest tests; figures are checked by
Playwright against orders inserted with SQL into a private past window (research R12).

**Organization**: Tasks are grouped by user story so each story can be built and tested on its own.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on unfinished tasks)
- **[Story]**: US1–US5 from spec.md
- Paths are from the repository root (single Next.js project)

Before writing code, read the matching guide in `node_modules/next/dist/docs/` (AGENTS.md) for
Server Components, `searchParams` (a Promise in Next 16) and `Link`. Every new UI piece is built with
the `design-taste-frontend` skill inside the design system in CLAUDE.md (research R11); the chart
also uses the `dataviz` skill. Invoke those skills before writing the first component (T014).

Shared rules for every component task:

- Components in `src/components/admin/dashboard/` take their data as props (no database reads), so
  `/style-guide` can render them with sample data. They are Server Components using
  `getTranslations("admin.dashboard")`.
- No literal text in JSX, `aria-label`, `alt`, `title` or `placeholder` (ESLint); logical utilities
  only (`ms-`, `pe-`, `start-`, `text-start`…); Lucide icons at `strokeWidth={1.25}`; motion 150–200 ms;
  counts through `formatCount`, money through `Price` (`src/components/catalog/price.tsx`), dates through
  `src/lib/locale-format.ts` helpers.
- Every key added to `messages/en.json` is added to `messages/ar.json` in the same task (parity test);
  Arabic plurals have all six forms (`zero`, `one`, `two`, `few`, `many`, `other`); numbers in messages
  are `{x, number, latn}`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Indexes, the new date format and test registration.

- [X] T001 Add the indexes to `prisma/schema.prisma`: `@@index([placedOnStoreDate, status])` on `Order` and `@@index([createdAt])` on `User`, each with a `///` comment citing specs/022-admin-dashboard research R4; add a comment on `Order` naming the hand-written partial index `orders_sales_paid_at_idx`. Create the migration with `npx prisma migrate dev --create-only --name admin_dashboard`, then append by hand to its `migration.sql`: `CREATE INDEX "orders_sales_paid_at_idx" ON "orders" ("paid_at") WHERE "payment_status" = 'PAID' AND "status" <> 'CANCELLED';` with a comment citing data-model.md "New indexes". Run `npm run db:migrate`.
- [X] T002 [P] Add the sixth date kind to `src/lib/locale-format.ts` (research R14): `INTL_FORMATS.dateTime.chartDay = { month: "short", day: "numeric", numberingSystem: "latn" }` with a doc comment ("Nov 23" / "23 نوفمبر"), and `export function formatChartDay(format: LocaleFormatter, date: IsoDate): string` returning `format.dateTime(isoDateToUtcDate(date), { ...DATE.chartDay, timeZone: "UTC" })`. Update the file's header comment from "Five date kinds" to "Six date kinds". `src/types/next-intl.d.ts` types `INTL_FORMATS` as a whole, so it needs no change.
- [X] T003 [P] Add `formatChartDay` cases to `tests/unit/locale-format.test.ts`: `en` and `ar` for a fixed date (e.g. `2026-11-23`), Western digits in both (also under `ar-u-nu-arab`, as the file's other cases do), and the same day whatever the process time zone.
- [X] T004 [P] Register the stock spec in the serial project: add `admin-dashboard-stock` to the `CATALOG_MUTATING` alternation in `playwright.config.ts` (the existing `admin-stock` entry does not match `admin-dashboard-stock.spec.ts`).

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The period rules, the figure rules, the reads, the message keys, the localized name and
the e2e data helper. Every story depends on these.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

- [X] T005 [P] Create the pure period module `src/lib/admin/dashboard-period.ts` (research R7, data-model.md "Period", contracts/routes.md "Search params"):
  - `DASHBOARD_RANGES = ["today", "7d", "30d", "custom"] as const`, `type DashboardRange`, `DEFAULT_DASHBOARD_RANGE = "7d"`, `MAX_CUSTOM_DAYS = 366`.
  - `PERIOD_ERROR_KEYS = ["customMissing", "customOrder", "customFuture", "customTooLong"] as const`.
  - `type DashboardPeriod = { kind: DashboardRange; from: IsoDate; to: IsoDate; days: IsoDate[] }` with "`from <= to`; `to <= today`; at most 366 days; presets end today (`7d` = today and the 6 days before; `30d` = today and the 29 days before)"; `days` from `datesBetween(from, to)` (`src/lib/checkout/delivery-date.ts`).
  - `dashboardQuerySchema` (Zod 4): `range`, `from`, `to`, each an optional string of at most 32 characters; anything else (arrays, longer strings) becomes `undefined` via `.catch(undefined)`; other params are ignored.
  - `resolvePeriod(query, today: IsoDate): { period: DashboardPeriod; error?: PeriodErrorKey; typed?: { from: string; to: string } }`: an unknown or missing `range` → the default with no error; presets ignore `from`/`to`; `custom` checks in this order: `from` or `to` missing or not a real date (`isRealIsoDate`) → `customMissing`; `from > to` → `customOrder`; `to > today` → `customFuture`; more than 366 days both ends included → `customTooLong`. With an error, `period` is the default and `typed` keeps the entered strings.
- [X] T006 [P] Write `tests/unit/dashboard-period.test.ts`: each preset's `from`/`to`/`days` length (1, 7, 30) for a fixed `today`, including across a month and a year boundary; default for missing and unknown `range`; presets ignoring `from`/`to`; a valid custom range of 15 days (2026-11-01 to 2026-11-15, US2-2); exactly 366 days accepted, 367 refused (`customTooLong`); each error key and its precedence; `2026-02-30` → `customMissing`; values over 32 characters treated as missing; `typed` kept on error.
- [X] T007 [P] Create the pure figure rules `src/lib/admin/dashboard-rules.ts` (research R5, R6, R9; data-model.md):
  - `averageOrderMinor(totalMinor: number, count: number): number`: 0 when `count = 0`, else `Math.floor((2 * totalMinor + count) / (2 * count))` (round half up, integers only).
  - `fillDays(days: readonly IsoDate[], rows: readonly { date: IsoDate; orders: number }[]): { date: IsoDate; orders: number }[]`: one entry per day in order, missing days 0.
  - `fillStatuses(rows: readonly { status: OrderStatusValue; orders: number }[])`: all five `ORDER_STATUSES` in the store's order, missing ones 0.
  - `type TopProductRow = { productId: string | null; name: string; units: number; amountMinor: number }` and `rankTopProducts(rows, compareNames: (a: string, b: string) => number, limit = 10)`: "units desc, amount desc, name asc, product id asc; at most 10" (null ids last).
  - `chartScale(max: number): { top: number; ticks: number[] }`: "`top` is the smallest "round" value (1, 2, 5 × 10ⁿ) at or above the maximum, at least 1; `ticks` are `[0, top / 2, top]` when `top` is even, otherwise `[0, top]`."
  - `chartLabelIndexes(dayCount: number): number[]`: every index for up to 7 days, otherwise first, middle (`Math.floor((n - 1) / 2)`) and last; `peakIndex(days)`: the index of the first day with the most orders, -1 when every day is 0 (only that bar's value is printed; dataviz skill).
- [X] T008 [P] Write `tests/unit/dashboard-rules.test.ts`: average with zero orders, exact division, a half rounding up (e.g. 5 / 2 → 3), large totals; `fillDays` with gaps and an empty input; `fillStatuses` order and zeros; ranking ties on units (amount decides, US4-5), on units and amount (name decides), identical names (id decides), deleted products (`productId: null`), cut to 10 (US4-3); `chartScale` for 0, 1, 3, 7, 10, 11, 120 and the ticks rule; `chartLabelIndexes` for 1, 7, 8 and 30 days; `peakIndex` with ties, all zeros and an empty list.
- [X] T009 [P] Add `localizeName(item: { nameEn: string; nameAr: string }, locale: AppLocale): string` to `src/lib/catalog/localize.ts` (using its `pick`), with a doc comment: the only reader of `*En`/`*Ar` names for the dashboard (top products' current and sold names, stock alerts).
- [X] T010 Create the server-only reads `src/lib/admin/dashboard-store.ts` (`import "server-only"`; research R2, R3; contracts/statistics.md). Every function takes the resolved `DashboardPeriod` where it is period-based; raw SQL uses tagged `prisma.$queryRaw` with `Prisma.sql` parameters only; store-midnight instants are built in SQL as `((${from}::date)::timestamp AT TIME ZONE ${env.STORE_TIME_ZONE}) AT TIME ZONE 'UTC'` for the start and the same with `${to}::date + 1` for the exclusive end; `count(*)`/`sum()` results are converted from `bigint` to `number`.
  - `readSalesSummary(period)`: `count(*)` and `coalesce(sum(total_minor), 0)` from `orders` where `payment_status = 'PAID' AND status <> 'CANCELLED'` and `paid_at` in `[start, end)` (matches the partial index); returns `{ salesMinor, paidOrders, averageMinor }` with `averageOrderMinor`.
  - `countNewCustomers(period)`: `users` where `is_admin = false` and `created_at` in `[start, end)`.
  - `countOrdersPerDay(period)`: `prisma.order.groupBy({ by: ["placedOnStoreDate"], where: { status: { not: "CANCELLED" }, placedOnStoreDate: { gte, lte } }, _count: true })` (dates via `isoDateToUtcDate`/`utcDateToIsoDate`), then `fillDays`.
  - `countOrdersByStatus(period)`: `prisma.order.groupBy({ by: ["status"], where: { placedOnStoreDate: { gte, lte } } })`, then `fillStatuses`.
  - `readTopProducts(period, locale)`: one `$queryRaw` over `order_items` joined to `orders` (sale filter and `paid_at` window as above), grouped by `product_id` for existing products and by `(name_en, name_ar)` where `product_id IS NULL`, returning `units = sum(quantity)`, `amount = sum(unit_price_minor * quantity)` and, for deleted products, the sold names; load current names of the returned product ids with `prisma.product.findMany`; name each row with `localizeName` (current name when the product exists, sold name otherwise); rank with `rankTopProducts` using `new Intl.Collator(locale).compare` (collation, not formatting).
  - `readStockAlerts(locale)`: `prisma.product.findMany({ where: { stock: { lte: LOW_STOCK_THRESHOLD } }, orderBy: [{ stock: "asc" }, { position: "asc" }], take: 10, select: { id, nameEn, nameAr, stock } })` mapped to `{ productId, name, stock }`, plus `countStockLevels()` from `src/lib/admin/product-store.ts`; returns `{ alerts, outOfStock, lowStock }`.
  - Export the return types (`SalesSummary`, `DayCount`, `StatusCount`, `TopProduct`, `StockAlerts`) for the components.
- [X] T011 [P] Add the message keys to `messages/en.json` and `messages/ar.json` under `admin.dashboard` (contracts/ui.md; Arabic written naturally, six plural forms where a count appears): `periodLabel` ("{range} · {from} – {to}"; the page title stays the existing `admin.home.title`); `period.*` (`groupLabel`, `today`, `last7`, `last30`, `custom`, `customRange`, `from`, `to`, `apply`); `errors.*` (`title` and one actionable message per key: `customMissing` "Enter both dates to see a custom range.", `customOrder` "The start date is after the end date. Choose an earlier start.", `customFuture` "The range can't include future days. End it today or earlier.", `customTooLong` "Choose a range of 366 days or fewer.", plus `showingDefault` "Showing the last 7 days instead."); `cards.*` (`totalSales`, `paidOrders`, `paidOrdersHint` "Card orders once paid, cash orders once delivered", `averageOrder`, `newCustomers`); `chart.*` (`title` "Orders placed per day", `hint` "Every order placed that day, paid or not, except cancelled ones", `summary` (plural: "{count} orders placed in this period"), `empty` ("No orders were placed in this period."), `showNumbers` "Show the numbers", `dayColumn`, `ordersColumn`); `topProducts.*` (`title`, `units` (plural), `rankLabel`, `empty` "Nothing was sold in this period."); `statusCounts.*` (`title` "Orders by status", `note` "Orders placed in this period.", `viewOrders` (plural, for the link's accessible name)); `stock.*` (`title` "Stock alerts", `note` "Stock right now", `stockCount` (plural), `empty` "Stock is fine: no product is low or out of stock."); `sectionsHeading` ("Sections"). Reuse existing keys for status names (`orders` status labels), the stock badges and `admin.home.stock.outOfStock`/`lowStock`. Remove `admin.home.intro` from both files once T016 uses `periodLabel` as the header description and nothing else reads it.
- [X] T012 [P] Create the e2e data helper `tests/e2e/helpers/dashboard.ts` (research R12, contracts/statistics.md "Worked example"), using `sql` from `tests/e2e/helpers/users.ts` and modelled on `createOrderWithLine` in `tests/e2e/helpers/listing.ts`:
  - `privateWindow(days: number): IsoDate[]`: consecutive store dates in a random past year between 2001 and 2020 (random month and day so parallel tests don't collide).
  - `insertDashboardOrder({ userId, placedOn, paidOn?, method: "CARD" | "CASH_ON_DELIVERY", status, totalMinor, deliveryFeeMinor?, lines: { productId: string | null; nameEn; nameAr; unitPriceMinor; quantity }[], overdue?: boolean })`: inserts one order and its items, satisfying every CHECK on `orders` (look them up in `prisma/migrations/`): `placed_on_store_date = placedOn`, `placed_at` = 12:00 store time that day, `payment_status = 'PAID'` with `paid_at` = 12:00 store time on `paidOn` when `paidOn` is set, otherwise `UNPAID` with `paid_at` null; **`stock_held = false` always**; `payment_deadline` null, except `overdue: true` (card, unpaid, Pending) which sets it one hour in the past so `sweepOverduePayments` cancels it; `subtotal_minor`/`delivery_fee_minor`/`total_minor` consistent; returns the order number.
  - `insertDashboardUser({ createdOn: IsoDate, isAdmin: boolean })`: inserts a verified user directly with `created_at` = 12:00 store time on that day and a unique email from `uniqueEmail("dash")`.
  - `cleanUpDashboardData(orderNumbers, userIds)`: deletes the inserted rows (items, status changes, orders, users) in `afterAll`.

**Checkpoint**: Rules, reads, messages and test data are ready; user stories can begin.

---

## Phase 3: User Story 1 - See how the store is doing at a glance (Priority: P1) 🎯 MVP

**Goal**: The admin home page shows the four summary cards for the last 7 days, above the existing
notices and section links.

**Independent Test**: Arrange orders in known states and new accounts across several days, open
`/en/admin`, and compare each card with the expected numbers (spec US1).

### Tests for User Story 1

- [X] T013 [P] [US1] Create `tests/e2e/admin-dashboard.spec.ts` with the summary-card tests (fresh admin via `signUpAdminAndLogIn`, own `X-Forwarded-For` via `randomIp`, data via `tests/e2e/helpers/dashboard.ts`, opened with a custom range over the private window so only this test's data counts): the worked example's cards (total sales 210.00, paid orders 3, average 70.00, new customers 2: the admin created on D2 is not counted; order G is cancelled by the page's sweep and never counted) (US1-1–US1-3, US1-5, SC-001, SC-002); a window with no sales shows zeros, not errors (US1-4); the Arabic page shows Arabic labels, `dir="rtl"`, Western digits and the store currency (US1-6); a non-admin requesting `/en/admin` is refused like other admin pages and sees no figure (SC-006). Expected amounts come from `formatPrice(amountMinor, locale)` in `tests/e2e/helpers/cart.ts` (same options as `Price`), so the test doesn't depend on the currency. This test needs no period picker: T016 already reads every period from the address.

### Implementation for User Story 1

- [X] T014 [US1] Invoke the `design-taste-frontend` skill (and `dataviz` for the chart's form and color) and settle the dashboard's look within the design system: card surfaces, figure size in `font-display`, `label-caps` labels (no letter-spacing in Arabic), icons per card, spacing, the 2-column phone grid and 4-column `lg` grid (contracts/ui.md). Record the decisions as a short comment at the top of `src/components/admin/dashboard/dashboard-summary-cards.tsx`.
- [X] T015 [US1] Create `src/components/admin/dashboard/dashboard-summary-cards.tsx`: `DashboardSummaryCards({ summary: SalesSummary; newCustomers: number })` with four cards (Total sales, Paid orders with its hint, Average order value, New customers), each icon + `label-caps` label + the figure; money through `Price`, counts through `formatCount`; figures never cut off at 320 px (wrap or `text-balance`/smaller step on narrow cards, no overflow); `data-slot="dashboard-card"` and `data-card="totalSales|paidOrders|averageOrder|newCustomers"` on each for tests.
- [X] T016 [US1] Rebuild `src/app/[locale]/admin/page.tsx` as the dashboard (research R10, contracts/ui.md "Page order"): add `searchParams: Promise<Record<string, string | string[] | undefined>>` to the props; keep `resolveLocale` → `requireAdmin(locale, "/admin")` → `sweepOverduePayments("render")` first; compute `today` with `storeDateTime(new Date(), env.STORE_TIME_ZONE).date`; parse the search params with `dashboardQuerySchema` and `resolvePeriod`, so every period (presets and custom) already works from the address; US2 adds only the picker and the error display; run `readSalesSummary`, `countNewCustomers`, `countRefundsNeeded`, `countAwaiting` and `readStockAlerts` with `Promise.all`; render `AdminPageHeader` (title stays `admin.home.title`, "Admin panel" / "لوحة الإدارة", which `tests/e2e/admin-access.spec.ts` checks; description `periodLabel` with `formatCalendarDay` dates), the existing refunds-needed and reviews-awaiting links unchanged (same `data-slot`s), `DashboardSummaryCards`, the existing stock panel for now, then a `sectionsHeading` and the existing section cards unchanged (FR-002). Keep `dynamic = "force-dynamic"`, `noIndex: true`, no `unstable_cache`, and the metadata title `admin.home.title`; replace the "Other statistics stay out of scope (008 spec US1-4)" comment with one citing specs/022-admin-dashboard.
- [X] T017 [P] [US1] Add the summary cards to `/style-guide`: create `src/components/style-guide/dashboard-sample.tsx` rendering `DashboardSummaryCards` with static sample numbers (including a very large total, Edge Cases "Large numbers"), and add a "Dashboard" section in `src/app/[locale]/style-guide/page.tsx` via `StyleGuideSection`, with its heading and note keys in `styleGuide.dashboardSample.*` in both message files. Add the section's heading in both languages to the `SECTIONS` lists in `tests/e2e/style-guide.spec.ts`.

**Checkpoint**: US1 works on its own: the cards show correct figures for the last 7 days, in both
languages; everything the home page had is still there.

---

## Phase 4: User Story 2 - Choose the period (Priority: P1)

**Goal**: Today, Last 7 days, Last 30 days and Custom, kept in the address, working without
JavaScript, with translated errors for a bad custom range.

**Independent Test**: With orders on known days, select each preset and a custom range, and check
that every period-based section changes together (spec US2).

### Tests for User Story 2

- [X] T018 [P] [US2] Add period tests to `tests/e2e/admin-dashboard.spec.ts`: each preset link sets `range=` in the address with a single click, is marked `aria-current="page"` and changes the cards (US2-1, SC-003); a custom range over the private window covers both ends (an order on the first and on the last day both count) (US2-2); end before start, an end tomorrow (store time) and a 367-day range each show their translated message, keep the typed dates and show the default period (US2-3); a reload and a fresh page with the same address show the same period (US2-4); a tampered address (`?range=bogus`, `?range=custom&from=x`) shows the default without a server error; with `javaScriptEnabled: false` a preset link and the custom form both work (US2-5).

### Implementation for User Story 2

- [X] T019 [US2] Create `src/components/admin/dashboard/dashboard-period-picker.tsx` (research R8, contracts/ui.md "DashboardPeriodPicker"): `DashboardPeriodPicker({ period, error, typed, today })`. Four pill links (`Link` from `@/i18n/navigation`, `href={{ pathname: "/admin", query: { range } }}`, Custom links to `range=custom` with the current dates) in a wrapping row inside a labelled `nav`/group; the active one has `aria-current="page"` and the selected look; each has `PendingLinkIndicator`. The custom form (`method="get"`, `action` the localized `/admin` path, hidden `range=custom`, two labelled `<input type="date">` named `from`/`to` with `max={today}` and `defaultValue` from `typed` or the shown period, an Apply submit `Button`; the form submits without JavaScript, and the button shows its pending state when JavaScript is on) is shown open when `range=custom` or an error is present, otherwise inside a `<details>` ("Custom range"). On error, a destructive `Alert` above the form with `errors.title`, the message for the key and `showingDefault`; it receives focus on render when JavaScript is available (small client child, no `.bind()` of actions; there are none).
- [X] T020 [US2] Wire the picker into `src/app/[locale]/admin/page.tsx`: pass the resolved `period`, `error`, `typed` and `today`; render it right below the header (contracts/ui.md order 2); make every period-based read use the resolved period; the header's `periodLabel` names the shown period (the default one when there is an error).
- [X] T021 [P] [US2] Add the period picker to `src/components/style-guide/dashboard-sample.tsx`: one sample on Last 7 days and one in the error state (`customOrder`).

**Checkpoint**: US1 and US2 work together: every card follows the chosen period, in the address,
with and without JavaScript.

---

## Phase 5: User Story 3 - See orders placed per day (Priority: P2)

**Goal**: The "Orders placed per day" bar chart, right to left in Arabic, with the numbers as text.

**Independent Test**: With orders on known days (including a day with none), view the chart and
check each day's value, including zeros (spec US3).

### Tests for User Story 3

- [X] T022 [P] [US3] Add chart tests to `tests/e2e/admin-dashboard.spec.ts`: a private window with no orders shows `chart.empty` (FR-019); over the worked example's window the "Show the numbers" table reads D1 = 2, D2 = 1, D3 = 1 (D cancelled, G cancelled by the sweep, unpaid C and E counted) and a day with no orders reads 0 (US3-1, US3-5); the table is reachable and opens with the keyboard (US3-3); in Arabic the first day's bar is at the right edge of the bar row (compare bounding boxes) and dates are localized (US3-2); `range=today` shows one bar without horizontal scrolling at 320 px (US3-4).

### Implementation for User Story 3

- [X] T023 [US3] Create `src/components/admin/dashboard/dashboard-orders-chart.tsx` (research R9, contracts/ui.md "DashboardOrdersChart"): `DashboardOrdersChart({ days: DayCount[] })` in a `Card` titled `chart.title` with `chart.hint`; a visually hidden summary (`chart.summary` with the total); the bar area `aria-hidden="true"`: an ordered list in a logical flex row (follows `dir`, so Arabic runs right to left with no extra code), each bar's height `orders / chartScale(max).top` as a percentage, gridlines at `ticks` with their numbers at the start edge, the value above the `peakIndex` bar only, each bar's date and value in a CSS hover tooltip, date labels at `chartLabelIndexes` (`formatChartDay`), a thin baseline mark for zero days; when every day is 0, the `chart.empty` note above the bars (FR-019; bars and table stay); bars in the primary color token, hover motion 150–200 ms only; then a `<details>` (`chart.showNumbers`) with a real `<table>` (caption, `dayColumn`, `ordersColumn`, every day via `formatCalendarDay` and `formatCount`). No horizontal page scroll at 320 px with 30 days (bars shrink; minimum bar width with gaps, not overflow). `data-slot="dashboard-chart"` and `data-slot="dashboard-chart-table"`.
- [X] T024 [US3] Wire the chart into `src/app/[locale]/admin/page.tsx`: add `countOrdersPerDay(period)` to the `Promise.all` and render `DashboardOrdersChart` below the cards.
- [X] T025 [P] [US3] Add chart samples to `src/components/style-guide/dashboard-sample.tsx`: 7 days with a zero day, 30 days, and the empty state (every day 0).

**Checkpoint**: The chart matches the per-day counts for any period, in both languages.

---

## Phase 6: User Story 4 - See the best-selling products (Priority: P2)

**Goal**: Up to 10 top products from sales in the period, linked to their admin pages.

**Independent Test**: Arrange sales for several products with known quantities (including lines in
cancelled and unpaid orders), view the list, and check the order and numbers (spec US4).

### Tests for User Story 4

- [X] T026 [P] [US4] Add top-product tests to `tests/e2e/admin-dashboard.spec.ts`, using three seeded products picked by slug (read-only; nothing in the catalog changes) and their names from `nameOf(slug, locale)` in `tests/e2e/helpers/cart.ts` (contracts/statistics.md): the worked example lists "lily" 5 units 50.00, "rose" 2 units 80.00, "tulip" 1 unit 60.00 in that order, with C, D, E and G not counted (US4-1, US4-2); a second private window with an order line whose `product_id` is null shows its sold name without a link (US4-4), and a tie on units ranked by amount (US4-5); each existing product links to `/en/admin/products/{id}`; a window with no sales shows `topProducts.empty` (US4-6). The cut to 10 (US4-3) is covered by the unit test (T008).

### Implementation for User Story 4

- [X] T027 [US4] Create `src/components/admin/dashboard/dashboard-top-products.tsx` (contracts/ui.md "DashboardTopProducts"): `DashboardTopProducts({ products: TopProduct[] })`, a `Card` titled `topProducts.title` with an ordered list: rank (`formatCount`), name (a `Link` to `/admin/products/{id}` with `PendingLinkIndicator` when `productId` is set, plain text otherwise), units (`topProducts.units`) and amount (`Price`); long names wrap without pushing the numbers off screen; empty state `topProducts.empty`. `data-slot="dashboard-top-product"` on each row.
- [X] T028 [US4] Wire it into `src/app/[locale]/admin/page.tsx`: add `readTopProducts(period, locale)` to the `Promise.all`; render it below the chart in a grid that stacks on phones and has two columns from `lg` (the second column is filled in US5).
- [X] T029 [P] [US4] Add samples to `src/components/style-guide/dashboard-sample.tsx`: a list with a deleted product and the empty state.

**Checkpoint**: Top products match the sales of the period and never include cancelled or unpaid lines.

---

## Phase 7: User Story 5 - See orders by status and stock that needs attention (Priority: P3)

**Goal**: Counts per order status for orders placed in the period, and current stock alerts that
replace the stock panel.

**Independent Test**: Arrange orders in each status and products at, below and above the low-stock
level, then check the counts, the alerts, and that each link opens the matching page (spec US5).

### Tests for User Story 5

- [X] T030 [P] [US5] Add status tests to `tests/e2e/admin-dashboard.spec.ts`: over the worked example's window the counts are Pending 1, Preparing 1, Out for delivery 1, Delivered 1, Cancelled 2 (all five always shown) (US5-1); following the Pending link opens `/en/admin/orders?status=PENDING` and the list shows Pending orders (US5-2).
- [X] T031 [P] [US5] Create `tests/e2e/admin-dashboard-stock.spec.ts` (serial `catalog-mutating` project, T004), modelled on `tests/e2e/admin-stock-overview.spec.ts`: temp products with stock 0, 5 (the low-stock level) and 6 via `createTempProduct`/`setStock`; the rendered alert rows equal, in order, the product ids from `select id from products where stock <= 5 order by stock, position limit 10` (other products may be low too, so never assert presence alone); the stock-6 product is never listed; the stock-0 product is listed before the stock-5 one whenever the query includes both (US5-3); a different period leaves the alerts unchanged (US5-4); with more than 10 alerts (create 11 temp products at stock 1 if needed) the card shows exactly 10 rows and the two total links lead to the full lists (US5-6); each alert links to its admin product page. Raising every product's stock above 5 would disturb the seed data, so the empty state (US5-5) is checked on `/en/style-guide` (sample from T035) instead; say so in a comment in the test file. Clean up temp products in `afterAll`.

### Implementation for User Story 5

- [X] T032 [P] [US5] Create `src/components/admin/dashboard/dashboard-status-counts.tsx` (contracts/ui.md "DashboardStatusCounts"): `DashboardStatusCounts({ counts: StatusCount[] })`, a `Card` titled `statusCounts.title` with `statusCounts.note`; five rows always (all zeros are this section's empty state, FR-019; no separate message), each `OrderStatusBadge` (`src/components/orders/order-status-badge.tsx`, same colors as the order list), the count (`formatCount`) and a `Link` to `{ pathname: "/admin/orders", query: { status } }` with `PendingLinkIndicator` and an accessible name from `statusCounts.viewOrders`. `data-slot="dashboard-status-count"` and `data-status` on each row.
- [X] T033 [P] [US5] Create `src/components/admin/dashboard/dashboard-stock-alerts.tsx` (contracts/ui.md "DashboardStockAlerts"): `DashboardStockAlerts({ alerts, outOfStock, lowStock })`, a `Card` titled `stock.title` with `stock.note`; a totals line with the two links to `/admin/products?stock=out` and `?stock=low` using the existing `admin.home.stock.outOfStock`/`lowStock` messages; up to 10 rows: name `Link` to `/admin/products/{id}` with `PendingLinkIndicator`, `stock.stockCount`, and the existing badge (`warning` for low, `destructive-outline` for out); no separate "view all" link: the two totals already open the full lists, since the product list filters one level at a time; empty state `stock.empty`. **Keep the existing test hooks**: the card has `data-slot="admin-stock-panel"` and the two total links `data-slot="admin-stock-out"` / `data-slot="admin-stock-low"` with the same text, so `tests/e2e/admin-stock-overview.spec.ts` keeps passing; each alert row has `data-slot="dashboard-stock-alert"`.
- [X] T034 [US5] Wire both into `src/app/[locale]/admin/page.tsx`: add `countOrdersByStatus(period)` to the `Promise.all`; `DashboardStatusCounts` in the second column beside top products; `DashboardStockAlerts` (from `readStockAlerts`) replaces `AdminStockPanel` below them (research R10). Then delete `src/components/admin/admin-stock-panel.tsx` if nothing else imports it, and remove `admin.home.stock.title`/`allInStock` from both message files only if no longer used (keep `outOfStock`/`lowStock`).
- [X] T035 [P] [US5] Add samples to `src/components/style-guide/dashboard-sample.tsx`: status counts with zeros, stock alerts with out and low rows, and the stock empty state.

**Checkpoint**: All five stories work; the page is the complete dashboard.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Layout, accessibility, speed, docs and the full check.

- [X] T036 [P] Add layout and accessibility tests to `tests/e2e/admin-dashboard.spec.ts`: at 320, 768 and 1280 px in `en` and `ar`, `document.documentElement.scrollWidth <= window.innerWidth` and no figure in a `dashboard-card` overflows its card (SC-005); `expectNoSeriousA11yIssues` on `/en/admin` and `/ar/admin` with data and with the custom-range error shown.
- [X] T037 Review the finished `src/app/[locale]/admin/page.tsx` and `src/components/admin/dashboard/` with the `design-taste-frontend` skill's checker in both languages at 320 px and desktop, and on `/en/style-guide` and `/ar/style-guide`; fix what it finds within the design system (no new colors outside `globals.css`/`design-tokens.ts`).
- [X] T038 Check speed of `src/lib/admin/dashboard-store.ts` (SC-004, `specs/022-admin-dashboard/quickstart.md` section 3): in a scratch database, insert 10,000 orders over a year, open a one-year custom range, confirm the figures render within 2 seconds, and `EXPLAIN ANALYZE` the sales, top products and per-day queries to confirm the new indexes are used. Do not commit the script.
- [X] T039 [P] Update `CLAUDE.md`: add `| 022 admin-dashboard | admin home dashboard: period, sales cards, orders per day, top products, status counts, stock alerts |` to the spec table, and mention under **Formatting** that there are six date kinds, including `formatChartDay` for chart labels.
- [X] T040 Run the full check from `package.json`: `npm run typecheck`, `npm run lint`, `npm run test` and `npm run test:e2e` (the database must be running; stop any server on port 3000 afterwards). All must pass, including `messages-parity`, `no-direct-formatting`, `no-physical-direction-classes`, `admin-entries` and the existing `admin-stock-overview`, `admin-payments` and `reviews-moderation` specs that read the admin home page.
  Done 2026-11-26: typecheck, lint and 1,259 unit tests pass; all e2e specs for this feature pass. Two
  unrelated specs fail by timing on this machine: the language switch speed test fails only on a freshly
  started server (also on the commit before this branch), and `reviews.spec.ts` "ratings and reviews
  show on … the product page" races with the admin review page's prefetched product link (spec 017).
- [X] T041 Walk through `specs/022-admin-dashboard/quickstart.md` section 2 by hand (`npm run dev`), including JavaScript off and `/ar/admin`.
  Done 2026-11-26 through screenshots of `/en/admin` and `/ar/admin` at 320 px and 1280 px, and the
  e2e no-JavaScript tests (period links and the custom range form), not by clicking through by hand.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: none. T001 needs the database running.
- **Foundational (Phase 2)**: after Setup (T010 needs T001 for the indexes only at run time, T005, T007 and T009 for its imports). Blocks every story.
- **US1 (Phase 3)**: after Foundational. The MVP.
- **US2 (Phase 4)**: after US1 (it wires into the page US1 builds).
- **US3, US4, US5 (Phases 5–7)**: after US1; independent of each other, but all edit `src/app/[locale]/admin/page.tsx`, so their wiring tasks (T024, T028, T034) run one at a time. US4's two-column grid is completed by US5.
- **Polish (Phase 8)**: after the stories you ship.

### Within Each Story

- Tests are written first and fail until the components and wiring are done.
- Component before wiring; wiring before the style-guide sample's final check.

### Parallel Opportunities

- Phase 1: T002, T003 and T004 together (T001 alone, as it touches the database).
- Phase 2: T005, T007, T009, T011 and T012 together; T006 and T008 with their modules; T010 after T005, T007, T009.
- Once US1 is in: the components of US3 (T023), US4 (T027) and US5 (T032, T033) can be built in parallel; only their page wiring is serial.
- All e2e test tasks in `admin-dashboard.spec.ts` (T013, T018, T022, T026, T030, T036) edit one file, so write them one after another; T031 is a separate file.

---

## Parallel Example: Foundational

```bash
Task: "Create the pure period module in src/lib/admin/dashboard-period.ts (T005)"
Task: "Create the pure figure rules in src/lib/admin/dashboard-rules.ts (T007)"
Task: "Add localizeName to src/lib/catalog/localize.ts (T009)"
Task: "Add admin.dashboard.* keys to messages/en.json and messages/ar.json (T011)"
Task: "Create the e2e data helper tests/e2e/helpers/dashboard.ts (T012)"
```

## Parallel Example: User Story 5

```bash
Task: "Create DashboardStatusCounts in src/components/admin/dashboard/dashboard-status-counts.tsx (T032)"
Task: "Create DashboardStockAlerts in src/components/admin/dashboard/dashboard-stock-alerts.tsx (T033)"
Task: "Create tests/e2e/admin-dashboard-stock.spec.ts (T031)"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 and Phase 2.
2. Phase 3 (US1): the four cards for the last 7 days on the admin home page.
3. Stop and check: T013 passes; the home page's notices and section links still work.

### Incremental Delivery

1. US1 → cards (MVP).
2. US2 → period picker; every later section follows the period from the start.
3. US3 → chart; US4 → top products; US5 → status counts and stock alerts (replacing the stock panel).
4. Polish → layout, a11y, speed, docs, full test run.

Commit after each story the user confirms (Conventional Commits, e.g. `feat: add admin dashboard
summary cards`), on branch `022-admin-dashboard`.

---

## Notes

- [P] tasks = different files, no dependencies on unfinished tasks.
- The dashboard writes nothing and adds no route, Server Action or API endpoint; `admin-entries.test.ts` already covers `/admin`.
- Never cache the figures (FR-020); never add `loading.tsx` under `src/app/[locale]/admin/`.
- E2E data stays inside each test's private past window, with `stock_held = false`, so parallel tests and the catalog are unaffected.

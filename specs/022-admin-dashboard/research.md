# Research: Admin Dashboard with Store Statistics

All open points from the Technical Context are settled below. Facts about the existing code were
checked in the repository on 2026-11-26.

## R1. Which orders are sales, and on which day

- **Decision**: a sale is an order with `paymentStatus = PAID` and `status <> CANCELLED`, counted on the
  store-time day of `orders.paid_at`. A period's sales are those with `paid_at` inside the period's
  start and end instants (store midnight of the first day, inclusive, to store midnight after the last
  day, exclusive).
- **Rationale**: `paid_at` is already the moment of payment for both methods. Card orders get it when
  the payment succeeds (`payment-store.ts`); cash orders get it when they move to Delivered, and lose it
  when moved back (`order-status-store.ts`, `cashPaymentAfterStatusChange` in `payment-rules.ts`). The
  CHECK `orders_paid_at_matches` guarantees `paid_at IS NOT NULL` exactly when the order is PAID, and the
  015 migration backfilled older orders. This is exactly clarifications 1 and 2.
- **Alternatives considered**: reading the Delivered time from `order_status_changes` (needs a join and
  duplicates what `paid_at` already holds); counting by `placed_at` (rejected by clarification 2).

## R2. Store days and time zone in queries

- **Decision**: the period is resolved in TypeScript to store calendar dates (`IsoDate`, using
  `storeDateTime`, `addDays` and `datesBetween` from `src/lib/checkout/delivery-date.ts`). Instants are
  produced in SQL from those dates:
  `(($from::date)::timestamp AT TIME ZONE $tz) AT TIME ZONE 'UTC'` (store midnight as a UTC timestamp,
  matching how Prisma stores `timestamp(3)` columns). `$tz` is `env.STORE_TIME_ZONE`.
- **Rationale**: PostgreSQL converts IANA zones exactly, including daylight-saving days; JavaScript has
  no built-in "midnight in zone X" conversion. Placed-day queries need no conversion at all, because
  every order already stores `placed_on_store_date` (a store calendar date set at checkout).
- **Alternatives considered**: computing offsets in JavaScript (error-prone around DST); a date library
  (a new dependency for one conversion).

## R3. How each figure is read

| Figure | Source | Method |
|--------|--------|--------|
| Total sales, paid orders | `orders` | one parameterized `$queryRaw`: `count(*)`, `coalesce(sum(total_minor),0)` for sales paid in the period |
| Average order value | — | pure function from the two numbers above (R6) |
| New customers | `users` | `$queryRaw` count where `is_admin = false` and `created_at` in the period's instants |
| Orders placed per day | `orders` | `prisma.order.groupBy({ by: ["placedOnStoreDate"] })` where status ≠ CANCELLED and the date is in the period; missing days filled with 0 by a pure function |
| Orders by status | `orders` | `prisma.order.groupBy({ by: ["status"] })` where `placedOnStoreDate` is in the period; all five statuses filled by a pure function |
| Top products | `order_items` ⋈ `orders` | `$queryRaw` grouping sale lines by `product_id` (deleted products: by sold name), returning units, item amount, latest sold names; ranked and cut to 10 by a pure function (R5) |
| Stock alerts | `products` | `findMany` where `stock <= LOW_STOCK_THRESHOLD`, ordered `stock asc`, then position; 10 rows plus the existing `countStockLevels()` for the totals |

All six reads run in parallel after `requireAdmin` and `sweepOverduePayments("render")`.

- **Rationale**: Prisma where it can express the query (constitution VI), parameterized raw SQL only for
  the time-zone bounds and the join with sums. No cache (FR-020); the page is already `force-dynamic`.

## R4. Indexes

- **Decision**: one migration adding
  - a partial index for sales: `orders (paid_at) WHERE payment_status = 'PAID' AND status <> 'CANCELLED'`
    (hand-written in the migration, as earlier partial indexes were; noted in the schema comment);
  - `orders (placed_on_store_date, status)` (`@@index` in the schema);
  - `users (created_at)` (`@@index` in the schema).
- **Rationale**: SC-004 (2 seconds with 10,000 orders and a year of history). Existing indexes start with
  `user_id`, `status` or `payment_status`, none with the period columns.

## R5. Top products: grouping, names and ties

- **Decision**: group sale lines by `product_id`; lines whose product was deleted (`product_id` null) are
  grouped by their sold names (`name_en`, `name_ar`). An existing product shows its current localized
  name (through `localize.ts`) and links to `/admin/products/{id}`; a deleted one shows the sold name in
  the page's language, without a link. Ranking (pure `rankTopProducts`): units desc, item amount desc,
  name (locale compare) asc, then product id, so the order is always stable (US4-5). Cut to 10.
- **Item amount** is `sum(unit_price_minor × quantity)` (an integer in SQL); it ignores order discounts
  and delivery fees (spec Edge Cases).
- **Alternatives considered**: always showing the sold name (a renamed product would show an outdated
  name); grouping by name only (two products with the same name would merge).

## R6. Average order value without floating-point money

- **Decision**: `averageOrderMinor(total, count)` returns 0 when `count = 0`, otherwise
  `Math.floor((2 * total + count) / (2 * count))`: round half up on integers (constitution VIII). Unit
  tested, including halves and zero.

## R7. The period in the address

- **Decision**: search params `range=today|7d|30d|custom`, and `from`, `to` (`YYYY-MM-DD`) for custom.
  A Zod schema plus pure `resolvePeriod(query, today)` in `src/lib/admin/dashboard-period.ts` return
  either a period (`{ kind, from, to }`, with `days` listed by `datesBetween`) or the default period plus
  an error key: `customMissing`, `customOrder` (start after end), `customFuture`, `customTooLong`
  (> 366 days). An unknown `range` silently falls back to the default (spec Edge Cases). The default is
  `7d`: today and the 6 days before.
- **Rationale**: a reload or a shared link shows the same period (FR-005); everything is a plain GET, so
  it works without JavaScript.

## R8. Period control without JavaScript

- **Decision**: the presets are links (a row of pill links with `aria-current="page"` on the active one,
  each with `PendingLinkIndicator`); the custom range is a small GET form with two native
  `<input type="date">` fields (`max` = today in store time) and an Apply button, the same pattern as
  the admin order list's date filter (`order-list-filters.tsx`). It carries `range=custom`. An invalid
  custom range shows a translated `Alert` above the figures, keeps the typed dates in the fields, and
  the figures show the default period, with the shown period named in the header.
- **Alternatives considered**: react-day-picker range calendar (needs JavaScript; heavier on phones).

## R9. The chart without a chart library

- **Decision**: a Server Component that draws bars with HTML and CSS: an ordered list of days, each a
  flex column whose bar height is `count / scaleMax` (a percentage). It uses a logical flex row, so in
  Arabic (`dir="rtl"`) the days run right to left with no extra code (FR-013). A pure `chartScale(max)`
  picks a round top value and gridlines (0, half, top). Labels: every day for up to 7 days (month and
  day, research R14), otherwise the first, middle and last day; only the busiest day's value is printed above
  its bar (the `dataviz` skill: label the extreme, never every bar); every bar shows its date and
  value on hover (CSS only, no JavaScript). The same numbers are in a `<details>` disclosure ("Show the numbers") with a real table,
  so keyboard and screen-reader users get them as text (FR-013), also without JavaScript. Bars use the
  theme's primary color token; motion only on hover (150–200 ms).
- **Rationale**: no new runtime dependency (constitution: dependencies must be justified), renders on
  the server, works without JavaScript, follows RTL for free. A bar chart is the right form for counts
  per day (dataviz skill: discrete categories over time with few series).
- **Alternatives considered**: Recharts or a similar library (client-side, a new dependency, extra RTL
  work); inline SVG (needs manual RTL mirroring and text measuring).

## R10. Placement on the admin home page

- **Decision**: `src/app/[locale]/admin/page.tsx` becomes the dashboard. Order on the page: header with
  the period control; the existing notices (refunds needed, reviews awaiting); the four cards; the
  chart; top products and orders by status side by side on wide screens; stock alerts (which replace the
  current stock panel, keeping its two counts and links to `?stock=out` and `?stock=low`); then the
  existing section links under a "Sections" heading (FR-002).
- **Rationale**: figures first, as requested; nothing the home page offers today is lost.
- **Revised 2026-11-26** (user review): the page read as two menus, since the section cards repeated the
  tabs and the "Admin panel" eyebrow linked back to them. The tabs are now the only menu, with Dashboard
  as the first tab; the eyebrow is a plain label; the notices sit in one "Needs attention" strip above
  the period picker; the section cards are gone. The chart scale was also changed (R9 "Chart scale"):
  at most four even steps of 1, 2 or 5 × 10ⁿ, so the busiest day fills most of the chart.

## R11. Design process

- **Decision**: build every new piece with the `design-taste-frontend` skill (as the user asked), within
  the design system in CLAUDE.md: theme tokens, Instrument Serif for the big figures (`font-display`),
  `label-caps` for card labels, Lucide icons at `strokeWidth={1.25}`, existing `Card`, `Alert`,
  `Button` and `Badge`. Use the `dataviz` skill for the chart's form, colors and labels. Every piece is
  added to `/style-guide` with sample data and checked in both languages at 320 px and desktop.

## R12. Tests

- **Decision**:
  - Unit (Vitest): `dashboard-period.test.ts` (presets, custom rules, fallbacks, 366-day limit, store
    "today"), `dashboard-rules.test.ts` (average, day filling, status filling, ranking and ties, chart
    scale).
  - E2E (Playwright): figures are checked against orders and accounts inserted with SQL into a **private
    past window** per test (a custom range of a few days in a random past year, e.g. 2001–2020), so no
    other test's data falls inside it and parallel runs stay deterministic. The stock alerts test changes
    products, so it runs in the serial `catalog-mutating` project.
  - The inserted orders must survive the page's own `sweepOverduePayments` (FR-020) and must not touch
    shared stock: unpaid card orders get `payment_deadline = NULL` (allowed by the 015 CHECK; the sweep
    only picks deadlines at or before now), and every inserted order has `stock_held = false`, so no
    status change returns units to products used by parallel tests. FR-020 itself (an overdue order is
    cancelled before the figures are read) is covered by one extra order with a passed deadline, in the
    worked example.
  - Also: access (non-admin refused), no-JavaScript period switching, axe, and layout at 320/768/1280 in
    both languages.

## R13. Security

- **Decision**: `requireAdmin(locale, "/admin")` stays the first call (`admin-entries.test.ts` already
  lists `/admin`); search params are validated by Zod (R7); raw SQL uses tagged `Prisma.sql` parameters
  only; the page stays `noindex`. The dashboard has no Server Action and writes nothing.

## R14. Date formats on the dashboard

- **Decision**: the period label, the "Show the numbers" table and the chart's first/middle/last labels
  for long periods use the existing `formatCalendarDay` ("Nov 23, 2026" / "23 نوفمبر 2026"). The labels
  under each bar (periods of up to 7 days) and the long-period labels need a shorter form, so
  `INTL_FORMATS.dateTime` gains one sixth kind, `chartDay` (`{ month: "short", day: "numeric",
  numberingSystem: "latn" }`, "Nov 23" / "23 نوفمبر", read with `timeZone: "UTC"` like the other
  calendar dates), with a `formatChartDay(format, date: IsoDate)` helper in
  `src/lib/locale-format.ts`, typed through `INTL_FORMATS` in `src/types/next-intl.d.ts` and unit
  tested in both languages beside the existing format tests.
- **Rationale**: 019 keeps one style per date kind and forbids formatting outside the helpers
  (`no-direct-formatting.test.ts`); a new kind added through the helpers keeps both rules. The full
  date is too long for seven bars at 320 px, and "Nov 23" wraps onto two short lines when a bar is
  narrow.
- **Alternatives considered**: the full date under every bar (overflows on phones); a short weekday
  and day (ICU orders it "23 Mon" in English, which reads poorly; checked while implementing T002);
  day numbers only (ambiguous across a month boundary).

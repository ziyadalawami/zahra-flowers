# Contract: UI

Every piece is built with the `design-taste-frontend` skill (the chart also with the `dataviz` skill),
inside the design system in CLAUDE.md: theme tokens only, `Card`/`Alert`/`Button`/`Badge` from
`src/components/ui/`, `font-display` (Instrument Serif; El Messiri in Arabic) for the large figures,
`label-caps` for small labels (no letter-spacing in Arabic), Lucide icons at `strokeWidth={1.25}`,
logical utilities only, motion 150–200 ms. Phone first; checked at 320, 768 and 1280 px in both
languages. Every piece appears on `/style-guide` with sample data.

## Page order (`src/app/[locale]/admin/page.tsx`)

1. `AdminPageHeader`: the title stays `admin.home.title` ("Admin panel" / "لوحة الإدارة", the name the
   account menu uses and `admin-access.spec.ts` checks); the description names the shown period, e.g.
   "Last 7 days · Nov 20, 2026 – Nov 26, 2026".
2. `DashboardPeriodPicker`.
3. Existing notices: refunds needed, reviews awaiting (unchanged).
4. `DashboardSummaryCards`.
5. `DashboardOrdersChart`.
6. `DashboardTopProducts` and `DashboardStatusCounts`: stacked on phones, two columns from `lg`.
7. `DashboardStockAlerts` (replaces `AdminStockPanel` on this page).
8. "Sections" heading and the existing section link cards (FR-002).

## Components (`src/components/admin/dashboard/`)

### `DashboardPeriodPicker`

- A row of four pill links: Today, Last 7 days, Last 30 days, Custom. The active one has
  `aria-current="page"` and the selected look; each shows `PendingLinkIndicator`. Wraps on phones.
- "Custom" opens nothing by itself: the custom form is always shown below the pills when `range=custom`
  or an error is present; otherwise it is inside a `<details>` ("Custom range") so it works without
  JavaScript.
- Custom form: `method="get"`, hidden `range=custom`, two labelled `<input type="date">` (From, To),
  `max` = today (store time), an Apply submit button with a pending state.
- Error: an `Alert` (destructive) with the message for the key (routes.md), focused when shown.

### `DashboardSummaryCards`

- Four cards in a grid: 2 columns on phones, 4 from `lg`. Each: icon, `label-caps` label, the figure in
  `font-display` (money through `Price`, counts through `formatCount`), never cut off (wraps or scales
  down on narrow cards).
- Labels: Total sales, Paid orders, Average order value, New customers. A one-line hint under "Paid
  orders": "Card orders once paid, cash orders once delivered".

### `DashboardOrdersChart`

- Card titled "Orders placed per day", with a hint "Every order placed that day, paid or not, except
  cancelled ones".
- Bars per day in a logical flex row (right to left in Arabic), heights from `chartScale`, gridlines at
  the ticks with their numbers at the start edge. Values above bars for up to 14 days. Date labels:
  every day for up to 7 days (short weekday and day), otherwise first, middle and last day. Bars for
  zero show as a thin baseline mark.
- `<details>` "Show the numbers" with a table: Day | Orders (all days).
- The bar area is `aria-hidden`; the card has a text summary for screen readers ("{total} orders placed
  in this period").
- Empty (FR-019): when every day is 0, a short note "No orders were placed in this period." is shown
  above the bars; the zero-day baseline marks and the table stay.

### `DashboardTopProducts`

- Card "Top products". An ordered list (1–10): rank, name (link when the product exists), units sold and
  item sales amount. Empty: "Nothing was sold in this period."

### `DashboardStatusCounts`

- Card "Orders by status": five rows, each status badge (same colors as the order list), the count, and
  a link to `/admin/orders?status=…`. A short note: "Orders placed in this period."
- Empty (FR-019): all five rows with 0 are this section's empty state (US5-1 requires every status
  to be shown); no separate message.

### `DashboardStockAlerts`

- Card "Stock alerts", independent of the period (note: "Stock right now"). Totals line with links:
  "{n} out of stock" (`?stock=out`), "{n} low on stock" (`?stock=low`).
- Up to 10 rows: name (link), stock count with an "Out of stock" or "Low stock" badge.
- Empty: "Stock is fine: no product is low or out of stock."

## Messages

All new keys go in `messages/en.json` and `messages/ar.json` under `admin.dashboard.*` (period, cards,
hints, chart, tables, empty states, errors). Arabic plurals use all six forms. Numbers use
`{x, number, latn}`; dates go through `locale-format.ts` helpers: `formatCalendarDay` for the period
label, the table and the first/middle/last chart labels, and the new `formatChartDay` (research R14)
for the short labels under each bar.

## Loading and errors

No `loading.tsx`; period links show `PendingLinkIndicator`; the Apply button shows its pending state.
Failures fall back to the standard admin error page; no figure is shown half-computed.

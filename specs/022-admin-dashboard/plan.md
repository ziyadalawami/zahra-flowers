# Implementation Plan: Admin Dashboard with Store Statistics

**Branch**: `022-admin-dashboard` | **Date**: 2026-11-26 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/022-admin-dashboard/spec.md`

## Summary

The admin home page (`/{locale}/admin`) becomes a dashboard: a period picker (Today, Last 7 days,
Last 30 days, Custom), four cards (total sales, paid orders, average order value, new customers), an
"Orders placed per day" bar chart, top 10 products, orders by status, and current stock alerts, above
the existing notices and section links. Sales are paid, non-cancelled orders counted on the day they
were paid (`orders.paid_at`); the chart and status counts use the day orders were placed
(`placed_on_store_date`). Everything is read fresh on each load through Prisma and parameterized SQL,
with three new indexes; the period lives in the address and works without JavaScript; the chart is
drawn on the server in HTML and CSS, with no new dependency.

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node >= 24

**Primary Dependencies**: Next.js 16.4.6 (App Router), React 19.3, next-intl 4, Tailwind CSS 4.3,
shadcn/ui (radix-ui), lucide-react, Prisma 7.10, Zod 4. No new dependency.

**Storage**: PostgreSQL 17; read-only use of `orders`, `order_items`, `users`, `products`; one migration
adding three indexes (research R4).

**Testing**: Vitest (pure period and figure rules), Playwright with axe (figures in a private past
window, access, no-JS, layout, Arabic).

**Target Platform**: Vercel (Node runtime), modern browsers, JavaScript optional.

**Project Type**: Web application (single Next.js project).

**Performance Goals**: figures within 2 seconds for one year of history and 10,000 orders (SC-004).

**Constraints**: store time zone for every day boundary (`STORE_TIME_ZONE`); integer money; no cache
between loads (FR-020); no `loading.tsx` on admin routes; works without JavaScript; RTL.

**Scale/Scope**: one page, six read queries, six new components, two pure modules, one store module,
one new date format.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How the plan complies | Status |
|-----------|-----------------------|--------|
| I. Bilingual by default | All labels in `admin.dashboard.*` in both message files (six Arabic plural forms); logical utilities; the chart's flex row follows `dir`; numbers, dates and money through `locale-format.ts` and `Price`; product names through `localize.ts` | Pass |
| II. Type safety & server validation | Search params parsed with Zod and pure `resolvePeriod`; no `any`; every figure computed on the server from the database | Pass |
| III. Mobile-first UX | Phone-first grid; pending indicators on period links and Apply; translated, actionable period errors; keyboard-reachable picker and "Show the numbers" table; axe checks | Pass |
| IV. Tested commerce logic | Sale rules, average, day/status filling, ranking and chart scale are pure functions with unit tests; the worked example in contracts/statistics.md is an e2e test | Pass |
| V. Build only what is specified | No exports, visitor analytics, comparisons or goals; no placeholder UI | Pass |
| VI. Secure by default | `requireAdmin` first; read-only; Prisma or tagged `Prisma.sql` parameters only; `noindex`; no new entry point beyond the existing page | Pass |
| VII. Garden design | Existing tokens, fonts, cards and icons; built with the `design-taste-frontend` skill; pieces added to `/style-guide`; no new imagery | Pass |
| VIII. One currency, integer prices | Sums in minor units in SQL; average by integer round-half-up; shown through `Price` | Pass |
| Stack: no unjustified dependency | Chart in HTML/CSS (research R9) | Pass |

Post-design re-check (after Phase 1): unchanged, all pass. No violations, so Complexity Tracking is
empty.

## Project Structure

### Documentation (this feature)

```text
specs/022-admin-dashboard/
├── plan.md              # This file
├── research.md          # Phase 0 (R1–R14)
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   ├── routes.md        # the page, its search params, links out
│   ├── statistics.md    # what each figure counts, worked example
│   └── ui.md            # page order and components
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                                  # @@index orders(placedOnStoreDate, status), users(createdAt)
└── migrations/<timestamp>_admin_dashboard/        # the three indexes (one partial, hand-written)

src/
├── app/[locale]/admin/page.tsx                    # becomes the dashboard (R10)
├── app/[locale]/style-guide/page.tsx              # dashboard samples
├── components/admin/dashboard/
│   ├── dashboard-period-picker.tsx
│   ├── dashboard-summary-cards.tsx
│   ├── dashboard-orders-chart.tsx
│   ├── dashboard-top-products.tsx
│   ├── dashboard-status-counts.tsx
│   └── dashboard-stock-alerts.tsx
├── components/style-guide/dashboard-sample.tsx
├── lib/admin/
│   ├── dashboard-period.ts                        # pure: query schema, resolvePeriod, errors
│   ├── dashboard-rules.ts                         # pure: average, fill days/statuses, rank, chart scale
│   └── dashboard-store.ts                         # server-only: the six reads
├── lib/locale-format.ts                           # chartDay format + formatChartDay (R14)
└── types/next-intl.d.ts                           # types the new chartDay format

messages/en.json, messages/ar.json                 # admin.dashboard.*

tests/
├── unit/dashboard-period.test.ts
├── unit/dashboard-rules.test.ts
├── unit/locale-format.test.ts                     # add formatChartDay cases (en and ar)
├── e2e/admin-dashboard.spec.ts                    # figures, period, no-JS, access, Arabic, layout, axe
├── e2e/admin-dashboard-stock.spec.ts              # stock alerts (catalog-mutating project)
└── e2e/helpers/dashboard.ts                       # private past window, SQL order/user inserts
                                                   # (stock_held false, no deadline unless overdue; R12)
```

### Requirement coverage

| Requirement | Where the design covers it |
|-------------|----------------------------|
| FR-001 access | routes.md "Access"; research R13 |
| FR-002 notices and section links | ui.md page order 3 and 8; research R10 |
| FR-003 periods, store days | research R2, R7; data-model "Period" |
| FR-004 custom range rules, fallback | routes.md search params and error keys; research R7 |
| FR-005 period in the address, no JS | research R7, R8; ui.md `DashboardPeriodPicker` |
| FR-006, FR-007 what is a sale | research R1; statistics.md table and worked example |
| FR-008 total sales | statistics.md; research R3 |
| FR-009 "Paid orders" | statistics.md; ui.md `DashboardSummaryCards` |
| FR-010 average | research R6; data-model "Summary" |
| FR-011 new customers | statistics.md; research R3 |
| FR-012 orders placed per day | statistics.md; research R3, R9 |
| FR-013 chart as text, RTL | research R9; ui.md `DashboardOrdersChart` |
| FR-014 top products | research R5; statistics.md "Ranking and ties"; ui.md `DashboardTopProducts` |
| FR-015 orders by status | statistics.md; routes.md links; ui.md `DashboardStatusCounts` |
| FR-016 stock alerts | research R3; statistics.md; ui.md `DashboardStockAlerts` |
| FR-017 translations, RTL, formatting | Constitution I; ui.md "Messages"; research R14 |
| FR-018 design, phone first, style guide | research R11; ui.md introduction |
| FR-019 empty states | ui.md (each component's empty state) |
| FR-020 fresh figures after the sweep | routes.md "Before reading"; research R3, R12 |
| SC-004 speed | research R4; quickstart step 3 |

**Structure Decision**: the existing single Next.js project. The page, components and pure rules follow
the established split: pure `*-rules.ts`/period module with unit tests, a server-only store, components
per feature folder (`src/components/admin/dashboard/`).

## Phases

- **Phase 0 (research.md)**: sale definition and day, time-zone bounds, query per figure, indexes,
  ranking, rounding, period parsing, no-JS picker, chart without a library, placement, design process,
  tests, security. No open questions remain.
- **Phase 1 (design)**: data-model.md, contracts (routes, statistics with a worked example, UI),
  quickstart.md.
- **Phase 2**: `/speckit-tasks` writes tasks.md.

## Complexity Tracking

No constitution violations.

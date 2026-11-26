# Quickstart: Admin Dashboard

How to check the feature end to end.

## Prerequisites

- `docker compose up -d db`, `npm run db:migrate` (adds the dashboard indexes), `npm run db:seed`.
- An admin account: sign up, verify, then `npm run admin:grant -- you@example.com`.

## 1. Automated checks

```bash
npm run typecheck && npm run lint
npx vitest run tests/unit/dashboard-period.test.ts tests/unit/dashboard-rules.test.ts
npx playwright test tests/e2e/admin-dashboard.spec.ts tests/e2e/admin-dashboard-stock.spec.ts
```

The e2e dashboard tests insert their orders in a private past window and compare every figure with
[contracts/statistics.md](./contracts/statistics.md) "Worked example".

## 2. By hand (`npm run dev`)

1. Open `/en/admin`: the period is Last 7 days; four cards, the chart, top products, orders by status,
   stock alerts, then the section links.
2. Place one cash order and one card order (fake payment) as a customer. On the dashboard: the chart and
   Pending count go up for today; "Paid orders" counts only the card order.
3. In the admin order page, move the cash order to Delivered: "Paid orders" and total sales go up today.
   Cancel the card order: it leaves sales and the chart, and Cancelled goes up.
4. Choose Today, Last 30 days and a custom range; reload and copy the address into another tab: same
   period. Try a custom range ending tomorrow, and one with start after end: translated messages.
5. Turn JavaScript off in the browser and repeat step 4.
6. Switch to `/ar/admin`: Arabic labels, right-to-left chart, Western digits, store currency.
7. Phone width (320 px): no sideways scrolling; figures not cut off.
8. Log in as a non-admin: `/en/admin` is refused.
9. `/en/style-guide` and `/ar/style-guide`: the dashboard pieces appear.

## 3. Speed (SC-004)

With 10,000 orders spread over a year (for example a temporary script inserting into a scratch
database), `/en/admin?range=custom&from=<a year ago>&to=<today>` shows its figures in under 2 seconds.
Check the slowest query with `EXPLAIN ANALYZE` in `psql` if it doesn't.

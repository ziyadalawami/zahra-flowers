import type { IsoDate } from "@/lib/checkout/delivery-date";
import { ORDER_STATUSES, type OrderStatusValue } from "@/lib/checkout/order-status";

/**
 * Pure rules behind the admin dashboard's figures (specs/022-admin-dashboard research R5, R6, R9,
 * data-model.md, contracts/statistics.md). The reads are in `dashboard-store.ts`.
 */

/** Top products and stock alerts show at most this many rows (FR-014, FR-016). */
export const DASHBOARD_LIST_LIMIT = 10;

/** Every day gets a date label for periods up to this many days; longer ones get three. */
export const MAX_DAYS_ALL_LABELS = 7;

/**
 * Average order value in minor units (FR-010): 0 with no sales, otherwise total / count rounded
 * half up, on integers only (constitution VIII).
 */
export function averageOrderMinor(totalMinor: number, count: number): number {
  if (count <= 0) return 0;
  return Math.floor((2 * totalMinor + count) / (2 * count));
}

export type DayCount = { date: IsoDate; orders: number };

/** One entry per day of the period, in order; days without orders are 0 (FR-012). */
export function fillDays(days: readonly IsoDate[], rows: readonly DayCount[]): DayCount[] {
  const byDate = new Map(rows.map((row) => [row.date, row.orders]));
  return days.map((date) => ({ date, orders: byDate.get(date) ?? 0 }));
}

export type StatusCount = { status: OrderStatusValue; orders: number };

/** All five statuses in the store's order, missing ones 0 (FR-015). */
export function fillStatuses(rows: readonly StatusCount[]): StatusCount[] {
  const byStatus = new Map(rows.map((row) => [row.status, row.orders]));
  return ORDER_STATUSES.map((status) => ({
    status,
    orders: byStatus.get(status) ?? 0,
  }));
}

/** `productId` is null for a product deleted since; `name` is then the name it was sold with. */
export type TopProduct = {
  productId: string | null;
  name: string;
  units: number;
  amountMinor: number;
};

/**
 * Best sellers first (FR-014, research R5): units desc, item amount desc, name asc, then product id
 * (deleted products last), so the order never changes between loads (US4-5). At most `limit`.
 */
export function rankTopProducts(
  rows: readonly TopProduct[],
  compareNames: (a: string, b: string) => number,
  limit = DASHBOARD_LIST_LIMIT,
): TopProduct[] {
  return [...rows]
    .sort(
      (a, b) =>
        b.units - a.units ||
        b.amountMinor - a.amountMinor ||
        compareNames(a.name, b.name) ||
        compareIds(a.productId, b.productId),
    )
    .slice(0, limit);
}

function compareIds(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? -1 : 1;
}

export type ChartScale = { top: number; ticks: number[] };

/** At most this many steps between gridlines, so the busiest day fills most of the chart. */
const MAX_CHART_STEPS = 4;

/**
 * The chart's top value and gridlines (data-model.md "Chart scale"): evenly spaced ticks from 0,
 * at most four steps, each step the smallest 1, 2 or 5 × 10ⁿ that fits; the top is the first tick
 * at or above the largest day (at least 1). So 536 orders gives 0, 200, 400, 600, not a 1,000 scale
 * that leaves half the chart empty.
 */
export function chartScale(max: number): ChartScale {
  const steps = (step: number) => Math.max(1, Math.ceil(max / step));
  let step = 1;
  for (let power = 1; steps(step) > MAX_CHART_STEPS; power *= 10) {
    step = [1, 2, 5, 10].map((base) => base * power).find((value) => steps(value) <= MAX_CHART_STEPS) ?? 10 * power;
  }
  const count = steps(step);
  return {
    top: count * step,
    ticks: Array.from({ length: count + 1 }, (_, index) => index * step),
  };
}

/** Which days get a date label: all of them up to 7 days, otherwise the first, middle and last. */
export function chartLabelIndexes(dayCount: number): number[] {
  if (dayCount <= 0) return [];
  if (dayCount <= MAX_DAYS_ALL_LABELS) return Array.from({ length: dayCount }, (_, index) => index);
  return [0, Math.floor((dayCount - 1) / 2), dayCount - 1];
}

/**
 * The one bar whose value is printed (research R9, dataviz: label the extreme, never every bar):
 * the first day with the most orders, or -1 when every day is 0. Other values show on hover and in
 * the table.
 */
export function peakIndex(days: readonly DayCount[]): number {
  let peak = -1;
  for (const [index, day] of days.entries()) {
    if (day.orders > 0 && (peak === -1 || day.orders > days[peak].orders)) peak = index;
  }
  return peak;
}

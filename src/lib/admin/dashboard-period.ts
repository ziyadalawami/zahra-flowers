import { z } from "zod";
import { addDays, datesBetween, isoDateToUtcDate, isRealIsoDate, type IsoDate } from "@/lib/checkout/delivery-date";

/**
 * The admin dashboard's period (specs/022-admin-dashboard FR-003–FR-005, research R7,
 * contracts/routes.md "Search params", data-model.md "Period"). Pure: `today` is the store's
 * calendar date, passed in by the page.
 */

export const DASHBOARD_RANGES = ["today", "7d", "30d", "custom"] as const;
export type DashboardRange = (typeof DASHBOARD_RANGES)[number];

export const DEFAULT_DASHBOARD_RANGE = "7d" satisfies DashboardRange;

/** The longest custom range, both ends included (FR-004). */
export const MAX_CUSTOM_DAYS = 366;

/** Longer search param values are treated as missing (contracts/routes.md). */
const MAX_PARAM_LENGTH = 32;

export const PERIOD_ERROR_KEYS = ["customMissing", "customOrder", "customFuture", "customTooLong"] as const;
export type PeriodErrorKey = (typeof PERIOD_ERROR_KEYS)[number];

/** `from <= to`; `to <= today`; at most 366 days; presets end today. `days` lists every day, in order. */
export type DashboardPeriod = { kind: DashboardRange; from: IsoDate; to: IsoDate; days: IsoDate[] };

const param = z.string().max(MAX_PARAM_LENGTH).optional().catch(undefined);

/** The page's search params; anything unreadable becomes `undefined`, other params are ignored. */
export const dashboardQuerySchema = z.object({ range: param, from: param, to: param });
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

export type ResolvedPeriod = {
  period: DashboardPeriod;
  error?: PeriodErrorKey;
  /** The dates as entered, kept in the form when the custom range is refused. */
  typed?: { from: string; to: string };
};

const DAY_MS = 24 * 60 * 60 * 1000;
const PRESET_DAYS = { today: 1, "7d": 7, "30d": 30 } as const;

function period(kind: DashboardRange, from: IsoDate, to: IsoDate): DashboardPeriod {
  return { kind, from, to, days: datesBetween(from, to) };
}

/** A preset ending today: `7d` is today and the 6 days before. */
export function presetPeriod(kind: Exclude<DashboardRange, "custom">, today: IsoDate): DashboardPeriod {
  return period(kind, addDays(today, 1 - PRESET_DAYS[kind]), today);
}

/** Days from `from` to `to`, both included. */
export function countDays(from: IsoDate, to: IsoDate): number {
  return Math.round((isoDateToUtcDate(to).getTime() - isoDateToUtcDate(from).getTime()) / DAY_MS) + 1;
}

function isRange(value: string | undefined): value is DashboardRange {
  return (DASHBOARD_RANGES as readonly string[]).includes(value ?? "");
}

/**
 * The period to show. An unknown or missing `range` silently gives the default (spec Edge Cases);
 * a refused custom range gives the default plus the error key and the typed dates.
 */
export function resolvePeriod(query: DashboardQuery, today: IsoDate): ResolvedPeriod {
  const range = isRange(query.range) ? query.range : DEFAULT_DASHBOARD_RANGE;
  if (range !== "custom") return { period: presetPeriod(range, today) };

  const typed = { from: query.from ?? "", to: query.to ?? "" };
  const refuse = (error: PeriodErrorKey): ResolvedPeriod => ({
    period: presetPeriod(DEFAULT_DASHBOARD_RANGE, today),
    error,
    typed,
  });
  const { from, to } = query;
  if (!from || !to || !isRealIsoDate(from) || !isRealIsoDate(to)) return refuse("customMissing");
  // ISO dates compare as text.
  if (from > to) return refuse("customOrder");
  if (to > today) return refuse("customFuture");
  if (countDays(from, to) > MAX_CUSTOM_DAYS) return refuse("customTooLong");
  return { period: period("custom", from, to) };
}

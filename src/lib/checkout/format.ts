import type { useFormatter } from "next-intl";
import { SAME_DAY_CUTOFF_HOUR, isoDateToUtcDate, type IsoDate } from "./delivery-date";

/**
 * Display helpers for checkout dates (constitution I: locale-aware formatters only). Works with
 * next-intl's `getFormatter()` (server) and `useFormatter()` (client). Western digits in both
 * languages, like prices and the rest of the site.
 */

type DateFormatter = Pick<ReturnType<typeof useFormatter>, "dateTime">;

/** A stored calendar date, shown as that same day whatever the viewer's time zone. */
export function formatCalendarDate(
  format: DateFormatter,
  date: IsoDate,
  dateStyle: "full" | "long" | "medium" = "full",
): string {
  return format.dateTime(isoDateToUtcDate(date), { dateStyle, timeZone: "UTC", numberingSystem: "latn" });
}

/** The same-day cut-off time ("2:00 PM", "2:00 م"). */
export function formatCutoffTime(format: DateFormatter): string {
  return format.dateTime(new Date(Date.UTC(2000, 0, 1, SAME_DAY_CUTOFF_HOUR)), {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    numberingSystem: "latn",
  });
}

/** When an order was placed, as a date in the store's time zone. */
export function formatPlacedDate(format: DateFormatter, placedAt: Date, timeZone: string): string {
  return format.dateTime(placedAt, { dateStyle: "medium", timeZone, numberingSystem: "latn" });
}

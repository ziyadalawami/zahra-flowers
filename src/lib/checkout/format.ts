import type { useFormatter } from "next-intl";
import { isoDateToUtcDate, type IsoDate } from "./delivery-date";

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

/**
 * A time of day stored as minutes after midnight in store time ("4:00 PM", "4:00 م"), for slot
 * times and same-day hints (specs/012-delivery-slots-fee). Formatted on a fixed UTC day, so the
 * viewer's time zone never shifts it.
 */
export function formatSlotTime(format: DateFormatter, minute: number): string {
  return format.dateTime(new Date(Date.UTC(2000, 0, 1, Math.floor(minute / 60), minute % 60)), {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    numberingSystem: "latn",
  });
}

/** A slot's start and end; callers pass them to the `delivery.timeRange` message. */
export function formatSlotRange(
  format: DateFormatter,
  startMinute: number,
  endMinute: number,
): { start: string; end: string } {
  return { start: formatSlotTime(format, startMinute), end: formatSlotTime(format, endMinute) };
}

/** When an order reached a status, as a date and time in the store's time zone (specs/013 FR-007). */
export function formatStatusTime(format: DateFormatter, at: Date, timeZone: string): string {
  return format.dateTime(at, { dateStyle: "medium", timeStyle: "short", timeZone, numberingSystem: "latn" });
}

/** When an order was placed, as a date in the store's time zone. */
export function formatPlacedDate(format: DateFormatter, placedAt: Date, timeZone: string): string {
  return format.dateTime(placedAt, { dateStyle: "medium", timeZone, numberingSystem: "latn" });
}

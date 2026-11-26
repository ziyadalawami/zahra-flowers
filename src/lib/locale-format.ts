import type { createFormatter, Formats } from "next-intl";
import { isoDateToUtcDate, type IsoDate } from "./checkout/delivery-date";

/**
 * The store's one set of number and date formats (specs/019-admin-customers-formatting FR-014–
 * FR-018, research R7, R8, contracts/formatting.md).
 *
 * - Western digits (0–9) in both languages, everywhere: every format names `numberingSystem:
 *   "latn"`, because the runtime's default for `ar` differs between ICU versions (Node 24 gives
 *   Western digits, older browsers Arabic-Indic ones).
 * - Messages use the named number format `latn` (`{count, number, latn}`), never `#` or a bare
 *   `{count, number}`, which would take the runtime default.
 * - Six date kinds, each with one style everywhere. Arabic dates carry Arabic month names
 *   (يناير … ديسمبر); `dateStyle: "medium"` is avoided because it is numeric in Arabic.
 *
 * Registered as next-intl's global `formats` (`src/i18n/request.ts`, the email translators) and
 * typed in `src/types/next-intl.d.ts`. Components never call `format.number`/`format.dateTime`
 * themselves (`tests/unit/no-direct-formatting.test.ts`).
 */
export const INTL_FORMATS = {
  number: {
    latn: { numberingSystem: "latn" },
  },
  dateTime: {
    /** Every delivery date: "Monday, November 23, 2026" / "الاثنين، 23 نوفمبر 2026". */
    deliveryDate: { weekday: "long", day: "numeric", month: "long", year: "numeric", numberingSystem: "latn" },
    /** Order placed, joined, review dates, coupon expiry: "Nov 23, 2026" / "23 نوفمبر 2026". */
    date: { day: "numeric", month: "short", year: "numeric", numberingSystem: "latn" },
    /** Status changes, payment times: "Nov 23, 2026, 2:05 PM" / "23 نوفمبر 2026، 2:05 م". */
    dateTime: { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", numberingSystem: "latn" },
    /** Slot times, payment deadline: "2:05 PM" / "2:05 م". */
    time: { hour: "numeric", minute: "2-digit", numberingSystem: "latn" },
    /** The footer year. */
    year: { year: "numeric", numberingSystem: "latn" },
    /**
     * The admin dashboard chart's day labels: "Nov 23" / "23 نوفمبر", short enough to wrap under a
     * bar on a phone (specs/022-admin-dashboard research R14).
     */
    chartDay: { month: "short", day: "numeric", numberingSystem: "latn" },
  },
} as const satisfies Formats;

/** The formatter methods the helpers need; `getFormatter`, `useFormatter` and `createFormatter` all provide them. */
export type LocaleFormatter = Pick<ReturnType<typeof createFormatter>, "number" | "dateTime">;

const DATE = INTL_FORMATS.dateTime;

/** A whole number with Western digits and the language's grouping ("1,234"). */
export function formatCount(format: LocaleFormatter, value: number): string {
  return format.number(value, INTL_FORMATS.number.latn);
}

/** A number with exactly `digits` fraction digits ("4.5"), for rating averages. */
export function formatDecimal(format: LocaleFormatter, value: number, digits: number): string {
  return format.number(value, { ...INTL_FORMATS.number.latn, minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** A delivery date (a stored calendar date), the same day whatever the viewer's time zone. */
export function formatDeliveryDate(format: LocaleFormatter, date: IsoDate): string {
  return format.dateTime(isoDateToUtcDate(date), { ...DATE.deliveryDate, timeZone: "UTC" });
}

/** Any other calendar-only date (coupon expiry) in the short date style. */
export function formatCalendarDay(format: LocaleFormatter, date: IsoDate): string {
  return format.dateTime(isoDateToUtcDate(date), { ...DATE.date, timeZone: "UTC" });
}

/** A calendar date under a chart bar ("Nov 23"), the same day whatever the viewer's time zone. */
export function formatChartDay(format: LocaleFormatter, date: IsoDate): string {
  return format.dateTime(isoDateToUtcDate(date), { ...DATE.chartDay, timeZone: "UTC" });
}

/** A moment shown as a date in the given (store) time zone: order placed, joined, reviews. */
export function formatDate(format: LocaleFormatter, at: Date, timeZone: string): string {
  return format.dateTime(at, { ...DATE.date, timeZone });
}

/** A moment shown as date and time in the given (store) time zone. */
export function formatDateTime(format: LocaleFormatter, at: Date, timeZone: string): string {
  return format.dateTime(at, { ...DATE.dateTime, timeZone });
}

/** A moment shown as a time of day in the given (store) time zone. */
export function formatTime(format: LocaleFormatter, at: Date, timeZone: string): string {
  return format.dateTime(at, { ...DATE.time, timeZone });
}

/**
 * A time of day stored as minutes after midnight in store time ("4:00 PM", "4:00 م"), for slot
 * times and same-day hints (specs/012-delivery-slots-fee). Formatted on a fixed UTC day, so the
 * viewer's time zone never shifts it.
 */
export function formatSlotTime(format: LocaleFormatter, minute: number): string {
  return format.dateTime(new Date(Date.UTC(2000, 0, 1, Math.floor(minute / 60), minute % 60)), {
    ...DATE.time,
    timeZone: "UTC",
  });
}

/** A slot's start and end; callers pass them to the `delivery.timeRange` message. */
export function formatSlotRange(format: LocaleFormatter, startMinute: number, endMinute: number): { start: string; end: string } {
  return { start: formatSlotTime(format, startMinute), end: formatSlotTime(format, endMinute) };
}

/** The year of a moment in the given time zone (footer). */
export function formatYear(format: LocaleFormatter, at: Date, timeZone: string): string {
  return format.dateTime(at, { ...DATE.year, timeZone });
}

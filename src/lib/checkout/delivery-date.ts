/**
 * Delivery date rules (specs/007-checkout FR-011, FR-012, research R2). Plain functions with the
 * current time passed in, so the server, the date field and the unit tests share one definition.
 * No Next or Prisma imports.
 *
 * Dates are calendar dates (`YYYY-MM-DD`) in the store's time zone. Day arithmetic works on the
 * calendar date alone (through `Date.UTC`), so daylight-saving changes can never shift a day.
 */

/** A calendar date, `YYYY-MM-DD`. */
export type IsoDate = string;

/** Orders placed before this hour (store time) can be delivered the same day. */
export const SAME_DAY_CUTOFF_HOUR = 14;
/** The latest delivery date is this many days after today, inclusive. */
export const MAX_DELIVERY_DAYS_AHEAD = 60;

export type DeliveryWindow = {
  /** The store's calendar date now. */
  today: IsoDate;
  /** The first day a customer can choose: today before the cut-off, tomorrow from it on. */
  earliest: IsoDate;
  /** The last day a customer can choose. */
  latest: IsoDate;
  /** True before the same-day cut-off. */
  sameDayOpen: boolean;
};

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The store's calendar date and hour (0–23) at `now`. */
export function storeDateTime(now: Date, timeZone: string): { date: IsoDate; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    hour: Number.parseInt(part("hour"), 10) % 24,
  };
}

/** True for a `YYYY-MM-DD` string naming a day that exists (no 30 February). */
export function isRealIsoDate(text: string): boolean {
  const match = ISO_DATE.exec(text);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The calendar date `days` after `date` (negative goes back). */
export function addDays(date: IsoDate, days: number): IsoDate {
  return utcDateToIsoDate(new Date(isoDateToUtcDate(date).getTime() + days * DAY_MS));
}

/** The allowed delivery dates at `now` (FR-011). */
export function deliveryWindow(now: Date, timeZone: string): DeliveryWindow {
  const { date: today, hour } = storeDateTime(now, timeZone);
  const sameDayOpen = hour < SAME_DAY_CUTOFF_HOUR;
  return {
    today,
    earliest: sameDayOpen ? today : addDays(today, 1),
    latest: addDays(today, MAX_DELIVERY_DAYS_AHEAD),
    sameDayOpen,
  };
}

/** True when `date` is a real date inside the window (FR-012). ISO dates compare as text. */
export function isDeliveryDateAllowed(date: string, window: DeliveryWindow): boolean {
  return isRealIsoDate(date) && date >= window.earliest && date <= window.latest;
}

/** Midnight UTC of a calendar date, the value Prisma stores in a `@db.Date` column. */
export function isoDateToUtcDate(date: IsoDate): Date {
  const match = ISO_DATE.exec(date);
  if (!match) throw new RangeError("Expected a YYYY-MM-DD date");
  const [, year, month, day] = match.map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** The calendar date of a `@db.Date` value (Prisma returns midnight UTC). */
export function utcDateToIsoDate(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

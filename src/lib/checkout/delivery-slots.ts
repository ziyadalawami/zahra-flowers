import type { IsoDate } from "./delivery-date";

/**
 * Delivery slot rules (specs/012-delivery-slots-fee FR-001–FR-004, research R2, R3,
 * data-model.md §6). Plain functions with the current store time and the booking counts passed
 * in, so the checkout form, the review page, `placeOrder`, the calendar and the unit tests share
 * one definition. No Next or Prisma imports.
 *
 * Times are minutes after midnight in the store's time zone.
 */

/** Today's slots can be booked until this many minutes before they start (clarification Q1). */
export const SAME_DAY_LEAD_MINUTES = 120;

/** The three fixed slots, in display order (FR-001). Same values as the Prisma enum. */
export const DELIVERY_SLOT_KEYS = ["MORNING", "AFTERNOON", "EVENING"] as const;
export type DeliverySlotKeyValue = (typeof DELIVERY_SLOT_KEYS)[number];

/** The form and URL value of a slot (`morning`), also its message key. */
export type SlotParam = Lowercase<DeliverySlotKeyValue>;

export function slotParam(key: DeliverySlotKeyValue): SlotParam {
  return key.toLowerCase() as SlotParam;
}

/** The slot named by a form or URL value, or null for anything else. */
export function parseSlotParam(value: unknown): DeliverySlotKeyValue | null {
  if (typeof value !== "string") return null;
  return DELIVERY_SLOT_KEYS.find((key) => slotParam(key) === value) ?? null;
}

export type SlotConfig = {
  key: DeliverySlotKeyValue;
  startMinute: number;
  endMinute: number;
  /** Orders per day. */
  capacity: number;
  enabled: boolean;
};

/** The store's calendar date and minutes after midnight now (`storeDateTime`). */
export type StoreNow = { date: IsoDate; minute: number };

export type SlotStatus = "available" | "off" | "tooLate" | "full";

/** The last minute of today at which `slot` can still be booked (FR-003a); may be negative. */
export function slotLastOrderMinute(slot: Pick<SlotConfig, "startMinute">): number {
  return slot.startMinute - SAME_DAY_LEAD_MINUTES;
}

/** True when `slot` can no longer be booked for `date` by time alone. ISO dates compare as text. */
export function isTooLate(slot: Pick<SlotConfig, "startMinute">, date: IsoDate, now: StoreNow): boolean {
  if (date < now.date) return true;
  return date === now.date && now.minute > slotLastOrderMinute(slot);
}

/**
 * Whether `slot` can be booked for `date` (FR-003). Precedence: `off` (a switched-off slot never
 * reads "Fully booked"), then `tooLate`, then `full`. `booked` counts the slot's non-cancelled
 * orders for that date (FR-004). The date range itself is checked by `deliveryWindow`.
 */
export function slotStatus({
  date,
  slot,
  now,
  booked,
}: {
  date: IsoDate;
  slot: SlotConfig;
  now: StoreNow;
  booked: number;
}): SlotStatus {
  if (!slot.enabled) return "off";
  if (isTooLate(slot, date, now)) return "tooLate";
  if (booked >= slot.capacity) return "full";
  return "available";
}

export type DayStatus = "available" | "full" | "closed";

/** A day is available when any slot is, fully booked when none is and one is full (FR-003). */
export function dayStatus(statuses: readonly SlotStatus[]): DayStatus {
  if (statuses.includes("available")) return "available";
  if (statuses.includes("full")) return "full";
  return "closed";
}

/** The lookup key of a booking count. */
export function bookingKey(date: IsoDate, key: DeliverySlotKeyValue): string {
  return `${date}|${key}`;
}

export type BookingCounts = ReadonlyMap<string, number>;

export type SlotStatuses = Record<DeliverySlotKeyValue, SlotStatus>;
export type AvailabilityMap = Record<IsoDate, SlotStatuses>;

/** Every slot's status on every date (research R8): what the checkout form reads. */
export function availabilityMap({
  dates,
  slots,
  counts,
  now,
}: {
  dates: readonly IsoDate[];
  slots: readonly SlotConfig[];
  counts: BookingCounts;
  now: StoreNow;
}): AvailabilityMap {
  const map: AvailabilityMap = {};
  for (const date of dates) {
    const statuses = {} as SlotStatuses;
    for (const slot of slots) {
      statuses[slot.key] = slotStatus({ date, slot, now, booked: counts.get(bookingKey(date, slot.key)) ?? 0 });
    }
    map[date] = statuses;
  }
  return map;
}

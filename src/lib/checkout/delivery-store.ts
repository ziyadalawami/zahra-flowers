import "server-only";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import {
  datesBetween,
  deliveryWindow,
  isoDateToUtcDate,
  utcDateToIsoDate,
  type DeliveryWindow,
  type IsoDate,
} from "./delivery-date";
import { availabilityMap, bookingKey, type AvailabilityMap, type SlotConfig, type StoreNow } from "./delivery-slots";

/**
 * Delivery settings and booking counts as the checkout and the admin panel read them
 * (specs/012-delivery-slots-fee research R1, R3). Never cached, so a staff change shows on the
 * next visit (SC-004). Writes live in `src/lib/admin/delivery-settings-store.ts`.
 */

export type DeliveryConfig = {
  /** The three slots in display order. */
  slots: SlotConfig[];
  feeMinor: number;
  /** For the admin page's stale-save check (FR-020). */
  version: number;
};

export async function readDeliveryConfig(): Promise<DeliveryConfig> {
  const [slots, settings] = await Promise.all([
    prisma.deliverySlot.findMany({
      orderBy: { position: "asc" },
      select: { key: true, startMinute: true, endMinute: true, capacity: true, enabled: true },
    }),
    prisma.deliverySettings.findUnique({ where: { id: 1 }, select: { feeMinor: true, version: true } }),
  ]);
  // The migration inserts these rows; missing ones mean the database wasn't migrated.
  if (slots.length !== 3 || !settings) throw new Error("Delivery settings are missing: run the migrations");
  return { slots, feeMinor: settings.feeMinor, version: settings.version };
}

/**
 * Non-cancelled orders per date and slot from `from` to `to` inclusive (FR-004), keyed by
 * `bookingKey`. One grouped query over the `orders (delivery_date, delivery_slot, status)` index.
 */
export async function readBookingCounts(from: IsoDate, to: IsoDate): Promise<Map<string, number>> {
  const groups = await prisma.order.groupBy({
    by: ["deliveryDate", "deliverySlot"],
    where: {
      status: { not: "CANCELLED" },
      deliverySlot: { not: null },
      deliveryDate: { gte: isoDateToUtcDate(from), lte: isoDateToUtcDate(to) },
    },
    _count: { _all: true },
  });
  const counts = new Map<string, number>();
  for (const group of groups) {
    if (group.deliverySlot) {
      counts.set(bookingKey(utcDateToIsoDate(group.deliveryDate), group.deliverySlot), group._count._all);
    }
  }
  return counts;
}

export type DeliveryAvailability = {
  config: DeliveryConfig;
  window: DeliveryWindow;
  /** The store's date and minute at `now`. */
  storeNow: StoreNow;
  /** Every slot's status on each date read (only dates inside the window). */
  availability: AvailabilityMap;
};

/**
 * Slots, the date window and every slot's status on the given dates (default: the whole window)
 * at `now` (012 research R2, R8). The checkout page reads the whole window; the details action and
 * the review page read one date. Dates outside the window are left out of the map.
 */
export async function readDeliveryAvailability({
  now,
  dates,
}: {
  now: Date;
  dates?: readonly IsoDate[];
}): Promise<DeliveryAvailability> {
  const config = await readDeliveryConfig();
  const window = deliveryWindow(now, env.STORE_TIME_ZONE, config.slots);
  const storeNow = { date: window.today, minute: window.nowMinute };
  const wanted = (dates ?? datesBetween(window.earliest, window.latest)).filter(
    (date) => date >= window.earliest && date <= window.latest,
  );
  const sorted = [...wanted].sort();
  const counts =
    sorted.length > 0 ? await readBookingCounts(sorted[0], sorted[sorted.length - 1]) : new Map<string, number>();
  return {
    config,
    window,
    storeNow,
    availability: availabilityMap({ dates: wanted, slots: config.slots, counts, now: storeNow }),
  };
}

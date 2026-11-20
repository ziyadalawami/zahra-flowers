import "server-only";
import { prisma } from "@/lib/db";
import { addDays, type IsoDate } from "@/lib/checkout/delivery-date";
import { bookingKey, type DeliverySlotKeyValue } from "@/lib/checkout/delivery-slots";
import { readBookingCounts } from "@/lib/checkout/delivery-store";
import type { DeliverySettingsInput } from "./delivery-settings-input";

/**
 * Writes for the admin delivery page (specs/012-delivery-slots-fee FR-016–FR-021, research R10).
 * Reads for customers live in `src/lib/checkout/delivery-store.ts`.
 */

export type SaveDeliverySettingsResult = { ok: true; version: number } | { ok: false; error: "stale" };

/**
 * Saves the fee and the three slots in one transaction, guarded by the settings version: a form
 * opened before someone else's save is refused (FR-020), and nothing is written. Bookings are
 * never touched: a lower capacity keeps existing orders (FR-021).
 */
export async function saveDeliverySettings({ version, feeMinor, slots }: DeliverySettingsInput): Promise<SaveDeliverySettingsResult> {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.deliverySettings.updateMany({
      where: { id: 1, version },
      data: { feeMinor, version: { increment: 1 } },
    });
    if (updated.count === 0) return { ok: false, error: "stale" } as const;
    for (const slot of slots) {
      await tx.deliverySlot.update({
        where: { key: slot.key },
        data: { startMinute: slot.startMinute, endMinute: slot.endMinute, capacity: slot.capacity, enabled: slot.enabled },
      });
    }
    return { ok: true, version: version + 1 } as const;
  });
}

/** Days shown in the admin bookings table, starting today (FR-019). */
export const BOOKINGS_DAYS = 7;

export type DeliveryBookingsDay = { date: IsoDate; booked: Record<DeliverySlotKeyValue, number> };

/** Non-cancelled orders per slot for today and the next six days, in store time. */
export async function readDeliveryBookings(today: IsoDate): Promise<DeliveryBookingsDay[]> {
  const last = addDays(today, BOOKINGS_DAYS - 1);
  const counts = await readBookingCounts(today, last);
  return Array.from({ length: BOOKINGS_DAYS }, (_, index) => {
    const date = addDays(today, index);
    const of = (key: DeliverySlotKeyValue) => counts.get(bookingKey(date, key)) ?? 0;
    return { date, booked: { MORNING: of("MORNING"), AFTERNOON: of("AFTERNOON"), EVENING: of("EVENING") } };
  });
}

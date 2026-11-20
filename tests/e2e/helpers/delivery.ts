import { addDays, type IsoDate } from "../../../src/lib/checkout/delivery-date";
import type { DeliverySlotKeyValue, SlotConfig } from "../../../src/lib/checkout/delivery-slots";
import { resetDeliverySettingsWith } from "./delivery-defaults";
import { sql } from "./users";

// specs/012-delivery-slots-fee tasks T003: arranging delivery settings (parameterized SQL only).
// The settings are global, so specs that change them run in the serial `catalog-mutating`
// project and call `resetDeliverySettings()` afterwards (research R13).

export { DEFAULT_SLOTS } from "./delivery-defaults";

/** Default times, every slot on, the given capacity and no fee. Bumps the version. */
export async function resetDeliverySettings(options: { capacity?: number } = {}): Promise<void> {
  await resetDeliverySettingsWith((text, params) => sql(text, params), options);
}

export async function setSlot(
  key: DeliverySlotKeyValue,
  patch: Partial<Pick<SlotConfig, "startMinute" | "endMinute" | "capacity" | "enabled">>,
): Promise<void> {
  await sql(
    `update delivery_slots
        set start_minute = coalesce($2, start_minute), end_minute = coalesce($3, end_minute),
            capacity = coalesce($4, capacity), enabled = coalesce($5, enabled), updated_at = now()
      where key = $1::"DeliverySlotKey"`,
    [key, patch.startMinute ?? null, patch.endMinute ?? null, patch.capacity ?? null, patch.enabled ?? null],
  );
  await sql("update delivery_settings set version = version + 1, updated_at = now() where id = 1");
}

export async function setDeliveryFee(feeMinor: number): Promise<void> {
  await sql("update delivery_settings set fee_minor = $1, version = version + 1, updated_at = now() where id = 1", [
    feeMinor,
  ]);
}

/**
 * A date `offsetDays` after the store's today (50–60 for capacity tests), far from the dates
 * other specs order for, so their orders never count against a slot.
 */
export function farDate(offsetDays: number, today: IsoDate): IsoDate {
  return addDays(today, offsetDays);
}

/**
 * Cancels every order on a date, so a capacity test starts from an empty day. The far dates are
 * computed from today, so an earlier run on the same day may have left orders there.
 */
export async function clearDeliveryDate(date: IsoDate): Promise<void> {
  await sql("update orders set status = 'CANCELLED' where delivery_date = $1::date and status <> 'CANCELLED'", [date]);
}

/** Non-cancelled orders for a date and slot (FR-004). */
export async function countSlotBookings(date: IsoDate, key: DeliverySlotKeyValue): Promise<number> {
  const [row] = await sql<{ count: string }>(
    `select count(*) from orders
      where delivery_date = $1::date and delivery_slot = $2::"DeliverySlotKey" and status <> 'CANCELLED'`,
    [date, key],
  );
  return Number(row?.count ?? 0);
}

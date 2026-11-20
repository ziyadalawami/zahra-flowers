import type { SlotConfig } from "../../../src/lib/checkout/delivery-slots";

// specs/012-delivery-slots-fee research R13. No Playwright or pool imports, so the global setup
// can use it with its own client.

/** The starting slots (FR-002), with the e2e capacity of 999 so no spec fills a slot by accident. */
export const DEFAULT_SLOTS: readonly SlotConfig[] = [
  { key: "MORNING", startMinute: 540, endMinute: 720, capacity: 999, enabled: true },
  { key: "AFTERNOON", startMinute: 720, endMinute: 960, capacity: 999, enabled: true },
  { key: "EVENING", startMinute: 960, endMinute: 1200, capacity: 999, enabled: true },
];

type Run = (text: string, params?: unknown[]) => Promise<unknown>;

/** Default times, every slot on, the given capacity and no fee. Bumps the version. */
export async function resetDeliverySettingsWith(run: Run, { capacity = 999 }: { capacity?: number } = {}): Promise<void> {
  for (const slot of DEFAULT_SLOTS) {
    await run(
      `update delivery_slots set start_minute = $2, end_minute = $3, capacity = $4, enabled = true, updated_at = now()
        where key = $1::"DeliverySlotKey"`,
      [slot.key, slot.startMinute, slot.endMinute, capacity],
    );
  }
  await run("update delivery_settings set fee_minor = 0, version = version + 1, updated_at = now() where id = 1");
}

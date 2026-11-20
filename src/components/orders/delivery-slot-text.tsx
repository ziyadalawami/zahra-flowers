import { getFormatter, getTranslations } from "next-intl/server";
import type { SlotParam } from "@/lib/checkout/delivery-slots";
import { formatSlotRange } from "@/lib/checkout/format";
import type { OrderSlotView } from "@/lib/checkout/localize-order";

/**
 * "Afternoon, 12:00 PM – 4:00 PM" for a booked or chosen slot (specs/012-delivery-slots-fee
 * FR-009, FR-021, contracts/ui-delivery.md "DeliverySlotText"). Times come from the order's copy,
 * so later staff changes never alter it. Renders nothing for an order without a slot.
 */
export async function DeliverySlotText({ slot, className }: { slot: OrderSlotView | null; className?: string }) {
  if (!slot) return null;
  const t = await getTranslations("delivery");
  const format = await getFormatter();
  const name = t(`slots.${slot.key.toLowerCase() as SlotParam}`);
  const range = t("timeRange", formatSlotRange(format, slot.startMinute, slot.endMinute));
  return (
    <span data-slot="delivery-slot-text" data-slot-key={slot.key} className={className}>
      {t("slotWithTime", { name, range })}
    </span>
  );
}

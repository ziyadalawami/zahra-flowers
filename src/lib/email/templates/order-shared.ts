import { createFormatter } from "next-intl";
import type { SlotParam } from "@/lib/checkout/delivery-slots";
import type { OrderEmailView } from "@/lib/checkout/order-email-view";
import { formatOrderNumber } from "@/lib/checkout/order-rules";
import { formatCount, formatDeliveryDate, formatSlotRange, INTL_FORMATS } from "@/lib/locale-format";
import { formatStorePrice } from "@/lib/money";
import { getSiteTranslator, isolate } from "../render";

/**
 * Formatting shared by the order emails (specs/014-order-emails research R9): the same helpers and
 * message keys as the order page, so an email and the page always read the same (FR-003). Western
 * digits in both languages, the store's time zone for times.
 */
export function orderEmailFormat(view: OrderEmailView, timeZone: string) {
  const format = createFormatter({ locale: view.locale, timeZone, formats: INTL_FORMATS });
  const site = getSiteTranslator(view.locale);
  const price = (amountMinor: number) => formatStorePrice(format, amountMinor, view.currency);
  return {
    format,
    site,
    price,
    /** "K7MQ-4T9D", isolated so it keeps its direction inside Arabic sentences (research R8). */
    orderNumber: isolate(formatOrderNumber(view.orderNumber)),
    plainOrderNumber: formatOrderNumber(view.orderNumber),
    deliveryDate: formatDeliveryDate(format, view.deliveryDate),
    /** "Afternoon, 12:00 PM – 4:00 PM", or null for orders placed before slots existed. */
    slotText: view.slot
      ? site("delivery.slotWithTime", {
          name: site(`delivery.slots.${view.slot.key.toLowerCase() as SlotParam}`),
          range: site("delivery.timeRange", formatSlotRange(format, view.slot.startMinute, view.slot.endMinute)),
        })
      : null,
    /** A plain whole number with Western digits (specs/019-admin-customers-formatting FR-014). */
    count: (value: number) => formatCount(format, value),
  };
}

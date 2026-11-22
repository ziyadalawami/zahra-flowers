import { createFormatter } from "next-intl";
import type { SlotParam } from "@/lib/checkout/delivery-slots";
import { formatCalendarDate, formatSlotRange } from "@/lib/checkout/format";
import type { OrderEmailView } from "@/lib/checkout/order-email-view";
import { formatOrderNumber } from "@/lib/checkout/order-rules";
import { formatStorePrice } from "@/lib/money";
import { getSiteTranslator, isolate } from "../render";

/**
 * Formatting shared by the order emails (specs/014-order-emails research R9): the same helpers and
 * message keys as the order page, so an email and the page always read the same (FR-003). Western
 * digits in both languages, the store's time zone for times.
 */
export function orderEmailFormat(view: OrderEmailView, timeZone: string) {
  const format = createFormatter({ locale: view.locale, timeZone });
  const site = getSiteTranslator(view.locale);
  const price = (amountMinor: number) => formatStorePrice(format, amountMinor, view.currency);
  return {
    format,
    site,
    price,
    /** "K7MQ-4T9D", isolated so it keeps its direction inside Arabic sentences (research R8). */
    orderNumber: isolate(formatOrderNumber(view.orderNumber)),
    plainOrderNumber: formatOrderNumber(view.orderNumber),
    deliveryDate: formatCalendarDate(format, view.deliveryDate, "full"),
    /** "Afternoon, 12:00 PM – 4:00 PM", or null for orders placed before slots existed. */
    slotText: view.slot
      ? site("delivery.slotWithTime", {
          name: site(`delivery.slots.${view.slot.key.toLowerCase() as SlotParam}`),
          range: site("delivery.timeRange", formatSlotRange(format, view.slot.startMinute, view.slot.endMinute)),
        })
      : null,
    /** A plain whole number with Western digits (ICU would use Arabic-Indic digits for `ar`). */
    count: (value: number) => format.number(value, { numberingSystem: "latn" }),
  };
}

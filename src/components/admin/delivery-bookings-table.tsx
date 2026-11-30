import { getFormatter, getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import type { DeliveryBookingsDay } from "@/lib/admin/delivery-settings-store";
import { slotParam, type SlotConfig } from "@/lib/checkout/delivery-slots";
import { formatDeliveryDate } from "@/lib/locale-format";

/**
 * Orders per slot for the next seven days (specs/012-delivery-slots-fee FR-019,
 * contracts/ui-delivery.md "DeliveryBookingsTable"): "{booked} / {capacity}", with "Full" when a
 * slot has no place left and "Off" for a slot that isn't offered. Scrolls sideways inside its box
 * on phones, where the box is a named, focusable region so the keyboard can scroll it too (UX audit
 * 2026-11-30, axe "scrollable-region-focusable").
 */
const CAPTION_ID = "delivery-bookings-caption";

export async function DeliveryBookingsTable({ days, slots }: { days: DeliveryBookingsDay[]; slots: SlotConfig[] }) {
  const t = await getTranslations("admin.delivery.bookings");
  const tSlots = await getTranslations("delivery.slots");
  const format = await getFormatter();
  return (
    <div
      role="region"
      aria-labelledby={CAPTION_ID}
      tabIndex={0}
      className="overflow-x-auto rounded-lg border border-border bg-card"
    >
      <table data-slot="delivery-bookings" className="w-full min-w-[32rem] text-start text-sm">
        <caption id={CAPTION_ID} className="p-4 text-start font-display text-2xl text-foreground sm:px-6">{t("caption")}</caption>
        <thead>
          <tr className="border-y border-border">
            <th scope="col" className="px-4 py-3 text-start font-medium text-muted-foreground sm:px-6">
              {t("date")}
            </th>
            {slots.map((slot) => (
              <th key={slot.key} scope="col" className="px-4 py-3 text-start font-medium text-muted-foreground">
                {tSlots(slotParam(slot.key))}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {days.map((day) => (
            <tr key={day.date} data-date={day.date}>
              <th scope="row" className="px-4 py-3 text-start font-medium text-foreground sm:px-6">
                {formatDeliveryDate(format, day.date)}
              </th>
              {slots.map((slot) => {
                const booked = day.booked[slot.key];
                const full = slot.enabled && booked >= slot.capacity;
                return (
                  <td key={slot.key} data-slot="delivery-bookings-cell" data-key={slot.key} className="px-4 py-3 text-foreground">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="tabular-nums">{t("count", { booked, capacity: slot.capacity })}</span>
                      {!slot.enabled ? (
                        <span className="text-muted-foreground">{t("off")}</span>
                      ) : full ? (
                        <Badge variant="warning">{t("full")}</Badge>
                      ) : null}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

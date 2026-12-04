import { getFormatter, getTranslations } from "next-intl/server";
import { deliveryWindow, MAX_DELIVERY_DAYS_AHEAD } from "@/lib/checkout/delivery-date";
import { slotLastOrderMinute, slotParam } from "@/lib/checkout/delivery-slots";
import { readDeliveryConfig } from "@/lib/checkout/delivery-store";
import { env } from "@/lib/env";
import { formatDeliveryDate, formatSlotRange, formatSlotTime } from "@/lib/locale-format";

/**
 * The About page's delivery times (2026-12-04, in place of the "Delivery, in numbers" band): a
 * quiet table on the sage band with each enabled slot, when it arrives and the last time to order
 * it for today, then one line on how far ahead a day can be booked. Everything comes from the
 * staff's slot settings and the delivery rules, so it matches checkout; the page is rebuilt every
 * few minutes and when the settings are saved.
 */
export async function AboutDelivery() {
  const t = await getTranslations("about.delivery");
  const tDelivery = await getTranslations("delivery");
  const format = await getFormatter();
  const { slots } = await readDeliveryConfig();
  const enabled = slots.filter((slot) => slot.enabled);
  const latest = deliveryWindow(new Date(), env.STORE_TIME_ZONE, slots).latest;

  return (
    <section data-slot="about-delivery" aria-labelledby="about-delivery-title" className="bg-accent">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-4 py-20 sm:px-6 sm:py-24">
        <h2
          id="about-delivery-title"
          className="text-center text-4xl leading-tight text-foreground sm:text-5xl [&:lang(ar)]:text-3xl [&:lang(ar)]:leading-[1.4] sm:[&:lang(ar)]:text-4xl [&_em]:text-primary"
        >
          {t.rich("title", { em: (chunks) => <em>{chunks}</em> })}
        </h2>
        <table className="mt-10 w-full border-collapse text-start sm:mt-12">
          <caption className="sr-only">{t("caption")}</caption>
          <thead>
            <tr className="border-b border-foreground/20">
              <th scope="col" className="label-text pb-3 text-start font-normal text-accent-foreground">
                {t("columns.slot")}
              </th>
              <th scope="col" className="label-text pb-3 pe-4 text-end font-normal text-accent-foreground sm:pe-10">
                {t("columns.arrives")}
              </th>
              <th scope="col" className="label-text pb-3 text-end font-normal text-accent-foreground">
                {t("columns.orderBy")}
              </th>
            </tr>
          </thead>
          <tbody>
            {enabled.map((slot) => (
              <tr key={slot.key} className="border-b border-foreground/15">
                <th
                  scope="row"
                  className="py-5 pe-3 text-start font-display text-lg font-light text-foreground sm:text-2xl"
                >
                  {tDelivery(`slots.${slotParam(slot.key)}`)}
                </th>
                <td className="py-5 pe-4 text-end text-sm whitespace-nowrap text-accent-foreground tabular-nums sm:pe-10 sm:text-base">
                  {tDelivery("timeRange", formatSlotRange(format, slot.startMinute, slot.endMinute))}
                </td>
                <td className="py-5 text-end text-sm whitespace-nowrap text-primary tabular-nums sm:text-base">
                  {formatSlotTime(format, slotLastOrderMinute(slot))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-8 max-w-lg text-center text-base leading-relaxed text-balance text-accent-foreground">
          {t("ahead", { days: MAX_DELIVERY_DAYS_AHEAD, date: formatDeliveryDate(format, latest) })}
        </p>
      </div>
    </section>
  );
}

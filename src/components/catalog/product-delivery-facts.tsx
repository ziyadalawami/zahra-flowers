import {
  CalendarClockIcon,
  TruckIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import { SAME_DAY_LEAD_MINUTES } from "@/lib/checkout/delivery-slots";

type FactId = "slots" | "sameDay" | "payment";

const FACTS: readonly { id: FactId; icon: LucideIcon }[] = [
  { id: "slots", icon: TruckIcon },
  { id: "sameDay", icon: CalendarClockIcon },
  { id: "payment", icon: WalletIcon },
];

/**
 * Three short lines under "Add to cart" on the product page (redesign 2026-11-25): how delivery
 * slots work, the same-day cut-off and the ways to pay. The hours come from the delivery rules,
 * so the page can't drift from checkout.
 */
export async function ProductDeliveryFacts() {
  const t = await getTranslations("product");
  return (
    <section
      aria-labelledby="product-delivery-heading"
      data-slot="product-delivery-facts"
    >
      <h2 id="product-delivery-heading" className="sr-only">
        {t("deliveryLabel")}
      </h2>
      <ul className="flex flex-col divide-y divide-border border-y border-border">
        {FACTS.map(({ id, icon: Icon }) => (
          <li
            key={id}
            className="flex items-center gap-4 py-3.5 text-base leading-snug text-foreground"
          >
            <Icon
              aria-hidden="true"
              strokeWidth={1.25}
              className="size-5 shrink-0 text-primary"
            />
            {t(`delivery.${id}`, { hours: SAME_DAY_LEAD_MINUTES / 60 })}
          </li>
        ))}
      </ul>
    </section>
  );
}

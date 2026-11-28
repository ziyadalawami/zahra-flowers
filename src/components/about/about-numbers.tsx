import { getTranslations } from "next-intl/server";
import { MAX_DELIVERY_DAYS_AHEAD } from "@/lib/checkout/delivery-date";
import { DELIVERY_SLOT_KEYS, SAME_DAY_LEAD_MINUTES } from "@/lib/checkout/delivery-slots";

type NumberId = "slots" | "ahead" | "sameDay";

/** The figures come from the delivery rules themselves, so the page can't drift from checkout. */
const NUMBERS: readonly { id: NumberId; count: number }[] = [
  { id: "slots", count: DELIVERY_SLOT_KEYS.length },
  { id: "ahead", count: MAX_DELIVERY_DAYS_AHEAD },
  { id: "sameDay", count: SAME_DAY_LEAD_MINUTES / 60 },
];

/**
 * The About page's type band (redesign 2026-11-25): three delivery figures set large in the
 * display face on the full-width sage ground, each with one plain sentence under it.
 */
export async function AboutNumbers() {
  const t = await getTranslations("about.numbers");
  return (
    <section data-slot="about-numbers" aria-labelledby="about-numbers-title" className="bg-accent">
      <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 sm:py-24">
        <h2 id="about-numbers-title" className="label-text text-center text-accent-foreground">
          {t("eyebrow")}
        </h2>
        <ul className="mt-12 grid gap-12 sm:mt-14 sm:grid-cols-3 sm:gap-8">
          {NUMBERS.map(({ id, count }) => (
            <li key={id} className="flex flex-col items-center gap-3 text-center">
              <span className="font-display text-7xl leading-none text-primary tabular-nums sm:text-8xl">
                {t(`${id}.value`, { count })}
              </span>
              <span className="mt-1 max-w-[17rem] text-base leading-relaxed text-accent-foreground">
                {t(`${id}.body`)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

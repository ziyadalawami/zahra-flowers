import { getLocale, getTranslations } from "next-intl/server";
import { getDirection, getOtherLocale } from "@/i18n/locale-config";
import { cn } from "@/lib/utils";
import { AnimatedBloomMark } from "./animated-bloom-mark";
import { BloomMark } from "./botanical-marks";

type SiteLogoProps = {
  /** `inline`: the mark beside the name, for the header. `stacked`: the mark over a large name. */
  variant: "inline" | "stacked";
  className?: string;
};

/**
 * The Zahra logo (brand round 2026-11-27, "twin script"; new flower 2026-12-03): the bloom mark, a
 * five-petal flower seen from the side and a little above, beside the name in both scripts, set
 * in Alexandria. The page's own language comes first ("Zahra زهرة" in English, "زهرة Zahra" in
 * Arabic), and the twin is lighter. In the header the flower is a bud that opens on hover. The
 * stacked version adds the small "Flowers" line under the name. The drawn parts are hidden from
 * assistive tech, which reads the full store name instead.
 */
export async function SiteLogo({ variant, className }: SiteLogoProps) {
  const locale = await getLocale();
  const twinLocale = getOtherLocale(locale === "ar" ? "ar" : "en");
  const [t, tTwin] = await Promise.all([
    getTranslations("common"),
    getTranslations({ locale: twinLocale, namespace: "common" }),
  ]);
  const stacked = variant === "stacked";

  return (
    <span
      data-slot="site-logo"
      className={cn(
        "inline-flex text-foreground",
        stacked ? "flex-col items-center gap-3" : "items-center gap-1.5 sm:gap-2",
        className,
      )}
    >
      <span className="sr-only">{t("storeName")}</span>
      {stacked ? (
        <BloomMark className="size-10 shrink-0 text-primary" />
      ) : (
        <AnimatedBloomMark className="size-6 shrink-0 text-primary sm:size-7" />
      )}
      <span aria-hidden="true" className="flex flex-col items-center leading-none">
        <span
          className={cn(
            "flex items-baseline font-display",
            stacked ? "gap-3 text-5xl" : "gap-1.5 text-[1.3rem] sm:gap-2 sm:text-[1.6rem]",
          )}
        >
          <span className="font-normal tracking-[-0.02em]">{t("logoWord")}</span>
          <span lang={twinLocale} dir={getDirection(twinLocale)} className="font-light tracking-[-0.02em] text-primary">
            {tTwin("logoWord")}
          </span>
        </span>
        {stacked ? <span className="label-text mt-3 text-primary">{t("logoSub")}</span> : null}
      </span>
    </span>
  );
}

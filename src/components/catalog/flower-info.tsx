import {
  DropletsIcon,
  HeartIcon,
  HourglassIcon,
  WindIcon,
  type LucideIcon,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { lifespanMessage } from "@/lib/catalog/lifespan";
import type { FlowerInfoView } from "@/lib/catalog/localize";
import type { ScentLevelValue } from "@/lib/catalog/product-schema";
import { cn } from "@/lib/utils";

type FlowerInfoProps = {
  info: FlowerInfoView;
  /**
   * `band`: the product page's full-width sage band, heading beside the facts on wide screens
   * (redesign 2026-11-25). `plain` (default): the facts alone, as on the style guide.
   */
  variant?: "plain" | "band";
  className?: string;
};

const SCENT_KEYS = {
  NONE: "none",
  LIGHT: "light",
  MEDIUM: "medium",
  STRONG: "strong",
} as const satisfies Record<ScentLevelValue, string>;

/** How many of the three dots are filled for each scent level. */
const SCENT_STRENGTH = {
  NONE: 0,
  LIGHT: 1,
  MEDIUM: 2,
  STRONG: 3,
} as const satisfies Record<ScentLevelValue, number>;

const SCENT_DOTS = [1, 2, 3] as const;

/**
 * One fact. A `dl` group may only hold `dt` and `dd`, so the icon sits inside the `dt`, which uses
 * `display: contents` to let the icon and the term take their own grid cells.
 */
function Entry({
  icon: Icon,
  term,
  children,
}: {
  icon: LucideIcon;
  term: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-5 border-t border-foreground/15 pt-6">
      <dt className="contents">
        <span
          aria-hidden="true"
          className="row-span-2 grid size-11 shrink-0 place-items-center rounded-full border border-primary/30 text-primary"
        >
          <Icon strokeWidth={1.25} className="size-5" />
        </span>
        <span className="label-text self-center text-foreground/70">
          {term}
        </span>
      </dt>
      <dd className="col-start-2 mt-2 text-lg leading-relaxed break-words text-foreground">
        {children}
      </dd>
    </div>
  );
}

/**
 * The four flower facts, always in the same order and layout (specs/004-product-catalog US3,
 * FR-022 to FR-027): scent, meaning, care tips, how long it lasts.
 */
export async function FlowerInfo({
  info,
  variant = "plain",
  className,
}: FlowerInfoProps) {
  const t = await getTranslations("flowerInfo");
  const lifespan = lifespanMessage(
    info.lifespan.min,
    info.lifespan.max,
    info.lifespan.unit,
  );
  const strength = SCENT_STRENGTH[info.scentLevel];

  return (
    <section
      data-slot="flower-info"
      aria-labelledby="flower-info-heading"
      className={cn(variant === "band" && "bg-accent", className)}
    >
      <div
        className={cn(
          variant === "band" &&
            "mx-auto grid w-full max-w-6xl gap-10 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-12 lg:gap-16",
        )}
      >
        <h2
          id="flower-info-heading"
          className={cn(
            "leading-tight text-foreground",
            variant === "band"
              ? "text-[2.75rem] leading-[1.02] sm:text-6xl lg:col-span-4 [&:lang(ar)]:text-4xl [&:lang(ar)]:leading-[1.4] sm:[&:lang(ar)]:text-5xl"
              : "text-3xl sm:text-4xl",
          )}
        >
          {t("title")}
        </h2>
        <dl
          className={cn(
            "grid gap-x-12 gap-y-8 sm:grid-cols-2",
            variant === "band" ? "lg:col-span-8" : "mt-8",
          )}
        >
          <Entry icon={WindIcon} term={t("scentLabel")}>
            <span className="inline-flex items-center gap-3">
              {/* The word carries the meaning; the dots only decorate it (FR-023). */}
              <span>{t(`scent.${SCENT_KEYS[info.scentLevel]}`)}</span>
              <span aria-hidden="true" className="inline-flex gap-1">
                {SCENT_DOTS.map((dot) => (
                  <span
                    key={dot}
                    className={cn(
                      "size-2 rounded-full border border-primary",
                      dot <= strength ? "bg-primary" : "bg-transparent",
                    )}
                  />
                ))}
              </span>
            </span>
          </Entry>
          <Entry icon={HeartIcon} term={t("meaningLabel")}>
            {info.meaning}
          </Entry>
          <Entry icon={DropletsIcon} term={t("careLabel")}>
            <ul className="flex list-disc flex-col gap-1.5 ps-5 marker:text-primary">
              {info.careTips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </Entry>
          <Entry icon={HourglassIcon} term={t("lifespanLabel")}>
            {lifespan.key.startsWith("lifespan.single")
              ? t(
                  lifespan.key as "lifespan.single.day",
                  lifespan.values as { count: number; n: string },
                )
              : t(
                  lifespan.key as "lifespan.range.day",
                  lifespan.values as {
                    count: number;
                    min: string;
                    max: string;
                  },
                )}
          </Entry>
        </dl>
      </div>
    </section>
  );
}

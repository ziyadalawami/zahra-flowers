import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import { BloomMark } from "./botanical-marks";

type SiteLogoProps = {
  /** `inline`: the mark beside the name, for the header. `stacked`: the mark over a large name. */
  variant: "inline" | "stacked";
  className?: string;
};

/**
 * The Zahra logo (redesign 2026-11-25): the petal line, a five-petal flower drawn as one unbroken
 * stroke, beside the name set in the display serif's italic ("Zahra"; in Arabic "زهرة" in the
 * Arabic display face, never italic or letter-spaced). The stacked version adds the small
 * "Flowers" line under the name. The drawn parts are hidden from assistive tech, which reads the
 * full store name instead.
 */
export async function SiteLogo({ variant, className }: SiteLogoProps) {
  const t = await getTranslations("common");
  const stacked = variant === "stacked";

  return (
    <span
      data-slot="site-logo"
      className={cn(
        "inline-flex text-foreground",
        stacked ? "flex-col items-center gap-3" : "items-center gap-2",
        className,
      )}
    >
      <span className="sr-only">{t("storeName")}</span>
      <BloomMark
        className={cn(
          "shrink-0 text-primary transition-transform duration-700 ease-out motion-reduce:transition-none",
          stacked ? "size-10" : "size-7 group-hover:rotate-[72deg]",
        )}
      />
      <span aria-hidden="true" className="flex flex-col items-center leading-none">
        <span
          className={cn(
            "font-display tracking-[-0.01em] italic [&:lang(ar)]:not-italic",
            stacked ? "text-6xl [&:lang(ar)]:text-5xl" : "text-[1.9rem] [&:lang(ar)]:text-[1.7rem]",
          )}
        >
          {t("logoWord")}
        </span>
        {stacked ? <span className="label-caps mt-3 text-primary">{t("logoSub")}</span> : null}
      </span>
    </span>
  );
}

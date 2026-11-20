import { getTranslations } from "next-intl/server";
import { cn } from "@/lib/utils";
import { BloomMark, SprigMark } from "./botanical-marks";

type SiteLogoProps = {
  /** `inline`: the flower beside the name, for the header. `stacked`: the sprig over the name. */
  variant: "inline" | "stacked";
  className?: string;
};

/**
 * The Zahra Flowers logo: a line-drawn flower or sprig with an engraved wordmark ("ZAHRA" over a
 * small tracked "FLOWERS"; in Arabic "زهرة" over "للزهور", never letter-spaced). The drawn parts
 * are hidden from assistive tech, which reads the full store name instead.
 */
export async function SiteLogo({ variant, className }: SiteLogoProps) {
  const t = await getTranslations("common");
  const stacked = variant === "stacked";

  return (
    <span
      data-slot="site-logo"
      className={cn(
        "inline-flex text-foreground",
        stacked ? "flex-col items-center gap-1" : "items-center gap-2.5",
        className,
      )}
    >
      <span className="sr-only">{t("storeName")}</span>
      {stacked ? (
        <SprigMark className="w-28 text-primary" />
      ) : (
        <BloomMark className="size-7 shrink-0 text-primary transition-transform duration-500 group-hover:rotate-[72deg] motion-reduce:transition-none" />
      )}
      <span aria-hidden="true" className="flex flex-col items-center leading-none">
        <span
          className={cn(
            "font-caps tracking-[0.3em] uppercase [&:lang(ar)]:tracking-normal",
            // The trailing letter-spacing would push the word off-centre; pull it back.
            "me-[-0.3em] [&:lang(ar)]:me-0",
            stacked ? "text-3xl [&:lang(ar)]:text-5xl" : "text-xl [&:lang(ar)]:text-3xl",
          )}
        >
          {t("logoWord")}
        </span>
        <span
          className={cn(
            "font-sans font-semibold tracking-[0.55em] text-primary uppercase [&:lang(ar)]:font-medium [&:lang(ar)]:tracking-normal",
            "me-[-0.55em] [&:lang(ar)]:me-0",
            stacked
              ? "mt-2.5 text-[0.65rem] [&:lang(ar)]:mt-1 [&:lang(ar)]:text-base"
              : "mt-1.5 text-[0.5rem] [&:lang(ar)]:mt-0 [&:lang(ar)]:text-xs",
          )}
        >
          {t("logoSub")}
        </span>
      </span>
    </span>
  );
}

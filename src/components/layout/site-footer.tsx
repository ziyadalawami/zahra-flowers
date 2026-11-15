import { getFormatter, getTranslations } from "next-intl/server";
import { GardenBorder } from "@/components/decor/garden-border";
import { NAV_ITEMS } from "@/lib/nav-items";
import { NavLink } from "./nav-link";

/**
 * Shared footer (001 FR-004; restyled in 003 FR-008): a meadow illustration on top, then the
 * store name and tagline, the main links, and the copyright with the current year.
 */
export async function SiteFooter() {
  const t = await getTranslations();
  const format = await getFormatter();
  // Locale-aware year (constitution Principle I); Western digits in both locales.
  const year = format.dateTime(new Date(), {
    year: "numeric",
    numberingSystem: "latn",
  });

  return (
    // The meadow stands in a gentle fade from the page's cream into the footer's blush,
    // so the page flows into the footer instead of meeting it at a hard line.
    <footer className="mt-auto bg-linear-to-b from-background via-secondary/55 via-[6.5rem] to-secondary/70 sm:via-[8rem]">
      <GardenBorder className="-mt-px opacity-90" />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-8 pb-10 sm:px-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex max-w-xs flex-col gap-2">
          <p className="font-caps text-xl tracking-[0.2em] text-primary uppercase [&:lang(ar)]:text-3xl">
            {t("common.storeName")}
          </p>
          <p className="leading-relaxed text-muted-foreground">{t("footer.tagline")}</p>
        </div>
        <nav aria-label={t("footer.footerNavigation")}>
          <ul className="-ms-3 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-2 lg:ms-0">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <NavLink href={item.href}>{t(`nav.${item.labelKey}`)}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-border/80">
        <p className="mx-auto w-full max-w-6xl px-4 py-5 text-sm text-muted-foreground break-words sm:px-6">
          {t("footer.copyright", { year })}
        </p>
      </div>
    </footer>
  );
}

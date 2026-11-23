import { getFormatter, getTranslations } from "next-intl/server";
import { SiteLogo } from "@/components/brand/site-logo";
import { env } from "@/lib/env";
import { formatYear } from "@/lib/locale-format";
import { NAV_ITEMS } from "@/lib/nav-items";
import { NavLink } from "./nav-link";

/**
 * Shared footer (001 FR-004; redesigned in the 2026-11 design polish): the stacked logo with its
 * sprig, the tagline, the main links, then the copyright with the current year. Calm and
 * centred, on the linen tone, so the page ends like the back of a gift card.
 */
export async function SiteFooter() {
  const t = await getTranslations();
  const format = await getFormatter();
  // Locale-aware year in store time, Western digits (specs/019-admin-customers-formatting R8).
  const year = formatYear(format, new Date(), env.STORE_TIME_ZONE);

  return (
    <footer className="mt-auto border-t border-border/80 bg-muted">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-6 px-4 pt-14 pb-10 text-center sm:px-6 sm:pt-16">
        <SiteLogo variant="stacked" />
        <p className="max-w-sm font-display text-lg leading-relaxed text-muted-foreground italic [&:lang(ar)]:not-italic">
          {t("footer.tagline")}
        </p>
        <nav aria-label={t("footer.footerNavigation")} className="mt-2">
          <ul className="flex flex-wrap justify-center gap-x-2 gap-y-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <NavLink href={item.href}>{t(`nav.${item.labelKey}`)}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t border-border/80">
        <p className="mx-auto w-full max-w-6xl px-4 py-5 text-center text-sm text-muted-foreground break-words sm:px-6">
          {t("footer.copyright", { year })}
        </p>
      </div>
    </footer>
  );
}

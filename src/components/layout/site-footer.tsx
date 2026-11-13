import { getFormatter, getTranslations } from "next-intl/server";
import { NAV_ITEMS } from "@/lib/nav-items";
import { NavLink } from "./nav-link";

/** Shared footer (FR-004): store name, main links, copyright with the current year. */
export async function SiteFooter() {
  const t = await getTranslations();
  const format = await getFormatter();
  // Locale-aware year (constitution Principle I); Western digits in both locales.
  const year = format.dateTime(new Date(), {
    year: "numeric",
    numberingSystem: "latn",
  });

  return (
    <footer className="border-t border-line bg-brand-soft">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 lg:flex-row lg:items-center lg:justify-between">
        <p className="text-lg font-semibold text-brand">{t("common.storeName")}</p>
        <nav aria-label={t("footer.footerNavigation")}>
          <ul className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-4">
            {NAV_ITEMS.map((item) => (
              <li key={item.href}>
                <NavLink href={item.href}>{t(`nav.${item.labelKey}`)}</NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-sm text-muted break-words">{t("footer.copyright", { year })}</p>
      </div>
    </footer>
  );
}

import { getTranslations } from "next-intl/server";
import { NAV_ITEMS } from "@/lib/nav-items";
import { NavLink } from "./nav-link";

type MainNavProps = { className?: string };

/**
 * Inline navigation, shown at 1024px and wider (FR-018). Since the brand round (2026-11-27) it
 * matches the shop's category line: the heading font, a slash between links, the current page rose.
 */
export async function MainNav({ className }: MainNavProps) {
  const t = await getTranslations("nav");

  return (
    <nav aria-label={t("mainNavigation")} className={className}>
      {/* Snug spacing: the header row also holds the logo, search, language and account. */}
      <ul className="slash-list flex items-center">
        {NAV_ITEMS.map((item) => (
          <li key={item.href}>
            <NavLink href={item.href} tone="display" className="px-1.5 xl:px-2">{t(item.labelKey)}</NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

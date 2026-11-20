import { getTranslations } from "next-intl/server";
import { NAV_ITEMS } from "@/lib/nav-items";
import { NavLink } from "./nav-link";

type MainNavProps = { className?: string };

/** Inline navigation, shown at 1024px and wider (FR-018). */
export async function MainNav({ className }: MainNavProps) {
  const t = await getTranslations("nav");

  return (
    <nav aria-label={t("mainNavigation")} className={className}>
      {/* Snug spacing: the header row also holds the logo, search, language and account. */}
      <ul className="flex items-center">
        {NAV_ITEMS.map((item) => (
          <li key={item.href}>
            <NavLink href={item.href} className="px-2.5">{t(item.labelKey)}</NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

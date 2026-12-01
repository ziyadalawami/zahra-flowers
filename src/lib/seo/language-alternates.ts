import { routing, type AppLocale } from "@/i18n/routing";

/**
 * A page's address in one locale. With `localePrefix: "always"` and no translated pathnames
 * (`src/i18n/routing.ts`) this is what next-intl's `getPathname` returns; it is written out here so
 * the sitemap rules stay plain and unit-tested. Change both together if routing gains pathnames.
 */
export function localizedPath(locale: AppLocale, href: string): string {
  return href === "/" ? `/${locale}` : `/${locale}${href}`;
}

/**
 * The equivalent page in each locale, plus `x-default` (the English page) for searchers whose
 * language is neither (SEO round 2026-12-02). Paths are site paths; the layout's `metadataBase`
 * or the sitemap makes them absolute.
 */
export function languageAlternates(href: string): Record<string, string> {
  const languages: Record<string, string> = Object.fromEntries(
    routing.locales.map((locale) => [locale, localizedPath(locale, href)]),
  );
  languages["x-default"] = localizedPath(routing.defaultLocale, href);
  return languages;
}

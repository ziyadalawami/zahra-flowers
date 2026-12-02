import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { routing, type AppLocale } from "@/i18n/routing";
import { languageAlternates, localizedPath } from "@/lib/seo/language-alternates";
import { SHARE_IMAGE, shareImagePath } from "@/lib/share-image";

type PageMetadataInput = {
  title: Metadata["title"];
  description: string;
  /** Path without the locale prefix, e.g. "/shop". */
  href: string;
  /** Keep the page out of search results (auth pages, 002 contracts/routes.md). */
  noIndex?: boolean;
  /**
   * Keep this view out of search results but let crawlers follow its links: filtered and
   * searched shop views (specs/005-shop-discovery FR-029, research R11).
   */
  noIndexFollow?: boolean;
  /**
   * The page search engines should treat as the real one (`href` without the locale prefix).
   * Without it an indexable page names itself.
   */
  canonical?: { locale: AppLocale; href: string };
  /** Send no referrer, so a token in the URL never leaks to other sites (002 research R7). */
  noReferrer?: boolean;
  /**
   * Photo for link previews (004 research R17). `path` is a site path such as
   * `/images/products/peony-1.jpg`; the layout's `metadataBase` makes it absolute. Without it the
   * page shares the store's own preview image (`share-image.ts`).
   */
  image?: { path: string; alt: string };
};

/** Open Graph locale names (language_TERRITORY); `ar_AR` is the generic Arabic one. */
const OG_LOCALES = { en: "en_US", ar: "ar_AR" } as const satisfies Record<AppLocale, string>;

async function currentLocale(): Promise<AppLocale> {
  const locale = await getLocale();
  return locale === "ar" ? "ar" : "en";
}

/**
 * Metadata for a real (200) page: translated title/description plus hreflang
 * alternates pointing at the equivalent page in each locale (contracts/routes.md). Indexable
 * pages also get a canonical address and link-preview tags (SEO round 2026-12-02); pages kept out
 * of search get neither.
 */
export async function buildPageMetadata({
  title,
  description,
  href,
  noIndex = false,
  noIndexFollow = false,
  canonical,
  noReferrer = false,
  image,
}: PageMetadataInput): Promise<Metadata> {
  const base: Metadata = {
    title,
    description,
    ...(noReferrer ? { referrer: "no-referrer" } : {}),
  };
  if (noIndex) {
    return {
      ...base,
      alternates: { languages: languageAlternates(href) },
      robots: { index: false, follow: false },
    };
  }

  const locale = await currentLocale();
  const self = localizedPath(locale, href);
  const t = await getTranslations({ locale });
  return {
    ...base,
    alternates: {
      languages: languageAlternates(href),
      canonical: canonical ? localizedPath(canonical.locale, canonical.href) : self,
    },
    ...(noIndexFollow ? { robots: { index: false, follow: true } } : {}),
    // Next fills og:title/description and the twitter tags from the page's own.
    openGraph: {
      type: "website",
      url: self,
      siteName: t("common.storeName"),
      locale: OG_LOCALES[locale],
      alternateLocale: routing.locales.filter((other) => other !== locale).map((other) => OG_LOCALES[other]),
      images: [
        image
          ? { url: image.path, alt: image.alt }
          : { url: shareImagePath(locale), alt: t("metadata.shareImageAlt"), ...SHARE_IMAGE },
      ],
    },
    twitter: { card: "summary_large_image" },
  };
}

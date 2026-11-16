import type { Metadata } from "next";
import { getPathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

type PageMetadataInput = {
  title: Metadata["title"];
  description: string;
  /** Path without the locale prefix, e.g. "/shop". */
  href: string;
  /** Keep the page out of search results (auth pages, 002 contracts/routes.md). */
  noIndex?: boolean;
  /** Send no referrer, so a token in the URL never leaks to other sites (002 research R7). */
  noReferrer?: boolean;
  /**
   * Photo for link previews (004 research R17). `path` is a site path such as
   * `/images/products/peony-1.jpg`; the layout's `metadataBase` makes it absolute.
   */
  image?: { path: string; alt: string };
};

/**
 * Metadata for a real (200) page: translated title/description plus hreflang
 * alternates pointing at the equivalent page in each locale (contracts/routes.md).
 */
export function buildPageMetadata({
  title,
  description,
  href,
  noIndex = false,
  noReferrer = false,
  image,
}: PageMetadataInput): Metadata {
  const languages = Object.fromEntries(
    routing.locales.map((locale) => [locale, getPathname({ locale, href })]),
  );
  return {
    title,
    description,
    alternates: { languages },
    ...(noIndex ? { robots: { index: false, follow: false } } : {}),
    ...(noReferrer ? { referrer: "no-referrer" } : {}),
    ...(image
      ? {
          openGraph: { images: [{ url: image.path, alt: image.alt }] },
          twitter: { card: "summary_large_image" as const },
        }
      : {}),
  };
}

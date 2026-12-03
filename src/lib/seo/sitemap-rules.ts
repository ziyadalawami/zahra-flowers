import type { MetadataRoute } from "next";
import { routing } from "@/i18n/routing";
import { languageAlternates } from "./language-alternates";

/**
 * The sitemap and robots rules (SEO round 2026-12-02). Pure, so the lists are unit-tested; the
 * route files in `src/app/` only read the catalog and the environment.
 */

/** Public pages that are the same in every catalog. */
export const STATIC_SITEMAP_PATHS = ["/", "/shop", "/occasions", "/about", "/contact", "/privacy"] as const;

export type SitemapCatalog = {
  categories: readonly { slug: string; updatedAt: Date }[];
  occasions: readonly { slug: string; updatedAt: Date }[];
  products: readonly { slug: string; updatedAt: Date; mainImagePath: string | null }[];
};

type Page = { href: string; lastModified?: Date; image?: string };

function absolute(origin: string, path: string): string {
  return new URL(path, origin).toString();
}

/**
 * Every indexable page in each language: one entry per address, each listing all its language
 * versions and `x-default`, as Google asks for localized sitemaps. Filtered, sorted and paged
 * views stay out (they are `noindex`, 005 FR-029), as do product review lists (canonical is the
 * product page).
 */
export function buildSitemap(origin: string, catalog: SitemapCatalog): MetadataRoute.Sitemap {
  const pages: Page[] = [
    ...STATIC_SITEMAP_PATHS.map((href) => ({ href })),
    ...catalog.categories.map((row) => ({ href: `/shop/${row.slug}`, lastModified: row.updatedAt })),
    ...catalog.occasions.map((row) => ({ href: `/occasions/${row.slug}`, lastModified: row.updatedAt })),
    ...catalog.products.map((row) => ({
      href: `/products/${row.slug}`,
      lastModified: row.updatedAt,
      ...(row.mainImagePath ? { image: row.mainImagePath } : {}),
    })),
  ];

  return pages.flatMap((page) => {
    const languages = Object.fromEntries(
      Object.entries(languageAlternates(page.href)).map(([key, path]) => [key, absolute(origin, path)]),
    );
    return routing.locales.map((locale) => ({
      url: languages[locale],
      ...(page.lastModified ? { lastModified: page.lastModified } : {}),
      alternates: { languages },
      ...(page.image ? { images: [absolute(origin, page.image)] } : {}),
    }));
  });
}

/** Private and per-visitor pages: worth no crawl. Auth pages stay crawlable so their `noindex` is seen. */
const PRIVATE_SECTIONS = [
  "admin",
  "account",
  "cart",
  "checkout",
  "orders",
  "wishlist",
  "reviews",
  "payments",
  "style-guide",
] as const;

/**
 * robots.txt: everything public is open and the private sections are closed, in each language.
 * Vercel preview deployments are closed entirely, so test copies of the store are never indexed.
 */
export function buildRobots(origin: string, { preview }: { preview: boolean }): MetadataRoute.Robots {
  if (preview) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/test-google/",
        ...routing.locales.flatMap((locale) => PRIVATE_SECTIONS.map((section) => `/${locale}/${section}`)),
      ],
    },
    sitemap: absolute(origin, "/sitemap.xml"),
  };
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ShopView } from "@/components/catalog/shop-view";
import { redirect } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeCategory, localizeOccasion } from "@/lib/catalog/localize";
import { getShopCategories, getShopOccasions } from "@/lib/catalog/queries";
import { listingRedirectQuery, loadListing } from "@/lib/catalog/shop-page";
import { parseListingPage } from "@/lib/catalog/pagination";
import { isIndexableView, parseShopQuery } from "@/lib/catalog/shop-query";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Rendered per request so search and filters work from the address, with or without
// JavaScript; the catalog reads are cached for five minutes (specs/005-shop-discovery R1).

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "shop" });
  const address = await searchParams;
  const indexable = isIndexableView(parseShopQuery(address), parseListingPage(address));
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/shop",
    // Filtered, searched, sorted and later-page views are not separate pages for search engines
    // (005 FR-029, 010 FR-014).
    ...(indexable ? {} : { noIndexFollow: true, canonical: { locale, href: "/shop" } }),
  });
}

/** Every product, narrowed by the search and filters in the address (specs/005 US2, US3). */
export default async function ShopPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "shop" });
  const [categories, occasions, shop] = await Promise.all([
    getShopCategories(),
    getShopOccasions(),
    loadListing(locale, { kind: "shop", categorySlug: null }, await searchParams),
  ]);
  if (shop.window.outOfRange) {
    redirect({ href: { pathname: "/shop", query: listingRedirectQuery(shop) }, locale });
  }

  return (
    <ShopView
      title={t("title")}
      intro={t("intro")}
      categories={categories.map((category) => localizeCategory(category, locale))}
      occasions={occasions.map((occasion) => localizeOccasion(occasion, locale))}
      currentCategorySlug={null}
      {...shop}
    />
  );
}

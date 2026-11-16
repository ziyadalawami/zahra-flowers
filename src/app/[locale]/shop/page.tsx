import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ShopView } from "@/components/catalog/shop-view";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeCategory, localizeOccasion } from "@/lib/catalog/localize";
import { getShopCategories, getShopOccasions } from "@/lib/catalog/queries";
import { loadShopPage } from "@/lib/catalog/shop-page";
import { isActive, parseShopQuery } from "@/lib/catalog/shop-query";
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
  const filtered = isActive(parseShopQuery(await searchParams));
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/shop",
    // Filtered and searched views are not separate pages for search engines (FR-029).
    ...(filtered ? { noIndexFollow: true, canonical: { locale, href: "/shop" } } : {}),
  });
}

/** Every product, narrowed by the search and filters in the address (specs/005 US2, US3). */
export default async function ShopPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "shop" });
  const [categories, occasions, shop] = await Promise.all([
    getShopCategories(),
    getShopOccasions(),
    loadShopPage(locale, null, await searchParams),
  ]);

  return (
    <ShopView
      title={t("title")}
      categories={categories.map((category) => localizeCategory(category, locale))}
      occasions={occasions.map((occasion) => localizeOccasion(occasion, locale))}
      currentCategorySlug={null}
      {...shop}
    />
  );
}

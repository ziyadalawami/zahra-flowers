import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ShopView } from "@/components/catalog/shop-view";
import { redirect } from "@/i18n/navigation";
import { getOtherLocale } from "@/i18n/locale-config";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeCategory, localizeOccasion } from "@/lib/catalog/localize";
import { getShopCategories, getShopOccasions } from "@/lib/catalog/queries";
import { listingRedirectQuery, loadListing } from "@/lib/catalog/shop-page";
import { parseListingPage } from "@/lib/catalog/pagination";
import { isIndexableView, parseShopQuery } from "@/lib/catalog/shop-query";
import { isValidSlug } from "@/lib/catalog/slug";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string; categorySlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Rendered per request, like `/shop`, so the other filters work from the address
// (specs/005-shop-discovery R1). The category itself stays in the path (FR-017).

/** The category for this address, or a 404 for a malformed or unknown slug (004 FR-020). */
async function loadCategory(params: PageProps["params"]) {
  const locale = await resolveLocale(params);
  const { categorySlug } = await params;
  if (!isValidSlug(categorySlug)) {
    notFound();
  }
  const categories = await getShopCategories();
  const current = categories.find((category) => category.slug === categorySlug);
  if (!current) {
    notFound();
  }
  return { locale, categories, current };
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { locale, current } = await loadCategory(params);
  const t = await getTranslations({ locale, namespace: "shop" });
  const category = localizeCategory(current, locale);
  const href = `/shop/${category.slug}`;
  const address = await searchParams;
  const indexable = isIndexableView(parseShopQuery(address), parseListingPage(address));
  return buildPageMetadata({
    title: category.name,
    description: t("categoryDescription", { category: category.name }),
    href,
    ...(indexable ? {} : { noIndexFollow: true, canonical: { locale, href } }),
  });
}

/** One category's products, narrowed by the filters in the address (004 FR-006, 005 US3). */
export default async function CategoryPage({ params, searchParams }: PageProps) {
  const { locale, categories, current } = await loadCategory(params);
  const [occasions, shop] = await Promise.all([
    getShopOccasions(),
    loadListing(locale, { kind: "shop", categorySlug: current.slug }, await searchParams),
  ]);
  if (shop.window.outOfRange) {
    redirect({ href: { pathname: `/shop/${current.slug}`, query: listingRedirectQuery(shop) }, locale });
  }
  const category = localizeCategory(current, locale);
  const t = await getTranslations({ locale, namespace: "shop" });
  // The twin word is the category's own name in the other language (brand round 2026-11-27).
  const twin = localizeCategory(current, getOtherLocale(locale)).name;

  return (
    <ShopView
      title={category.name}
      intro={t("categoryDescription", { category: category.name })}
      twin={twin}
      categories={categories.map((item) => localizeCategory(item, locale))}
      occasions={occasions.map((occasion) => localizeOccasion(occasion, locale))}
      currentCategorySlug={category.slug}
      {...shop}
    />
  );
}

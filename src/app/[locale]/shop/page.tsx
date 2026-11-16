import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ShopView } from "@/components/catalog/shop-view";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeCategory, localizeProductCard } from "@/lib/catalog/localize";
import { getCategories, getProducts } from "@/lib/catalog/queries";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

// Prerendered from the database and refreshed every five minutes (004 research R6).
export const revalidate = 300;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "shop" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/shop",
  });
}

/** Every product, with the category choices (specs/004-product-catalog US1, FR-004). */
export default async function ShopPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "shop" });
  const [categories, products] = await Promise.all([getCategories(), getProducts()]);

  return (
    <ShopView
      title={t("title")}
      categories={categories.map((category) => localizeCategory(category, locale))}
      products={products.map((product) => localizeProductCard(product, locale))}
      currentCategorySlug={null}
    />
  );
}

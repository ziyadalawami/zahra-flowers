import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ShopView } from "@/components/catalog/shop-view";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeCategory, localizeProductCard } from "@/lib/catalog/localize";
import { getCategories, getCategorySlugs, getProducts } from "@/lib/catalog/queries";
import { isValidSlug } from "@/lib/catalog/slug";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string; categorySlug: string }> };

// Prerendered per category and refreshed every five minutes (004 research R6).
export const revalidate = 300;

export async function generateStaticParams() {
  const slugs = await getCategorySlugs();
  return slugs.map((categorySlug) => ({ categorySlug }));
}

/** The category for this address, or a 404 for a malformed or unknown slug (FR-020). */
async function loadCategory(params: PageProps["params"]) {
  const locale = await resolveLocale(params);
  const { categorySlug } = await params;
  if (!isValidSlug(categorySlug)) {
    notFound();
  }
  const categories = await getCategories();
  const current = categories.find((category) => category.slug === categorySlug);
  if (!current) {
    notFound();
  }
  return { locale, categories, current };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, current } = await loadCategory(params);
  const t = await getTranslations({ locale, namespace: "shop" });
  const category = localizeCategory(current, locale);
  return buildPageMetadata({
    title: category.name,
    description: t("categoryDescription", { category: category.name }),
    href: `/shop/${category.slug}`,
  });
}

/** One category's products, at its own shareable address (specs/004-product-catalog FR-006). */
export default async function CategoryPage({ params }: PageProps) {
  const { locale, categories, current } = await loadCategory(params);
  const products = await getProducts(current.slug);
  const category = localizeCategory(current, locale);

  return (
    <ShopView
      title={category.name}
      categories={categories.map((item) => localizeCategory(item, locale))}
      products={products.map((product) => localizeProductCard(product, locale))}
      currentCategorySlug={category.slug}
    />
  );
}

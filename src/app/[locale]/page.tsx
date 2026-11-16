import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FeaturedProducts } from "@/components/home/featured-products";
import { HeroSlider } from "@/components/home/hero-slider";
import { ShopByOccasion } from "@/components/home/shop-by-occasion";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeOccasion, localizeProductCard } from "@/lib/catalog/localize";
import { getFeaturedProducts, getOccasions } from "@/lib/catalog/queries";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

// Featured products and occasions come from the database; refreshed every five minutes like
// the catalog pages (004 research R6).
export const revalidate = 300;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale });
  // The layout's title template only applies to child segments, and this page shares
  // the layout's segment, so the template is applied here explicitly (FR-007).
  return buildPageMetadata({
    title: { absolute: t("metadata.titleTemplate").replace("%s", t("nav.home")) },
    description: t("home.description"),
    href: "/",
  });
}

/** Hero slider, featured bouquets, then shop by occasion (specs/005-shop-discovery US4). */
export default async function HomePage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const [featured, occasions] = await Promise.all([getFeaturedProducts(), getOccasions()]);
  return (
    <>
      <HeroSlider />
      <FeaturedProducts products={featured.map((row) => localizeProductCard(row, locale))} />
      <ShopByOccasion occasions={occasions.map((occasion) => localizeOccasion(occasion, locale))} />
    </>
  );
}

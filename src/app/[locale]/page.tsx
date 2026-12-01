import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FeaturedProducts } from "@/components/home/featured-products";
import { FlowerGallery } from "@/components/home/flower-gallery";
import { HomeHero } from "@/components/home/home-hero";
import { NoteBand } from "@/components/home/note-band";
import { ShopByOccasion } from "@/components/home/shop-by-occasion";
import { StudioSteps } from "@/components/home/studio-steps";
import { getOtherLocale } from "@/i18n/locale-config";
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
    // A descriptive line rather than "Home", so search results say what the store is (SEO round
    // 2026-12-02).
    title: { absolute: t("metadata.titleTemplate").replace("%s", t("home.metaTitle")) },
    description: t("home.description"),
    href: "/",
  });
}

/**
 * The home page (specs/005-shop-discovery US4; redesign 2026-11-25): the hero, the gallery of
 * real-life photos, featured bouquets, the occasions gallery, how a bouquet comes together, and
 * the closing envelope that opens on scroll to show the gift-note message.
 */
export default async function HomePage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const twinLocale = getOtherLocale(locale);
  const [featured, occasions, tTwin] = await Promise.all([
    getFeaturedProducts(),
    getOccasions(),
    getTranslations({ locale: twinLocale, namespace: "common" }),
  ]);
  return (
    <>
      {/* The hero's twin word is the store's name in the other script (brand round 2026-11-27). */}
      <HomeHero twin={{ text: tTwin("logoWord"), locale: twinLocale }} />
      <FlowerGallery />
      <FeaturedProducts products={featured.map((row) => localizeProductCard(row, locale))} />
      <ShopByOccasion occasions={occasions.map((occasion) => localizeOccasion(occasion, locale))} />
      <StudioSteps />
      <NoteBand />
    </>
  );
}

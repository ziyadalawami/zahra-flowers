import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FeaturedProducts } from "@/components/home/featured-products";
import { FlowerGallery } from "@/components/home/flower-gallery";
import { FlowerMarquee } from "@/components/home/flower-marquee";
import { HeroSlider } from "@/components/home/hero-slider";
import { NoteBand } from "@/components/home/note-band";
import { ShopByOccasion } from "@/components/home/shop-by-occasion";
import { StudioSteps } from "@/components/home/studio-steps";
import { StudioStory } from "@/components/home/studio-story";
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

/**
 * The home page as a gallery (specs/005-shop-discovery US4; design polish 2026-11-18/19): hero,
 * a small gallery of real-life photos, featured bouquets, a ribbon of flower names, the occasions gallery, the
 * studio story, how a bouquet comes together, and the gift-note band.
 */
export default async function HomePage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const [featured, occasions] = await Promise.all([getFeaturedProducts(), getOccasions()]);
  return (
    <>
      <HeroSlider />
      <FlowerGallery />
      <FeaturedProducts products={featured.map((row) => localizeProductCard(row, locale))} />
      <FlowerMarquee />
      <ShopByOccasion occasions={occasions.map((occasion) => localizeOccasion(occasion, locale))} />
      <StudioStory />
      <StudioSteps />
      <NoteBand />
    </>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import wrappedBouquet from "@/assets/images/hero/wrapped-bouquet.jpg";
import { OccasionGrid } from "@/components/occasions/occasion-grid";
import { OccasionHero } from "@/components/occasions/occasion-hero";
import { PageSection } from "@/components/page-section";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeOccasion } from "@/lib/catalog/localize";
import { getOccasions } from "@/lib/catalog/queries";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

// Prerendered from the database and refreshed every five minutes (004 research R6).
export const revalidate = 300;

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "occasions" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/occasions",
  });
}

/**
 * Every occasion, under a large flower photo (specs/005-shop-discovery US1, FR-005; the photo
 * keeps real flowers the main visual, constitution VII).
 */
export default async function OccasionsPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "occasions" });
  const occasions = (await getOccasions()).map((occasion) => localizeOccasion(occasion, locale));

  return (
    <>
      <OccasionHero src={wrappedBouquet} alt={t("bannerAlt")} />
      <PageSection title={t("title")} body={t("intro")} />
      <div className="mx-auto w-full max-w-6xl px-4 pb-24 sm:px-6 sm:pb-32">
        <OccasionGrid occasions={occasions} label={t("listLabel")} />
      </div>
    </>
  );
}

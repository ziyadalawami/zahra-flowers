import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import darkBouquet from "@/assets/images/hero/dark-bouquet.jpg";
import { ProductGrid } from "@/components/catalog/product-grid";
import { OccasionHero } from "@/components/occasions/occasion-hero";
import { PageSection } from "@/components/page-section";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeOccasion, localizeProductCard } from "@/lib/catalog/localize";
import { getOccasionBySlug, getOccasionSlugs, getProductsByOccasion } from "@/lib/catalog/queries";
import { isValidSlug } from "@/lib/catalog/slug";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string; occasionSlug: string }> };

// Prerendered per occasion and refreshed every five minutes (004 research R6). No
// `loading.tsx`: it would hide the prerendered content and turn 404s into 200s (004 R15).
export const revalidate = 300;

export async function generateStaticParams() {
  const slugs = await getOccasionSlugs();
  return slugs.map((occasionSlug) => ({ occasionSlug }));
}

/** The occasion for this address in the page's language, or a 404 (FR-008). */
async function loadOccasion(params: PageProps["params"]) {
  const locale = await resolveLocale(params);
  const { occasionSlug } = await params;
  if (!isValidSlug(occasionSlug)) {
    notFound();
  }
  const row = await getOccasionBySlug(occasionSlug);
  if (!row) {
    notFound();
  }
  return { locale, occasion: localizeOccasion(row, locale) };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, occasion } = await loadOccasion(params);
  const t = await getTranslations({ locale, namespace: "occasions" });
  return buildPageMetadata({
    title: occasion.name,
    description: t("pageDescription", { occasion: occasion.name }),
    href: `/occasions/${occasion.slug}`,
  });
}

/**
 * One occasion: a large photo of its first product, its name and description, then every
 * product that suits it (specs/005-shop-discovery US1, FR-006).
 */
export default async function OccasionPage({ params }: PageProps) {
  const { locale, occasion } = await loadOccasion(params);
  const t = await getTranslations({ locale, namespace: "occasions" });
  const products = (await getProductsByOccasion(occasion.slug)).map((row) =>
    localizeProductCard(row, locale),
  );
  const lead = products[0]?.mainImage;

  return (
    <>
      <OccasionHero
        src={lead ? lead.path : darkBouquet}
        alt={lead ? lead.alt : t("bannerAlt")}
      />
      <PageSection title={occasion.name} body={occasion.description} />
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
        {products.length > 0 ? (
          <ProductGrid products={products} />
        ) : (
          <div
            data-slot="occasion-empty"
            className="mx-auto flex max-w-xl flex-col items-center gap-6 py-6 text-center"
          >
            <p className="text-lg leading-relaxed text-muted-foreground">{t("empty")}</p>
            <Button asChild variant="outline">
              <Link href="/shop">{t("backToShop")}</Link>
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

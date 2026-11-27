import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OccasionGrid } from "@/components/occasions/occasion-grid";
import { PageIntro } from "@/components/page-intro";
import { getOtherLocale } from "@/i18n/locale-config";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeOccasion } from "@/lib/catalog/localize";
import { getOccasionProductCounts, getOccasions } from "@/lib/catalog/queries";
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
 * Every occasion (specs/005-shop-discovery US1, FR-005 as amended 2026-11-25): the shared page
 * opening, then the eight occasions, each with its own studio photo (constitution VII: real
 * flowers lead) and its number of products.
 */
export default async function OccasionsPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "occasions" });
  const twinLocale = getOtherLocale(locale);
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "occasions" });
  const [rows, counts] = await Promise.all([getOccasions(), getOccasionProductCounts()]);
  const occasions = rows.map((occasion) => localizeOccasion(occasion, locale));
  const countLabels = new Map(
    occasions.map((occasion) => [occasion.slug, t("productCount", { count: counts.get(occasion.slug) ?? 0 })]),
  );

  return (
    <>
      <PageIntro
        id="occasions-title"
        slot="occasions-intro"
        twin={{ text: tTwin("title"), locale: twinLocale }}
        title={t.rich("heading", { em: (chunks) => <em>{chunks}</em> })}
        body={t("intro")}
      />
      <div className="mx-auto w-full max-w-6xl px-4 pb-24 sm:px-6 sm:pb-32">
        <OccasionGrid occasions={occasions} label={t("listLabel")} countLabels={countLabels} />
      </div>
    </>
  );
}

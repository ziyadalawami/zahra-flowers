import { ArrowRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { OccasionTile } from "@/components/occasions/occasion-tile";
import { Link } from "@/i18n/navigation";
import type { OccasionView } from "@/lib/catalog/localize";
import { GalleryRail } from "./gallery-rail";
import { SectionHeading } from "./section-heading";

type ShopByOccasionProps = { occasions: readonly OccasionView[] };

/**
 * "Shop by occasion" on the home page (specs/005-shop-discovery FR-032): every occasion as a
 * tall studio photo in a horizontal gallery, numbered, with every other photo set lower so the
 * row has a gentle rhythm. A link to the occasions overview follows.
 */
export async function ShopByOccasion({ occasions }: ShopByOccasionProps) {
  const t = await getTranslations("home.occasions");

  return (
    <section data-slot="home-occasions" aria-labelledby="home-occasions-title" className="reveal pt-20 sm:pt-28">
      <GalleryRail
        label={t("title")}
        previousLabel={t("previous")}
        nextLabel={t("next")}
        header={<SectionHeading id="home-occasions-title" eyebrow={t("eyebrow")} title={t("title")} body={t("body")} />}
      >
        {occasions.map((occasion, index) => (
          <li
            key={occasion.slug}
            className="w-[70vw] max-w-[19rem] shrink-0 snap-start sm:w-[19rem] sm:even:mt-16"
          >
            <OccasionTile
              occasion={occasion}
              headingLevel={3}
              number={String(index + 1).padStart(2, "0")}
              sizes="(min-width: 640px) 19rem, 70vw"
              showDescription
            />
          </li>
        ))}
      </GalleryRail>
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <Link
          href="/occasions"
          className="group/all label-caps relative inline-flex min-h-11 items-center gap-2 text-foreground underline decoration-primary/40 underline-offset-8 transition-colors duration-150 hover:text-primary hover:decoration-primary"
        >
          {t("viewAll")}
          <ArrowRightIcon
            aria-hidden="true"
            strokeWidth={1.25}
            className="size-4 transition-transform duration-200 group-hover/all:translate-x-1 rtl:-scale-x-100 rtl:group-hover/all:-translate-x-1"
          />
          <PendingLinkIndicator />
        </Link>
      </div>
    </section>
  );
}

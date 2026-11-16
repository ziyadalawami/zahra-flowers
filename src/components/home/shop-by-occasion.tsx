import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { OccasionGrid } from "@/components/occasions/occasion-grid";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { OccasionView } from "@/lib/catalog/localize";

type ShopByOccasionProps = { occasions: readonly OccasionView[] };

/**
 * "Shop by occasion" on the home page (specs/005-shop-discovery FR-032): every occasion as a
 * tile linking to its page, then a link to the occasions overview.
 */
export async function ShopByOccasion({ occasions }: ShopByOccasionProps) {
  const t = await getTranslations("home.occasions");

  return (
    <section
      data-slot="home-occasions"
      aria-labelledby="home-occasions-title"
      className="bg-secondary/25 py-14 sm:py-20"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <h2 id="home-occasions-title" className="text-center text-3xl leading-tight text-foreground sm:text-4xl">
          {t("title")}
        </h2>
        <div className="mt-8 sm:mt-10">
          <OccasionGrid occasions={occasions} label={t("title")} headingLevel={3} />
        </div>
        <div className="mt-10 flex justify-center">
          <Button asChild variant="outline">
            <Link href="/occasions" className="relative">
              {t("viewAll")}
              <PendingLinkIndicator />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

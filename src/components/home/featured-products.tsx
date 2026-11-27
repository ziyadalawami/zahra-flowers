import { ArrowRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getTwinLocale } from "@/i18n/twin-translations";
import { BloomMark } from "@/components/brand/botanical-marks";
import { ProductCard } from "@/components/catalog/product-card";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { ProductCardView } from "@/lib/catalog/localize";
import { SectionHeading } from "./section-heading";

type FeaturedProductsProps = { products: readonly ProductCardView[] };

/**
 * "Featured bouquets" on the home page (specs/005-shop-discovery FR-031): up to four products
 * the store marks as featured, in display order. Left out entirely when nothing is featured.
 *
 * Redesign 2026-11-25: in a blush panel inset like the hero frame, a short introduction with the link to the shop stays in
 * view on wide screens while the four bouquets, two by two and larger than in the shop grid,
 * scroll past beside it. On phones the introduction comes first, then the cards two across.
 */
export async function FeaturedProducts({ products }: FeaturedProductsProps) {
  if (products.length === 0) {
    return null;
  }
  const t = await getTranslations("home.featured");
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "home.featured" });

  return (
    <section
      data-slot="home-featured"
      aria-labelledby="home-featured-title"
      className="bg-secondary/60"
    >
      <div>
        <div className="mx-auto grid w-full max-w-6xl gap-12 px-4 py-20 sm:px-6 sm:py-28 lg:grid-cols-12 lg:gap-16">
          <div className="flex flex-col items-start gap-8 lg:sticky lg:top-28 lg:col-span-4 lg:self-start">
            <BloomMark className="size-9 text-primary" />
            <SectionHeading
              id="home-featured-title"
              twin={{ text: tTwin("twin"), locale: twinLocale }}
              title={t.rich("title", { em: (chunks) => <em>{chunks}</em> })}
              body={t("body")}
            />
            <Button asChild variant="outline" size="lg">
              <Link href="/shop" className="group/all relative">
                {t("viewAll")}
                <ArrowRightIcon
                  aria-hidden="true"
                  strokeWidth={1.25}
                  className="transition-transform duration-200 group-hover/all:translate-x-1 rtl:-scale-x-100 rtl:group-hover/all:-translate-x-1"
                />
                <PendingLinkIndicator />
              </Link>
            </Button>
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-8 sm:gap-y-14 lg:col-span-8">
            {products.map((product, index) => (
              <li key={product.slug} className="min-w-0">
                <ProductCard product={product} eager={index < 2} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

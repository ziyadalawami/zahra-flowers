import { ArrowRightIcon } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ProductGrid } from "@/components/catalog/product-grid";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { ProductCardView } from "@/lib/catalog/localize";
import { SectionHeading } from "./section-heading";

type FeaturedProductsProps = { products: readonly ProductCardView[] };

/**
 * "Featured bouquets" on the home page (specs/005-shop-discovery FR-031): up to four products
 * the store marks as featured, in display order, with a link to the shop beside the heading.
 * Left out entirely when nothing is featured.
 */
export async function FeaturedProducts({ products }: FeaturedProductsProps) {
  if (products.length === 0) {
    return null;
  }
  const t = await getTranslations("home.featured");

  return (
    <section
      data-slot="home-featured"
      aria-labelledby="home-featured-title"
      className="reveal mx-auto w-full max-w-6xl px-4 pt-16 pb-20 sm:px-6 sm:pt-20 sm:pb-28"
    >
      <SectionHeading
        id="home-featured-title"
        eyebrow={t("eyebrow")}
        title={t("title")}
        action={
          <Link
            href="/shop"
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
        }
      />
      <div className="mt-10 sm:mt-12">
        <ProductGrid products={products} />
      </div>
    </section>
  );
}

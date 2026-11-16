import { getTranslations } from "next-intl/server";
import { ProductGrid } from "@/components/catalog/product-grid";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { ProductCardView } from "@/lib/catalog/localize";

type FeaturedProductsProps = { products: readonly ProductCardView[] };

/**
 * "Featured bouquets" on the home page (specs/005-shop-discovery FR-031): up to four products
 * the store marks as featured, in display order, then a link to the shop. Left out entirely
 * when nothing is featured.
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
      className="mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20"
    >
      <h2 id="home-featured-title" className="text-center text-3xl leading-tight text-foreground sm:text-4xl">
        {t("title")}
      </h2>
      <div className="mt-8 sm:mt-10">
        <ProductGrid products={products} />
      </div>
      <div className="mt-10 flex justify-center">
        <Button asChild variant="outline">
          <Link href="/shop" className="relative">
            {t("viewAll")}
            <PendingLinkIndicator />
          </Link>
        </Button>
      </div>
    </section>
  );
}

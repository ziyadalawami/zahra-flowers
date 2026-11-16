import { getTranslations } from "next-intl/server";
import { CategoryNav } from "@/components/catalog/category-nav";
import { ProductGrid } from "@/components/catalog/product-grid";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { CategoryView, ProductCardView } from "@/lib/catalog/localize";

type ShopViewProps = {
  /** The page heading: the shop title, or the category's name. */
  title: string;
  categories: readonly CategoryView[];
  products: readonly ProductCardView[];
  /** `null` when all products are showing. */
  currentCategorySlug: string | null;
};

/**
 * The shop page body, shared by `/shop` and `/shop/{category}` (specs/004-product-catalog
 * US1): heading, category choices, and the product grid or an empty message (FR-009).
 */
export async function ShopView({ title, categories, products, currentCategorySlug }: ShopViewProps) {
  const t = await getTranslations("shop");

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-center text-4xl leading-tight break-words text-foreground sm:text-5xl">
        {title}
      </h1>
      <div className="mt-8 sm:mt-10">
        <CategoryNav
          label={t("categoriesLabel")}
          allLabel={t("allProducts")}
          categories={categories}
          currentSlug={currentCategorySlug}
        />
      </div>
      <div className="mt-10 sm:mt-12">
        {products.length > 0 ? (
          <ProductGrid products={products} />
        ) : (
          <div data-slot="shop-empty" className="mx-auto flex max-w-xl flex-col items-center gap-6 py-10 text-center">
            <p className="text-lg leading-relaxed text-muted-foreground">
              {currentCategorySlug === null ? t("empty") : t("emptyCategory")}
            </p>
            {currentCategorySlug === null ? null : (
              <Button asChild variant="outline">
                <Link href="/shop">{t("backToAll")}</Link>
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

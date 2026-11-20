import { getTranslations } from "next-intl/server";
import { ActiveFilters } from "@/components/catalog/active-filters";
import { CategoryNav } from "@/components/catalog/category-nav";
import { ListingPagination } from "@/components/catalog/listing-pagination";
import { ListingResultsBar } from "@/components/catalog/listing-results-bar";
import { ListingSort } from "@/components/catalog/listing-sort";
import { ListingSummary } from "@/components/catalog/listing-summary";
import { MobileFilters } from "@/components/catalog/mobile-filters";
import { ProductGrid } from "@/components/catalog/product-grid";
import { ShopFilters } from "@/components/catalog/shop-filters";
import { ShopResultsShell } from "@/components/catalog/shop-results-shell";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { CategoryView, OccasionView, ProductCardView } from "@/lib/catalog/localize";
import type { PageWindow } from "@/lib/catalog/pagination";
import { EMPTY_QUERY, isActive, toQueryString, type ProductFacets, type ShopQuery } from "@/lib/catalog/shop-query";

type ShopViewProps = {
  /** The page heading: the shop title, or the category's name. */
  title: string;
  categories: readonly CategoryView[];
  occasions: readonly OccasionView[];
  /** The products shown on this page. */
  products: readonly ProductCardView[];
  /** Which page is shown; `total` counts every match. */
  window: PageWindow;
  /** `null` when all categories are showing. */
  currentCategorySlug: string | null;
  query: ShopQuery;
  /** Every product of the current category, unfiltered (for the phone panel's count). */
  facets: readonly ProductFacets[];
  currency: string;
};

/**
 * The shop page body, shared by `/shop` and `/shop/{category}` (specs/004-product-catalog US1,
 * specs/005-shop-discovery US2, US3, contracts/ui-discovery.md `ShopView`): heading, category
 * choices, then the filters beside (desktop) or above (phones) the results, with their empty
 * and no-results states.
 */
export async function ShopView({
  title,
  categories,
  occasions,
  products,
  window,
  currentCategorySlug,
  query,
  facets,
  currency,
}: ShopViewProps) {
  const t = await getTranslations("shop");
  const tFilters = await getTranslations("filters");
  const tSearch = await getTranslations("search");
  const basePath = currentCategorySlug === null ? "/shop" : `/shop/${currentCategorySlug}`;
  const active = isActive(query);
  const filterOccasions = occasions.map(({ slug, name }) => ({ slug, name }));

  const controls = (
    <>
      <aside aria-label={tFilters("title")} className="hidden w-64 shrink-0 lg:block">
        <ShopFilters
          query={query}
          occasions={filterOccasions}
          currency={currency}
          basePath={basePath}
          mode="instant"
          idPrefix="desktop"
        />
      </aside>
      <MobileFilters
        query={query}
        facets={facets}
        occasions={filterOccasions}
        currency={currency}
        basePath={basePath}
        className="lg:hidden"
      />
    </>
  );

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
          preserveQuery={toQueryString(query)}
        />
      </div>
      <ShopResultsShell controls={controls} className="mt-10 flex flex-col gap-6 sm:mt-12 lg:flex-row lg:gap-10">
        <div id="results" tabIndex={-1} className="flex scroll-mt-24 flex-col gap-8 outline-none">
          <div className="flex flex-col gap-3">
            <ListingResultsBar
              summary={<ListingSummary window={window} active={active} />}
              sort={window.total > 0 ? <ListingSort query={query} basePath={basePath} idPrefix="shop" /> : null}
            />
            <ActiveFilters query={query} basePath={basePath} occasions={occasions} currency={currency} />
          </div>
          {products.length > 0 ? (
            <>
              <ProductGrid products={products} />
              <ListingPagination basePath={basePath} query={query} window={window} />
            </>
          ) : active ? (
            <div
              data-slot="shop-no-results"
              className="mx-auto flex max-w-xl flex-col items-center gap-6 py-10 text-center"
            >
              <p className="text-lg leading-relaxed text-muted-foreground">
                {query.qDisplay ? tSearch("noResults", { query: query.qDisplay }) : tFilters("noResults")}
              </p>
              <Button asChild variant="outline">
                <Link href={`${basePath}${toQueryString({ ...EMPTY_QUERY, sort: query.sort })}`}>
                  {tFilters("clearAll")}
                </Link>
              </Button>
            </div>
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
      </ShopResultsShell>
    </div>
  );
}

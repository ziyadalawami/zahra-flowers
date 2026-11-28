import { getTranslations } from "next-intl/server";
import { getTwinLocale } from "@/i18n/twin-translations";
import { ActiveFilters } from "@/components/catalog/active-filters";
import { CategoryNav } from "@/components/catalog/category-nav";
import { ListingPagination } from "@/components/catalog/listing-pagination";
import { ListingSort } from "@/components/catalog/listing-sort";
import { ListingSummary } from "@/components/catalog/listing-summary";
import { MobileFilters } from "@/components/catalog/mobile-filters";
import { ProductGrid } from "@/components/catalog/product-grid";
import { ShopFilters } from "@/components/catalog/shop-filters";
import { ShopResultsShell } from "@/components/catalog/shop-results-shell";
import { PageIntro } from "@/components/page-intro";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type {
  CategoryView,
  OccasionView,
  ProductCardView,
} from "@/lib/catalog/localize";
import type { PageWindow } from "@/lib/catalog/pagination";
import {
  EMPTY_QUERY,
  isActive,
  toQueryString,
  type ProductFacets,
  type ShopQuery,
} from "@/lib/catalog/shop-query";

type ShopViewProps = {
  /** The page heading: the shop title, or the category's name. */
  title: string;
  /** One line under the heading. */
  intro: string;
  /**
   * The twin word: the heading's name in the other language. A category page passes its
   * category's other name; the shop page leaves it out and uses the shop's own twin.
   */
  twin?: string;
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
 * specs/005-shop-discovery US2, US3, contracts/ui-discovery.md `ShopView`; redesign 2026-11-25):
 * the shared `PageIntro` (heading and its line of text), then the filters beside the results
 * column (desktop) or behind a button at its top (phones). The column opens with the category
 * tabs and the sort on one line (desktop), or the filters button and the sort on one line above
 * the tabs (phones); then the count, the active filters, the products, and the empty and
 * no-results states.
 */
export async function ShopView({
  title,
  intro,
  twin,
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
  const twinLocale = await getTwinLocale();
  const tTwin = await getTranslations({ locale: twinLocale, namespace: "shop" });
  const tFilters = await getTranslations("filters");
  const tSearch = await getTranslations("search");
  const basePath =
    currentCategorySlug === null ? "/shop" : `/shop/${currentCategorySlug}`;
  const active = isActive(query);
  const filterOccasions = occasions.map(({ slug, name }) => ({ slug, name }));

  const controls = (
    <>
      <aside
        aria-label={tFilters("title")}
        className="hidden w-64 shrink-0 lg:block"
      >
        <ShopFilters
          query={query}
          occasions={filterOccasions}
          currency={currency}
          basePath={basePath}
          mode="instant"
          idPrefix="desktop"
        />
      </aside>
    </>
  );

  return (
    <>
      <PageIntro
        id="shop-title"
        twin={{ text: twin ?? tTwin("twin"), locale: twinLocale }}
        title={title}
        body={intro}
      />
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
        <ShopResultsShell
          controls={controls}
          className="flex flex-col gap-6 lg:flex-row lg:gap-10"
        >
          <div
            id="results"
            tabIndex={-1}
            className="flex min-w-0 flex-1 scroll-mt-24 flex-col gap-8 outline-none"
          >
            {/* The grid's header (brand round 2026-11-27, board option A "quiet line"): the
              category tabs alone on their line, then one thin ruled line with the filters button
              (phones; the sidebar has them from `lg` up) at the start and the sort at the end, both
              as quiet words. The count and the active filters close the header. */}
            <div className="flex flex-col gap-5">
              <CategoryNav
                label={t("categoriesLabel")}
                allLabel={t("allProducts")}
                categories={categories}
                currentSlug={currentCategorySlug}
                preserveQuery={toQueryString(query)}
              />
              <div
                data-slot="shop-toolbar"
                // From `lg` up the line holds only the sort, so it goes when there is nothing to sort.
                className={cn(
                  "flex flex-wrap items-center justify-between gap-x-4 border-y border-border lg:justify-end",
                  window.total === 0 && "lg:hidden",
                )}
              >
                <MobileFilters
                  query={query}
                  facets={facets}
                  occasions={filterOccasions}
                  currency={currency}
                  basePath={basePath}
                  // Without JavaScript it is an inline <details>: open, it takes the whole line.
                  className="lg:hidden open:basis-full"
                />
                {window.total > 0 ? (
                  <ListingSort query={query} basePath={basePath} idPrefix="shop" />
                ) : null}
              </div>
              <div className="flex flex-col gap-3 empty:hidden">
                <ListingSummary window={window} active={active} />
                <ActiveFilters
                  query={query}
                  basePath={basePath}
                  occasions={occasions}
                  currency={currency}
                />
              </div>
            </div>
            {products.length > 0 ? (
              <>
                <ProductGrid products={products} />
                <ListingPagination
                  basePath={basePath}
                  query={query}
                  window={window}
                />
              </>
            ) : active ? (
              <div
                data-slot="shop-no-results"
                className="mx-auto flex max-w-xl flex-col items-center gap-6 py-10 text-center"
              >
                <p className="text-lg leading-relaxed text-muted-foreground">
                  {query.qDisplay
                    ? tSearch("noResults", { query: query.qDisplay })
                    : tFilters("noResults")}
                </p>
                <Button asChild variant="outline">
                  <Link
                    href={`${basePath}${toQueryString({ ...EMPTY_QUERY, sort: query.sort })}`}
                  >
                    {tFilters("clearAll")}
                  </Link>
                </Button>
              </div>
            ) : (
              <div
                data-slot="shop-empty"
                className="mx-auto flex max-w-xl flex-col items-center gap-6 py-10 text-center"
              >
                <p className="text-lg leading-relaxed text-muted-foreground">
                  {currentCategorySlug === null
                    ? t("empty")
                    : t("emptyCategory")}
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
    </>
  );
}

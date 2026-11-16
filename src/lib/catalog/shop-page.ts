import "server-only";
import { env } from "@/lib/env";
import { localizeProductCard, type ProductCardView } from "./localize";
import { getShopCatalog } from "./queries";
import {
  isActive,
  matchesShopQuery,
  parseShopQuery,
  toFacets,
  type ProductFacets,
  type SearchParamsInput,
  type ShopQuery,
} from "./shop-query";
import type { AppLocale } from "@/i18n/routing";

export type ShopPageData = {
  query: ShopQuery;
  /** Every product of the page's category, unfiltered (the phone panel counts over these). */
  facets: ProductFacets[];
  /** The products that match the query, in display order. */
  products: ProductCardView[];
  currency: string;
};

/**
 * Loads and filters the shop for `/shop` (`categorySlug` null) or `/shop/{categorySlug}`
 * (specs/005-shop-discovery research R1, R2). The catalog read is cached; filtering happens in
 * memory with the same `matchesShopQuery` the browser uses.
 */
export async function loadShopPage(
  locale: AppLocale,
  categorySlug: string | null,
  searchParams: SearchParamsInput,
): Promise<ShopPageData> {
  const query = parseShopQuery(searchParams);
  const rows = await getShopCatalog(categorySlug);
  const currency = env.STORE_CURRENCY;
  const facets = rows.map((row) => toFacets(row));
  const products = isActive(query)
    ? rows.filter((_, index) => matchesShopQuery(facets[index], query, currency))
    : rows;
  return {
    query,
    facets,
    products: products.map((row) => localizeProductCard(row, locale)),
    currency,
  };
}

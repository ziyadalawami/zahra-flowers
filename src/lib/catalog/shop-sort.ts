/**
 * The listing sorts (specs/010-product-extras FR-001 to FR-004, research R6, R7, data-model.md §3
 * "Sorting"). Pure, so the server and the tests share it.
 */

export const SHOP_SORTS = ["recommended", "price-asc", "price-desc", "newest", "popular"] as const;
export type ShopSort = (typeof SHOP_SORTS)[number];

/** The store's own order; written in the address as no `sort` value (clarification Q2). */
export const DEFAULT_SORT: ShopSort = "recommended";

/** "Most popular" counts units ordered in the last 90 days (clarification Q1). */
export const POPULARITY_WINDOW_DAYS = 90;

/** Units ordered per product id, from non-cancelled orders in the window. Never sent to the browser. */
export type Popularity = Record<string, number>;

/** What sorting needs to know about one product. */
export type SortFacts = { id: string; position: number; priceMinor: number; createdAtMs: number };

export function isShopSort(value: string): value is ShopSort {
  return SHOP_SORTS.some((sort) => sort === value);
}

type Compare = (a: SortFacts, b: SortFacts) => number;

function primary(sort: ShopSort, popularity: Popularity | null): Compare {
  switch (sort) {
    case "price-asc":
      return (a, b) => a.priceMinor - b.priceMinor;
    case "price-desc":
      return (a, b) => b.priceMinor - a.priceMinor;
    case "newest":
      return (a, b) => b.createdAtMs - a.createdAtMs;
    case "popular":
      return (a, b) => (popularity?.[b.id] ?? 0) - (popularity?.[a.id] ?? 0);
    case "recommended":
      return () => 0;
  }
}

/**
 * The items in the chosen order, as a new array. Every tie falls back to the store's order
 * (`position`, unique), so the order is total and paging never repeats or skips a product
 * (spec edge case "Equal values", SC-002).
 */
export function sortListing<T extends SortFacts>(
  items: readonly T[],
  sort: ShopSort,
  popularity: Popularity | null,
): T[] {
  const compare = primary(sort, popularity);
  return [...items].sort((a, b) => compare(a, b) || a.position - b.position);
}

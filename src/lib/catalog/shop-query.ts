import { majorToMinor } from "@/lib/money";
import { isColorKey, orderColors, type ColorKey } from "./colors";
import { isOccasionSlug, orderOccasions, type OccasionSlug } from "./occasions";
import { PRICE_INPUT_MAX_LENGTH, parseWholeAmount } from "./price-input";
import { normalizeSearchText } from "./search-text";
import { DEFAULT_SORT, isShopSort, type ShopSort } from "./shop-sort";

/**
 * The shop's search and filters (specs/005-shop-discovery data-model.md "View and logic types",
 * contracts/routes.md "Shop query string", research R2–R5). Everything here is pure: the server
 * uses it to filter the shop, and the phone filter panel uses the same `matchesShopQuery` for its
 * live "Show N products" count, so the two can never disagree. The sort is part of the query too
 * (specs/010-product-extras research R6), so every link built from it keeps the sort; the page
 * number is not, so every such link returns to page 1 (research R9).
 */

export const SEARCH_MAX_LENGTH = 100;

export type ShopQuery = {
  /** Normalized for matching; "" means no search. */
  q: string;
  /** Trimmed original (at most 100 characters), shown back to the visitor. */
  qDisplay: string;
  /** Unique, in display order. */
  occasions: OccasionSlug[];
  /** Unique, in display order. */
  colors: ColorKey[];
  /** Whole major units; `minMajor <= maxMajor` when both are set. */
  minMajor: number | null;
  maxMajor: number | null;
  /** A value was given but is not a whole amount (FR-022); it is ignored. */
  problems: { min: boolean; max: boolean };
  /** What the visitor typed into an invalid price field, to show it back for correction. */
  invalidInput: { min: string; max: string };
  /** The order of the list; not a filter (`isActive` ignores it). */
  sort: ShopSort;
};

/** What matching needs to know about one product. */
export type ProductFacets = {
  id: string;
  slug: string;
  categorySlug: string;
  occasionSlugs: OccasionSlug[];
  colors: ColorKey[];
  priceMinor: number;
  /** `normalize(nameEn) + "\n" + normalize(nameAr)`; the newline stops a match spanning both. */
  searchKey: string;
};

export type FacetSource = {
  id: string;
  slug: string;
  categorySlug: string;
  nameEn: string;
  nameAr: string;
  priceMinor: number;
  colors: readonly ColorKey[];
  occasionSlugs: readonly OccasionSlug[];
};

export const EMPTY_QUERY: ShopQuery = {
  q: "",
  qDisplay: "",
  occasions: [],
  colors: [],
  minMajor: null,
  maxMajor: null,
  problems: { min: false, max: false },
  invalidInput: { min: "", max: "" },
  sort: DEFAULT_SORT,
};

export type SearchParamsInput =
  | URLSearchParams
  | Record<string, string | string[] | undefined>;

function getAll(params: SearchParamsInput, key: string): string[] {
  if (params instanceof URLSearchParams) {
    return params.getAll(key);
  }
  const value = params[key];
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

function getFirst(params: SearchParamsInput, key: string): string | null {
  return getAll(params, key)[0] ?? null;
}

/** Parses the address's query string. Never throws; unknown values are dropped (FR-028). */
export function parseShopQuery(params: SearchParamsInput): ShopQuery {
  const qDisplay = (getFirst(params, "q") ?? "").trim().slice(0, SEARCH_MAX_LENGTH).trim();
  const occasions = orderOccasions(getAll(params, "occasion").filter(isOccasionSlug));
  const colors = orderColors(getAll(params, "color").filter(isColorKey));

  const minRaw = getFirst(params, "min");
  const maxRaw = getFirst(params, "max");
  const min = parseWholeAmount(minRaw);
  const max = parseWholeAmount(maxRaw);
  let minMajor = min !== null && "value" in min ? min.value : null;
  let maxMajor = max !== null && "value" in max ? max.value : null;
  if (minMajor !== null && maxMajor !== null && minMajor > maxMajor) {
    [minMajor, maxMajor] = [maxMajor, minMajor];
  }
  const sortRaw = getFirst(params, "sort") ?? "";
  const sort = isShopSort(sortRaw) ? sortRaw : DEFAULT_SORT;
  const minInvalid = min !== null && "invalid" in min;
  const maxInvalid = max !== null && "invalid" in max;

  return {
    q: normalizeSearchText(qDisplay),
    qDisplay,
    occasions,
    colors,
    minMajor,
    maxMajor,
    problems: { min: minInvalid, max: maxInvalid },
    invalidInput: {
      min: minInvalid ? (minRaw ?? "").trim().slice(0, PRICE_INPUT_MAX_LENGTH * 2) : "",
      max: maxInvalid ? (maxRaw ?? "").trim().slice(0, PRICE_INPUT_MAX_LENGTH * 2) : "",
    },
    sort,
  };
}

/**
 * The canonical query string for a query: `q, occasion…, color…, min, max, sort`, with occasions
 * and colors in display order and empty or default values left out, so equal queries give equal
 * addresses.
 */
export function toSearchParams(query: ShopQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.qDisplay) {
    params.set("q", query.qDisplay);
  }
  for (const occasion of orderOccasions(query.occasions)) {
    params.append("occasion", occasion);
  }
  for (const color of orderColors(query.colors)) {
    params.append("color", color);
  }
  if (query.minMajor !== null) {
    params.set("min", String(query.minMajor));
  }
  if (query.maxMajor !== null) {
    params.set("max", String(query.maxMajor));
  }
  if (query.sort !== DEFAULT_SORT) {
    params.set("sort", query.sort);
  }
  return params;
}

/** `?…` for a query, or "" when nothing is active. */
export function toQueryString(query: ShopQuery): string {
  const text = toSearchParams(query).toString();
  return text ? `?${text}` : "";
}

/** Whether a search or any filter is active (drives the count, chips and "Clear all"). The sort is not a filter. */
export function isActive(query: ShopQuery): boolean {
  return (
    query.q !== "" ||
    query.occasions.length > 0 ||
    query.colors.length > 0 ||
    query.minMajor !== null ||
    query.maxMajor !== null
  );
}

/**
 * How many filters are active, for the "Filters" button badge. The search is not a filter
 * panel choice, so it is not counted; a price range counts once.
 */
export function countActive(query: ShopQuery): number {
  const price = query.minMajor !== null || query.maxMajor !== null ? 1 : 0;
  return query.occasions.length + query.colors.length + price;
}

/**
 * Whether search engines should index this view: the plain listing only, with no filter, the
 * default sort and page 1 (specs/010-product-extras FR-014, research R13).
 */
export function isIndexableView(query: ShopQuery, page: number): boolean {
  return !isActive(query) && query.sort === DEFAULT_SORT && page === 1;
}

export function toFacets(source: FacetSource): ProductFacets {
  return {
    id: source.id,
    slug: source.slug,
    categorySlug: source.categorySlug,
    occasionSlugs: [...source.occasionSlugs],
    colors: [...source.colors],
    priceMinor: source.priceMinor,
    searchKey: `${normalizeSearchText(source.nameEn)}\n${normalizeSearchText(source.nameAr)}`,
  };
}

/**
 * Whether a product matches: AND across kinds (search, occasions, colors, price), OR within
 * occasions and within colors, price bounds inclusive (FR-018, FR-019, FR-022). The category
 * comes from the page address and is applied before this.
 */
export function matchesShopQuery(
  facets: ProductFacets,
  query: ShopQuery,
  currency: string,
): boolean {
  if (query.q !== "" && !facets.searchKey.includes(query.q)) {
    return false;
  }
  if (
    query.occasions.length > 0 &&
    !query.occasions.some((occasion) => facets.occasionSlugs.includes(occasion))
  ) {
    return false;
  }
  if (query.colors.length > 0 && !query.colors.some((color) => facets.colors.includes(color))) {
    return false;
  }
  if (query.minMajor !== null && facets.priceMinor < majorToMinor(query.minMajor, currency)) {
    return false;
  }
  if (query.maxMajor !== null && facets.priceMinor > majorToMinor(query.maxMajor, currency)) {
    return false;
  }
  return true;
}

/** The products that match, in their original order. */
export function filterFacets(
  facets: readonly ProductFacets[],
  query: ShopQuery,
  currency: string,
): ProductFacets[] {
  return facets.filter((item) => matchesShopQuery(item, query, currency));
}

/** Builders for "remove this value" chip links. */
export function withoutSearch(query: ShopQuery): ShopQuery {
  return { ...query, q: "", qDisplay: "" };
}

export function withoutOccasion(query: ShopQuery, occasion: OccasionSlug): ShopQuery {
  return { ...query, occasions: query.occasions.filter((item) => item !== occasion) };
}

export function withoutColor(query: ShopQuery, color: ColorKey): ShopQuery {
  return { ...query, colors: query.colors.filter((item) => item !== color) };
}

export function withoutPrice(query: ShopQuery): ShopQuery {
  return {
    ...query,
    minMajor: null,
    maxMajor: null,
    problems: { min: false, max: false },
    invalidInput: { min: "", max: "" },
  };
}

import { toLatinDigits } from "./price-input";
import type { SearchParamsInput } from "./shop-query";

/**
 * Listing pages (specs/010-product-extras FR-008 to FR-010, research R9, data-model.md §3
 * "Pagination"). Pure, so the server and the tests share it.
 */

/** 24 fills whole rows on the 2-, 3- and 4-column product grids (FR-008). */
export const LISTING_PAGE_SIZE = 24;
/** The largest page number the address can carry: 1–4 digits. */
export const MAX_PAGE_PARAM = 9999;

/**
 * `page` from the address: 1–4 Latin or Arabic-Indic digits, at least 1. Anything else (missing,
 * zero, negative, decimal, text, five or more digits) is page 1, with no error (FR-010).
 */
export function parseListingPage(params: SearchParamsInput): number {
  const raw = params instanceof URLSearchParams ? params.get("page") : params.page;
  const first = Array.isArray(raw) ? raw[0] : raw;
  if (first === undefined || first === null) {
    return 1;
  }
  const text = toLatinDigits(first.trim());
  if (!/^\d{1,4}$/.test(text)) {
    return 1;
  }
  const page = Number.parseInt(text, 10);
  return page >= 1 ? page : 1;
}

export type PageWindow = {
  /** The page to show, clamped to `1..pageCount`. */
  page: number;
  /** At least 1: an empty list has one, empty, page. */
  pageCount: number;
  /** 0-based slice start. */
  start: number;
  /** Exclusive slice end. */
  end: number;
  /** Every match, not just this page (FR-013). */
  total: number;
  /** The requested page is past the last one; the page redirects to `page` (FR-010). */
  outOfRange: boolean;
};

export function paginate(total: number, requested: number, pageSize = LISTING_PAGE_SIZE): PageWindow {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const outOfRange = total > 0 && requested > pageCount;
  const page = Math.min(Math.max(1, requested), pageCount);
  const start = (page - 1) * pageSize;
  const end = Math.min(start + pageSize, total);
  return { page, pageCount, start, end, total, outOfRange };
}

export type PageItem = { kind: "page"; page: number } | { kind: "gap"; key: string };

/**
 * The page numbers to show (FR-009): the first and last page and the current page ± 1. A gap
 * ("…") is used only for two or more hidden pages; a single hidden page is shown as its number.
 * Empty when there is one page.
 */
export function pageItems(page: number, pageCount: number): PageItem[] {
  if (pageCount <= 1) {
    return [];
  }
  const shown = new Set<number>([1, pageCount, page - 1, page, page + 1]);
  const numbers = [...shown].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b);
  const items: PageItem[] = [];
  let previous = 0;
  for (const n of numbers) {
    const hidden = n - previous - 1;
    if (hidden === 1) {
      items.push({ kind: "page", page: n - 1 });
    } else if (hidden >= 2) {
      items.push({ kind: "gap", key: `gap-${previous}` });
    }
    items.push({ kind: "page", page: n });
    previous = n;
  }
  return items;
}

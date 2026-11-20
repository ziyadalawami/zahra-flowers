import { describe, expect, it } from "vitest";
import { isShopSort, SHOP_SORTS, sortListing, type SortFacts } from "../../src/lib/catalog/shop-sort";

// specs/010-product-extras FR-001 to FR-004, research R7.

const item = (id: string, position: number, priceMinor: number, createdAtMs: number): SortFacts => ({
  id,
  position,
  priceMinor,
  createdAtMs,
});

// Positions 1–5; b and d share a price, c and e share a creation time.
const ITEMS: SortFacts[] = [
  item("c", 3, 3000, 500),
  item("a", 1, 5000, 100),
  item("e", 5, 1000, 500),
  item("b", 2, 2000, 300),
  item("d", 4, 2000, 200),
];

const ids = (items: readonly SortFacts[]) => items.map((entry) => entry.id);

describe("sortListing", () => {
  it("recommended is the store's order", () => {
    expect(ids(sortListing(ITEMS, "recommended", null))).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("price-asc puts the cheapest first, ties in store order", () => {
    expect(ids(sortListing(ITEMS, "price-asc", null))).toEqual(["e", "b", "d", "c", "a"]);
  });

  it("price-desc puts the most expensive first, ties in store order", () => {
    expect(ids(sortListing(ITEMS, "price-desc", null))).toEqual(["a", "c", "b", "d", "e"]);
  });

  it("newest puts the latest first, ties in store order", () => {
    expect(ids(sortListing(ITEMS, "newest", null))).toEqual(["c", "e", "b", "d", "a"]);
  });

  it("popular ranks by units, unsold and tied products in store order", () => {
    const popularity = { d: 7, e: 3, b: 3, unknown: 99 };
    expect(ids(sortListing(ITEMS, "popular", popularity))).toEqual(["d", "b", "e", "a", "c"]);
  });

  it("popular without data is the store's order", () => {
    expect(ids(sortListing(ITEMS, "popular", null))).toEqual(["a", "b", "c", "d", "e"]);
    expect(ids(sortListing(ITEMS, "popular", {}))).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("returns a new array with the same products, for every sort", () => {
    const before = ids(ITEMS);
    for (const sort of SHOP_SORTS) {
      const sorted = sortListing(ITEMS, sort, { a: 1 });
      expect(sorted).not.toBe(ITEMS);
      expect([...ids(sorted)].sort()).toEqual([...before].sort());
    }
    expect(ids(ITEMS)).toEqual(before);
  });
});

describe("isShopSort", () => {
  it("accepts only the five values", () => {
    for (const sort of SHOP_SORTS) expect(isShopSort(sort)).toBe(true);
    for (const value of ["", "PRICE-ASC", "price", "x"]) expect(isShopSort(value)).toBe(false);
  });
});

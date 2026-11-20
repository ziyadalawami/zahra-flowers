import { describe, expect, it } from "vitest";
import { pageItems, paginate, parseListingPage, type PageItem } from "../../src/lib/catalog/pagination";

// specs/010-product-extras FR-008 to FR-010, research R9.

const pageOf = (value: string | undefined) => parseListingPage(value === undefined ? {} : { page: value });

describe("parseListingPage", () => {
  it("reads whole numbers of 1 or more", () => {
    expect(pageOf("2")).toBe(2);
    expect(pageOf(" 7 ")).toBe(7);
    expect(pageOf("0002")).toBe(2);
    expect(pageOf("9999")).toBe(9999);
  });

  it("reads Arabic-Indic digits", () => {
    expect(pageOf("٣")).toBe(3);
    expect(pageOf("١٢")).toBe(12);
  });

  it("treats anything else as page 1", () => {
    for (const value of [undefined, "", "0", "-1", "2.5", "abc", "1e3", "99999", "00002"]) {
      expect(pageOf(value), String(value)).toBe(1);
    }
  });

  it("uses the first value and works with URLSearchParams", () => {
    expect(parseListingPage({ page: ["3", "5"] })).toBe(3);
    expect(parseListingPage(new URLSearchParams("page=4&page=6"))).toBe(4);
  });
});

describe("paginate", () => {
  it("gives an empty list one empty page", () => {
    expect(paginate(0, 1)).toEqual({ page: 1, pageCount: 1, start: 0, end: 0, total: 0, outOfRange: false });
    expect(paginate(0, 5).outOfRange).toBe(false);
  });

  it("fits 24 products on one page", () => {
    expect(paginate(24, 1)).toMatchObject({ pageCount: 1, start: 0, end: 24 });
  });

  it("puts the 25th product on page 2", () => {
    expect(paginate(25, 2)).toMatchObject({ page: 2, pageCount: 2, start: 24, end: 25, outOfRange: false });
  });

  it("flags a page past the end and clamps it", () => {
    expect(paginate(60, 9)).toMatchObject({ page: 3, pageCount: 3, start: 48, end: 60, outOfRange: true });
  });

  it("accepts another page size", () => {
    expect(paginate(10, 2, 4)).toMatchObject({ page: 2, pageCount: 3, start: 4, end: 8 });
  });
});

const render = (items: PageItem[]) => items.map((item) => (item.kind === "page" ? String(item.page) : "…")).join(" ");

describe("pageItems", () => {
  it("shows nothing for a single page", () => {
    expect(pageItems(1, 1)).toEqual([]);
  });

  it("shows every page when few are hidden", () => {
    expect(render(pageItems(1, 3))).toBe("1 2 3");
    expect(render(pageItems(4, 7))).toBe("1 2 3 4 5 6 7");
  });

  it("uses a gap only for two or more hidden pages", () => {
    expect(render(pageItems(5, 10))).toBe("1 … 4 5 6 … 10");
    expect(render(pageItems(4, 8))).toBe("1 2 3 4 5 … 8");
    expect(render(pageItems(2, 10))).toBe("1 2 3 … 10");
    expect(render(pageItems(10, 10))).toBe("1 … 9 10");
  });

  it("gives gaps unique keys", () => {
    const gaps = pageItems(5, 10).filter((item) => item.kind === "gap");
    expect(new Set(gaps.map((gap) => (gap.kind === "gap" ? gap.key : ""))).size).toBe(gaps.length);
  });
});

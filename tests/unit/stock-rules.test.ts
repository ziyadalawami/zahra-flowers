import { describe, expect, it } from "vitest";
import {
  LOW_STOCK_THRESHOLD,
  MAX_STOCK,
  findStockShortages,
  isOutOfStock,
  stockLevel,
} from "@/lib/catalog/stock-rules";

// specs/011-product-inventory FR-005, FR-014, FR-015, research R1, R3 (constitution IV).

describe("stock constants", () => {
  it("uses one store-wide low-stock threshold of 5 and a maximum of 9999", () => {
    expect(LOW_STOCK_THRESHOLD).toBe(5);
    expect(MAX_STOCK).toBe(9999);
  });
});

describe("stockLevel", () => {
  it("is out at 0, low from 1 to 5, ok above", () => {
    expect(stockLevel(0)).toBe("out");
    expect(stockLevel(1)).toBe("low");
    expect(stockLevel(5)).toBe("low");
    expect(stockLevel(6)).toBe("ok");
    expect(stockLevel(9999)).toBe("ok");
  });
});

describe("isOutOfStock", () => {
  it("is true only at 0", () => {
    expect(isOutOfStock(0)).toBe(true);
    expect(isOutOfStock(1)).toBe(false);
  });
});

describe("findStockShortages", () => {
  const stock = new Map([
    ["a", 3],
    ["b", 1],
    ["c", 0],
  ]);

  it("returns nothing when every line fits, including an exact fit", () => {
    expect(
      findStockShortages(
        [
          { productId: "a", quantity: 3 },
          { productId: "b", quantity: 1 },
        ],
        stock,
      ),
    ).toEqual([]);
  });

  it("returns the short products in line order", () => {
    expect(
      findStockShortages(
        [
          { productId: "c", quantity: 1 },
          { productId: "a", quantity: 2 },
          { productId: "b", quantity: 2 },
        ],
        stock,
      ),
    ).toEqual(["c", "b"]);
  });

  it("treats an unknown product as having no stock", () => {
    expect(findStockShortages([{ productId: "gone", quantity: 1 }], stock)).toEqual(["gone"]);
  });

  it("returns nothing for no lines", () => {
    expect(findStockShortages([], stock)).toEqual([]);
  });
});

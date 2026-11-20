import { describe, expect, it } from "vitest";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { SEED_STOCK, planSeed, seedImageRows } from "../../prisma/seed-plan";

// specs/008-admin-panel FR-029, research R15: the seed is create-only.

describe("planSeed", () => {
  it("loads the sample products only into an empty store", () => {
    expect(planSeed({ productCount: 0 })).toEqual({ loadProducts: true });
    expect(planSeed({ productCount: 1 })).toEqual({ loadProducts: false });
    expect(planSeed({ productCount: 40 })).toEqual({ loadProducts: false });
  });
});

// specs/011-product-inventory research R2: created sample products start with stock 20.
describe("SEED_STOCK", () => {
  it("is a whole number within the stock range", () => {
    expect(SEED_STOCK).toBe(20);
  });
});

// specs/010-product-extras research R1: the sample products' second photo is the hover photo.
describe("seedImageRows", () => {
  it("marks exactly one hover photo per sample product, at position 2", () => {
    for (const product of PRODUCT_SEEDS) {
      const rows = seedImageRows(product.images, "p1");
      const hovers = rows.filter((row) => row.isHover);
      expect(hovers.map((row) => row.position), product.slug).toEqual([2]);
      expect(rows.every((row) => row.productId === "p1")).toBe(true);
    }
  });
});

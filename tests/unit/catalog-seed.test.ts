import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATEGORY_SEEDS } from "../../prisma/seed-data/categories";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { categorySeedSchema, productSeedSchema } from "@/lib/catalog/product-schema";

// specs/004-product-catalog US4: the sample data is complete, bilingual and consistent
// (FR-039 to FR-041), checked without a database.

const ARABIC = /[؀-ۿ]/;
const LATIN = /[A-Za-z]/;

describe("catalog seed data", () => {
  it("has the four categories in a fixed order", () => {
    expect(CATEGORY_SEEDS.map((category) => category.slug)).toEqual([
      "bouquets",
      "single-flowers",
      "plants",
      "gift-boxes",
    ]);
    for (const category of CATEGORY_SEEDS) {
      expect(categorySeedSchema.safeParse(category).success, category.slug).toBe(true);
    }
  });

  it("passes the product schema for every product", () => {
    for (const product of PRODUCT_SEEDS) {
      const result = productSeedSchema.safeParse(product);
      expect(result.success, `${product.slug}: ${JSON.stringify(result.error?.issues)}`).toBe(true);
    }
  });

  it("has unique slugs and positions", () => {
    const slugs = PRODUCT_SEEDS.map((product) => product.slug);
    const positions = PRODUCT_SEEDS.map((product) => product.position);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it("gives every category at least three products", () => {
    for (const category of CATEGORY_SEEDS) {
      const count = PRODUCT_SEEDS.filter((product) => product.categorySlug === category.slug).length;
      expect(count, category.slug).toBeGreaterThanOrEqual(3);
    }
    const known = new Set(CATEGORY_SEEDS.map((category) => category.slug));
    for (const product of PRODUCT_SEEDS) {
      expect(known.has(product.categorySlug), product.slug).toBe(true);
    }
  });

  it("writes Arabic fields in Arabic and English fields in English", () => {
    for (const product of PRODUCT_SEEDS) {
      const arabic = [
        product.nameAr,
        product.descriptionAr,
        product.meaningAr,
        ...product.careTipsAr,
        ...product.images.map((image) => image.altAr),
      ];
      const english = [
        product.nameEn,
        product.descriptionEn,
        product.meaningEn,
        ...product.careTipsEn,
        ...product.images.map((image) => image.altEn),
      ];
      for (const text of arabic) {
        expect(ARABIC.test(text), `${product.slug}: ${text}`).toBe(true);
        expect(LATIN.test(text), `${product.slug}: ${text}`).toBe(false);
      }
      for (const text of english) {
        expect(ARABIC.test(text), `${product.slug}: ${text}`).toBe(false);
      }
      expect(product.careTipsAr.length, product.slug).toBe(product.careTipsEn.length);
    }
  });

  it("gives every product two photos that exist on disk", () => {
    for (const product of PRODUCT_SEEDS) {
      expect(product.images.map((image) => image.position), product.slug).toEqual([1, 2]);
      for (const image of product.images) {
        expect(image.path.startsWith("/images/products/"), image.path).toBe(true);
        expect(existsSync(join(process.cwd(), "public", image.path)), image.path).toBe(true);
      }
    }
  });
});

import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATEGORY_SEEDS } from "../../prisma/seed-data/categories";
import { OCCASION_SEEDS } from "../../prisma/seed-data/occasions";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import {
  CATEGORY_NAME_MAX,
  OCCASION_DESCRIPTION_MAX,
  OCCASION_NAME_MAX,
} from "@/lib/catalog/catalog-limits";
import { productFieldErrors, productInputSchema, type ProductFormInput } from "@/lib/admin/product-input";
import { OCCASION_SLUGS } from "@/lib/catalog/occasions";
import {
  categorySeedSchema,
  occasionSeedSchema,
  productSeedSchema,
} from "@/lib/catalog/product-schema";
import { formatMinorForInput } from "@/lib/money";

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

  // specs/005-shop-discovery FR-001, FR-002, FR-034.
  it("has the eight occasions in their fixed order, each passing the schema", () => {
    const ordered = [...OCCASION_SEEDS].sort((a, b) => a.position - b.position);
    expect(ordered.map((occasion) => occasion.slug)).toEqual([...OCCASION_SLUGS]);
    expect(ordered.map((occasion) => occasion.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const occasion of OCCASION_SEEDS) {
      const result = occasionSeedSchema.safeParse(occasion);
      expect(result.success, `${occasion.slug}: ${JSON.stringify(result.error?.issues)}`).toBe(true);
      for (const text of [occasion.nameAr, occasion.descriptionAr]) {
        expect(ARABIC.test(text), `${occasion.slug}: ${text}`).toBe(true);
        expect(LATIN.test(text), `${occasion.slug}: ${text}`).toBe(false);
      }
      for (const text of [occasion.nameEn, occasion.descriptionEn]) {
        expect(ARABIC.test(text), `${occasion.slug}: ${text}`).toBe(false);
      }
    }
  });

  it("gives every product at least one color and one occasion", () => {
    for (const product of PRODUCT_SEEDS) {
      expect(product.colors.length, product.slug).toBeGreaterThanOrEqual(1);
      expect(product.occasionSlugs.length, product.slug).toBeGreaterThanOrEqual(1);
    }
  });

  it("gives every occasion at least one product", () => {
    for (const slug of OCCASION_SLUGS) {
      const products = PRODUCT_SEEDS.filter((product) => product.occasionSlugs.includes(slug));
      expect(products.length, slug).toBeGreaterThanOrEqual(1);
    }
  });

  it("features exactly four products, all bouquets", () => {
    const featured = PRODUCT_SEEDS.filter((product) => product.featured);
    expect(featured).toHaveLength(4);
    for (const product of featured) {
      expect(product.categorySlug, product.slug).toBe("bouquets");
    }
  });

  // Constitution VII (amended 2026-11-18): each occasion has its own photo, registered in
  // src/components/occasions/occasion-photos.ts (a missing slug there is a type error).
  it("has a photo for every seeded occasion", () => {
    for (const occasion of OCCASION_SEEDS) {
      const file = join(process.cwd(), "src", "assets", "images", "occasions", `${occasion.slug}.jpg`);
      expect(existsSync(file), occasion.slug).toBe(true);
    }
  });

  // specs/008-admin-panel research R15: the seed and the admin panel share one set of limits.
  it("fits the admin panel's category and occasion limits", () => {
    for (const category of CATEGORY_SEEDS) {
      expect(category.nameEn.length, category.slug).toBeLessThanOrEqual(CATEGORY_NAME_MAX);
      expect(category.nameAr.length, category.slug).toBeLessThanOrEqual(CATEGORY_NAME_MAX);
    }
    for (const occasion of OCCASION_SEEDS) {
      expect(occasion.nameEn.length, occasion.slug).toBeLessThanOrEqual(OCCASION_NAME_MAX);
      expect(occasion.nameAr.length, occasion.slug).toBeLessThanOrEqual(OCCASION_NAME_MAX);
      expect(occasion.descriptionEn.length, occasion.slug).toBeLessThanOrEqual(OCCASION_DESCRIPTION_MAX);
      expect(occasion.descriptionAr.length, occasion.slug).toBeLessThanOrEqual(OCCASION_DESCRIPTION_MAX);
    }
  });

  it("passes the admin product form's rules, so a seeded product can be saved unchanged (008 research R9)", () => {
    const schema = productInputSchema(2);
    for (const product of PRODUCT_SEEDS) {
      const input: ProductFormInput = {
        nameEn: product.nameEn,
        nameAr: product.nameAr,
        descriptionEn: product.descriptionEn,
        descriptionAr: product.descriptionAr,
        slug: product.slug,
        price: formatMinorForInput(product.priceMinor, 2),
        categoryId: product.categorySlug,
        occasionIds: [...product.occasionSlugs],
        colors: [...product.colors],
        featured: product.featured,
        scentLevel: product.scentLevel,
        meaningEn: product.meaningEn,
        meaningAr: product.meaningAr,
        careTipsEn: [...product.careTipsEn],
        careTipsAr: [...product.careTipsAr],
        lifespanMin: String(product.lifespanMin),
        lifespanMax: String(product.lifespanMax),
        lifespanUnit: product.lifespanUnit,
        photos: product.images.map((image) => ({ imageId: image.path, altEn: image.altEn, altAr: image.altAr })),
        version: "1",
      };
      const result = schema.safeParse(input);
      expect(result.success ? {} : productFieldErrors(result.error), product.slug).toEqual({});
      if (result.success) expect(result.data.priceMinor, product.slug).toBe(product.priceMinor);
    }
  });
});

import { describe, expect, it } from "vitest";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { matchesShopQuery, parseShopQuery, toFacets } from "@/lib/catalog/shop-query";

// specs/005-shop-discovery SC-002: every whole word of every sample product's English and
// Arabic name finds that product.

describe("search finds every sample product by any word of its name", () => {
  for (const product of PRODUCT_SEEDS) {
    it(product.slug, () => {
      const facets = toFacets({
        id: product.slug,
        slug: product.slug,
        categorySlug: product.categorySlug,
        nameEn: product.nameEn,
        nameAr: product.nameAr,
        priceMinor: product.priceMinor,
        colors: product.colors,
        occasionSlugs: product.occasionSlugs,
      });
      const words = [...product.nameEn.split(/\s+/), ...product.nameAr.split(/\s+/)].filter(Boolean);
      for (const word of words) {
        expect(matchesShopQuery(facets, parseShopQuery({ q: word }), "USD"), word).toBe(true);
      }
    });
  }
});

import type { Page } from "@playwright/test";
import { PRODUCT_SEEDS } from "../../../prisma/seed-data/products";
import { filterFacets, parseShopQuery, toFacets } from "../../../src/lib/catalog/shop-query";

const CURRENCY = process.env.STORE_CURRENCY ?? "USD";
const BY_POSITION = [...PRODUCT_SEEDS].sort((a, b) => a.position - b.position);

/**
 * The product slugs a shop address should list, in display order, computed from the sample data
 * with the same matcher the server uses (specs/005-shop-discovery tasks T045, T054).
 */
export function expectedSlugs(search: string, categorySlug: string | null = null): string[] {
  const facets = BY_POSITION.filter(
    (product) => categorySlug === null || product.categorySlug === categorySlug,
  ).map((product) =>
    toFacets({
      id: product.slug,
      slug: product.slug,
      categorySlug: product.categorySlug,
      nameEn: product.nameEn,
      nameAr: product.nameAr,
      priceMinor: product.priceMinor,
      colors: product.colors,
      occasionSlugs: product.occasionSlugs,
    }),
  );
  const query = parseShopQuery(new URLSearchParams(search));
  return filterFacets(facets, query, CURRENCY).map((item) => item.slug);
}

/** The product slugs on the page's cards, in order. */
export async function cardSlugs(page: Page): Promise<string[]> {
  const hrefs = await page
    .locator('[data-slot="shop-results"] [data-slot="product-card-link"], [data-slot="home-featured"] [data-slot="product-card-link"]')
    .evaluateAll((cards) => cards.map((card) => card.getAttribute("href") ?? ""));
  return hrefs.map((href) => href.split("/").pop() ?? "");
}

export const ALL_SLUGS = BY_POSITION.map((product) => product.slug);

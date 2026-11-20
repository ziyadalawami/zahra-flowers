import type { Page } from "@playwright/test";
import { PRODUCT_SEEDS } from "../../../prisma/seed-data/products";
import { filterFacets, parseShopQuery, toFacets } from "../../../src/lib/catalog/shop-query";
import { sortListing, type ShopSort } from "../../../src/lib/catalog/shop-sort";
import { sql } from "./users";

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

/**
 * The sample product slugs an address should list in the given sort, using the app's own
 * `sortListing` (specs/010-product-extras tasks T015). `createdAtMs` is needed for "newest" (read
 * it from the database with `createdAtBySlug`); popularity is not modelled here.
 */
export function expectedSortedSlugs(
  search: string,
  sort: ShopSort,
  categorySlug: string | null = null,
  createdAtMs: Readonly<Record<string, number>> = {},
): string[] {
  const matching = new Set(expectedSlugs(search, categorySlug));
  const facts = BY_POSITION.filter((product) => matching.has(product.slug)).map((product) => ({
    id: product.slug,
    position: product.position,
    priceMinor: product.priceMinor,
    createdAtMs: createdAtMs[product.slug] ?? 0,
  }));
  return sortListing(facts, sort, null).map((item) => item.id);
}

/** Sample product slugs in the store's order for one occasion. */
export function occasionSlugs(occasion: string): string[] {
  return BY_POSITION.filter((product) => (product.occasionSlugs as readonly string[]).includes(occasion)).map(
    (product) => product.slug,
  );
}

/** When each product row was created, by slug, in epoch milliseconds. */
export async function createdAtBySlug(): Promise<Record<string, number>> {
  const rows = await sql<{ slug: string; created_at: Date }>("SELECT slug, created_at FROM products");
  return Object.fromEntries(rows.map((row) => [row.slug, row.created_at.getTime()]));
}

/** The sample products' prices by slug, in minor units. */
export const PRICE_BY_SLUG: Readonly<Record<string, number>> = Object.fromEntries(
  BY_POSITION.map((product) => [product.slug, product.priceMinor]),
);

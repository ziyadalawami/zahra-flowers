import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { prisma } from "@/lib/db";
import { fromColorEnum, orderColors, type ColorKey } from "./colors";
import { isOccasionSlug, orderOccasions, type OccasionSlug } from "./occasions";

/**
 * Catalog reads (specs/004-product-catalog data-model.md "Read models"). Each is wrapped in
 * React `cache()` so `generateMetadata` and the page share one query per render. Rows carry
 * both languages; pages turn them into one language with `localize.ts`.
 */

/** All categories in their fixed order (FR-003). */
export const getCategories = cache(async () =>
  prisma.category.findMany({ orderBy: { position: "asc" } }),
);

/** Products in the store's display order (FR-007), with the main and hover photos only. */
export const getProducts = cache(async (categorySlug?: string) =>
  prisma.product.findMany({
    where: categorySlug ? { category: { slug: categorySlug } } : undefined,
    orderBy: { position: "asc" },
    include: {
      images: { where: { position: { lte: 2 } }, orderBy: { position: "asc" } },
    },
  }),
);

/** One product with its category and every photo, or `null` if the slug is unknown. */
export const getProductBySlug = cache(async (slug: string) =>
  prisma.product.findUnique({
    where: { slug },
    include: { category: true, images: { orderBy: { position: "asc" } } },
  }),
);

/** For `generateStaticParams`. */
export async function getCategorySlugs(): Promise<string[]> {
  const rows = await prisma.category.findMany({ select: { slug: true } });
  return rows.map((row) => row.slug);
}

/** For `generateStaticParams`. */
export async function getProductSlugs(): Promise<string[]> {
  const rows = await prisma.product.findMany({ select: { slug: true } });
  return rows.map((row) => row.slug);
}

/** Every occasion in its fixed order (specs/005-shop-discovery FR-001). */
export const getOccasions = cache(async () =>
  prisma.occasion.findMany({ orderBy: { position: "asc" } }),
);

/** One occasion, or `null` if the slug is unknown (FR-008). */
export const getOccasionBySlug = cache(async (slug: string) =>
  prisma.occasion.findUnique({ where: { slug } }),
);

/** For `generateStaticParams`. */
export async function getOccasionSlugs(): Promise<string[]> {
  const rows = await prisma.occasion.findMany({ select: { slug: true } });
  return rows.map((row) => row.slug);
}

/** An occasion's products in the store's display order, with the main and hover photos (FR-006). */
export const getProductsByOccasion = cache(async (occasionSlug: string) =>
  prisma.product.findMany({
    where: { occasions: { some: { occasion: { slug: occasionSlug } } } },
    orderBy: { position: "asc" },
    include: {
      images: { where: { position: { lte: 2 } }, orderBy: { position: "asc" } },
    },
  }),
);

/** Up to `limit` featured products in display order, for the home page (FR-031). */
export const getFeaturedProducts = cache(async (limit = 4) =>
  prisma.product.findMany({
    where: { featured: true },
    orderBy: { position: "asc" },
    take: limit,
    include: {
      images: { where: { position: { lte: 2 } }, orderBy: { position: "asc" } },
    },
  }),
);

/**
 * Shop catalog reads (specs/005-shop-discovery research R1). The shop pages render per request
 * so they can filter from the address; these reads are cached for five minutes (tag `catalog`),
 * so a request filters in memory instead of querying the database. `unstable_cache` stores
 * results as JSON, so only plain fields are selected (no `Date` columns).
 */
const CATALOG_CACHE = { revalidate: 300, tags: ["catalog"] };

export type ShopCatalogRow = {
  id: string;
  slug: string;
  position: number;
  nameEn: string;
  nameAr: string;
  priceMinor: number;
  categorySlug: string;
  colors: ColorKey[];
  occasionSlugs: OccasionSlug[];
  images: { position: number; path: string; altEn: string; altAr: string }[];
};

async function loadShopCatalog(categorySlug: string | null): Promise<ShopCatalogRow[]> {
  const rows = await prisma.product.findMany({
    where: categorySlug ? { category: { slug: categorySlug } } : undefined,
    orderBy: { position: "asc" },
    select: {
      id: true,
      slug: true,
      position: true,
      nameEn: true,
      nameAr: true,
      priceMinor: true,
      colors: true,
      category: { select: { slug: true } },
      occasions: { select: { occasion: { select: { slug: true } } } },
      images: {
        where: { position: { lte: 2 } },
        orderBy: { position: "asc" },
        select: { position: true, path: true, altEn: true, altAr: true },
      },
    },
  });
  return rows.map(({ category, occasions, colors, ...row }) => ({
    ...row,
    categorySlug: category.slug,
    colors: orderColors(colors.map(fromColorEnum)),
    occasionSlugs: orderOccasions(
      occasions.map((link) => link.occasion.slug).filter(isOccasionSlug),
    ),
  }));
}

/** Products for `/shop` (`null`) or `/shop/{categorySlug}`, unfiltered, in display order. */
export const getShopCatalog = unstable_cache(loadShopCatalog, ["shop-catalog"], CATALOG_CACHE);

/** Categories for the shop pages, cached like the catalog. */
export const getShopCategories = unstable_cache(
  async () =>
    prisma.category.findMany({
      orderBy: { position: "asc" },
      select: { id: true, slug: true, nameEn: true, nameAr: true, position: true },
    }),
  ["shop-categories"],
  CATALOG_CACHE,
);

/** Occasions for the shop's occasion filter, cached like the catalog. */
export const getShopOccasions = unstable_cache(
  async () =>
    prisma.occasion.findMany({
      orderBy: { position: "asc" },
      select: { slug: true, nameEn: true, nameAr: true, descriptionEn: true, descriptionAr: true },
    }),
  ["shop-occasions"],
  CATALOG_CACHE,
);

export type CategoryRow = Awaited<ReturnType<typeof getCategories>>[number];
export type ProductListRow = Awaited<ReturnType<typeof getProducts>>[number];
export type ProductDetailRow = NonNullable<Awaited<ReturnType<typeof getProductBySlug>>>;
export type OccasionRow = Awaited<ReturnType<typeof getOccasions>>[number];

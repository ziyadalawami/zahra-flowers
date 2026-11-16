import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/db";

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

export type CategoryRow = Awaited<ReturnType<typeof getCategories>>[number];
export type ProductListRow = Awaited<ReturnType<typeof getProducts>>[number];
export type ProductDetailRow = NonNullable<Awaited<ReturnType<typeof getProductBySlug>>>;

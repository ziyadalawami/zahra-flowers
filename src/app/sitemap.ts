import type { MetadataRoute } from "next";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { buildSitemap } from "@/lib/seo/sitemap-rules";

// Built with the catalog and refreshed hourly, so new products appear without a deploy.
export const revalidate = 3600;

/** /sitemap.xml: every indexable page in both languages (SEO round 2026-12-02). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categories, occasions, products] = await Promise.all([
    prisma.category.findMany({ orderBy: { position: "asc" }, select: { slug: true, updatedAt: true } }),
    prisma.occasion.findMany({ orderBy: { position: "asc" }, select: { slug: true, updatedAt: true } }),
    prisma.product.findMany({
      orderBy: { position: "asc" },
      select: { slug: true, updatedAt: true, images: { where: { position: 1 }, select: { path: true } } },
    }),
  ]);
  return buildSitemap(env.BETTER_AUTH_URL, {
    categories,
    occasions,
    products: products.map((row) => ({
      slug: row.slug,
      updatedAt: row.updatedAt,
      mainImagePath: row.images[0]?.path ?? null,
    })),
  });
}

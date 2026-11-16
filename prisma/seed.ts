import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { z } from "zod";
import { PrismaClient } from "../generated/prisma/client";
import { toColorEnum } from "../src/lib/catalog/colors";
import {
  categorySeedSchema,
  occasionSeedSchema,
  productSeedSchema,
  type CategorySeed,
  type OccasionSeed,
  type ProductSeed,
} from "../src/lib/catalog/product-schema";
import { CATEGORY_SEEDS } from "./seed-data/categories";
import { OCCASION_SEEDS } from "./seed-data/occasions";
import { PRODUCT_SEEDS } from "./seed-data/products";

/**
 * Loads the four categories, the eight occasions and the sample products with their colors,
 * occasions and featured marks (specs/004-product-catalog research R10,
 * specs/005-shop-discovery data-model.md).
 * Run with `npm run db:seed`. Safe to run any number of times: rows are matched by `slug` and
 * updated in place, so nothing is duplicated (FR-040). Products that are not in the seed data
 * are left alone.
 *
 * This script runs outside Next.js, so it creates its own client instead of importing
 * `src/lib/db.ts` (which is `server-only`).
 */

// Same env files as prisma.config.ts and Next.js; variables that are already set win.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
  }
}

function parseAll<T>(label: string, schema: z.ZodType<T>, items: readonly unknown[]): T[] {
  const problems: string[] = [];
  const parsed: T[] = [];
  items.forEach((item, index) => {
    const result = schema.safeParse(item);
    if (result.success) {
      parsed.push(result.data);
      return;
    }
    for (const issue of result.error.issues) {
      problems.push(`  - ${label}[${index}].${issue.path.join(".")}: ${issue.message}`);
    }
  });
  if (problems.length > 0) {
    throw new Error(`Seed data is invalid; nothing was written:\n${problems.join("\n")}`);
  }
  return parsed;
}

function assertUnique(label: string, values: readonly (string | number)[]): void {
  const seen = new Set<string | number>();
  for (const value of values) {
    if (seen.has(value)) {
      throw new Error(`Seed data is invalid; nothing was written: duplicate ${label} "${value}"`);
    }
    seen.add(value);
  }
}

async function main(): Promise<void> {
  // Validate everything first, so a bad item can never leave the catalog half-written.
  const categories: CategorySeed[] = parseAll("categories", categorySeedSchema, CATEGORY_SEEDS);
  const occasions: OccasionSeed[] = parseAll("occasions", occasionSeedSchema, OCCASION_SEEDS);
  const products: ProductSeed[] = parseAll("products", productSeedSchema, PRODUCT_SEEDS);
  assertUnique("category slug", categories.map((category) => category.slug));
  assertUnique("category position", categories.map((category) => category.position));
  assertUnique("occasion slug", occasions.map((occasion) => occasion.slug));
  assertUnique("occasion position", occasions.map((occasion) => occasion.position));
  assertUnique("product slug", products.map((product) => product.slug));
  assertUnique("product position", products.map((product) => product.position));
  const categorySlugs = new Set(categories.map((category) => category.slug));
  for (const product of products) {
    if (!categorySlugs.has(product.categorySlug)) {
      throw new Error(
        `Seed data is invalid; nothing was written: ${product.slug} uses unknown category "${product.categorySlug}"`,
      );
    }
  }
  const occasionSlugs = new Set<string>(occasions.map((occasion) => occasion.slug));
  for (const product of products) {
    for (const occasionSlug of product.occasionSlugs) {
      if (!occasionSlugs.has(occasionSlug)) {
        throw new Error(
          `Seed data is invalid; nothing was written: ${product.slug} uses unknown occasion "${occasionSlug}"`,
        );
      }
    }
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set (see .env.example)");
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

  try {
    // `position` is unique, so a reordered seed could collide with rows already stored. Park
    // the seeded rows on negative positions first; the upserts below then set the real ones.
    await prisma.$transaction([
      ...categories.map((category, index) =>
        prisma.category.updateMany({
          where: { slug: category.slug },
          data: { position: -(index + 1) },
        }),
      ),
      ...occasions.map((occasion, index) =>
        prisma.occasion.updateMany({
          where: { slug: occasion.slug },
          data: { position: -(index + 1) },
        }),
      ),
      ...products.map((product, index) =>
        prisma.product.updateMany({
          where: { slug: product.slug },
          data: { position: -(index + 1) },
        }),
      ),
    ]);

    const categoryIds = new Map<string, string>();
    for (const { slug, ...data } of categories) {
      const row = await prisma.category.upsert({
        where: { slug },
        create: { slug, ...data },
        update: data,
      });
      categoryIds.set(slug, row.id);
    }

    const occasionIds = new Map<string, string>();
    for (const { slug, ...data } of occasions) {
      const row = await prisma.occasion.upsert({
        where: { slug },
        create: { slug, ...data },
        update: data,
      });
      occasionIds.set(slug, row.id);
    }

    for (const { slug, categorySlug, images, colors, occasionSlugs, ...fields } of products) {
      const categoryId = categoryIds.get(categorySlug);
      if (!categoryId) {
        throw new Error(`Category ${categorySlug} was not written`);
      }
      const occasionIdsForProduct = occasionSlugs.map((occasionSlug) => {
        const occasionId = occasionIds.get(occasionSlug);
        if (!occasionId) {
          throw new Error(`Occasion ${occasionSlug} was not written`);
        }
        return occasionId;
      });
      const data = { ...fields, categoryId, colors: colors.map(toColorEnum) };
      // One transaction per product: its row, photos and occasion links change together.
      await prisma.$transaction(async (tx) => {
        const row = await tx.product.upsert({
          where: { slug },
          create: { slug, ...data },
          update: data,
        });
        await tx.productImage.deleteMany({ where: { productId: row.id } });
        await tx.productImage.createMany({
          data: images.map((image) => ({ ...image, productId: row.id })),
        });
        await tx.productOccasion.deleteMany({ where: { productId: row.id } });
        await tx.productOccasion.createMany({
          data: occasionIdsForProduct.map((occasionId) => ({ productId: row.id, occasionId })),
        });
      });
    }

    console.log(
      `Seeded ${categories.length} categories, ${occasions.length} occasions and ${products.length} products.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

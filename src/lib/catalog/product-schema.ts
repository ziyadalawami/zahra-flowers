import { z } from "zod";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "./slug";

/**
 * What a complete category and product look like (specs/004-product-catalog data-model.md).
 * The seed validates with these before it writes anything, and `catalog-seed.test.ts` runs
 * them over the seed data, so a product missing a language never reaches the database (FR-031).
 * No `server-only` import: the seed script and unit tests use this file outside Next.js.
 */

export const SCENT_LEVELS = ["NONE", "LIGHT", "MEDIUM", "STRONG"] as const;
export const LIFESPAN_UNITS = ["DAY", "WEEK", "MONTH", "YEAR"] as const;

export const MIN_PRODUCT_IMAGES = 2;
export const MAX_CARE_TIPS = 6;

const slug = z.string().min(3).max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN);

function text(max: number) {
  return z.string().trim().min(1).max(max);
}

export const categorySeedSchema = z.object({
  slug,
  nameEn: text(60),
  nameAr: text(60),
  position: z.int().min(1).max(4),
});

export const productImageSeedSchema = z.object({
  /** 1 is the main photo, 2 the hover photo (FR-034). */
  position: z.int().min(1),
  path: z.string().regex(/^\/images\/products\/[a-z0-9-]+\.jpg$/),
  altEn: text(160),
  altAr: text(160),
});

const careTips = z.array(text(160)).min(1).max(MAX_CARE_TIPS);

export const productSeedSchema = z
  .object({
    slug,
    categorySlug: slug,
    /** Store display order across the whole catalog (FR-007). */
    position: z.int().min(1),
    nameEn: text(80),
    nameAr: text(80),
    descriptionEn: text(2000),
    descriptionAr: text(2000),
    /** Price in the store currency's smallest unit (cents); constitution Principle VIII. */
    priceMinor: z.int().positive(),
    scentLevel: z.enum(SCENT_LEVELS),
    meaningEn: text(300),
    meaningAr: text(300),
    careTipsEn: careTips,
    careTipsAr: careTips,
    lifespanMin: z.int().min(1),
    lifespanMax: z.int().min(1),
    lifespanUnit: z.enum(LIFESPAN_UNITS),
    images: z.array(productImageSeedSchema).min(MIN_PRODUCT_IMAGES),
  })
  .superRefine((product, ctx) => {
    if (product.careTipsEn.length !== product.careTipsAr.length) {
      ctx.addIssue({
        code: "custom",
        path: ["careTipsAr"],
        message: "must have the same number of tips as careTipsEn",
      });
    }
    if (product.lifespanMin > product.lifespanMax) {
      ctx.addIssue({
        code: "custom",
        path: ["lifespanMax"],
        message: "must not be less than lifespanMin",
      });
    }
    product.images.forEach((image, index) => {
      if (image.position !== index + 1) {
        ctx.addIssue({
          code: "custom",
          path: ["images", index, "position"],
          message: "image positions must run 1, 2, 3… with no gaps, in order",
        });
      }
    });
  });

export type CategorySeed = z.infer<typeof categorySeedSchema>;
export type ProductImageSeed = z.infer<typeof productImageSeedSchema>;
export type ProductSeed = z.infer<typeof productSeedSchema>;
export type ScentLevelValue = (typeof SCENT_LEVELS)[number];
export type LifespanUnitValue = (typeof LIFESPAN_UNITS)[number];

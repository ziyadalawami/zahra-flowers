import { z } from "zod";
import {
  CARE_TIP_MAX,
  CATEGORY_NAME_MAX,
  LIFESPAN_MAX_VALUE,
  LIFESPAN_MIN_VALUE,
  MAX_CARE_TIPS,
  MAX_PRODUCT_IMAGES,
  MIN_PRODUCT_IMAGES,
  OCCASION_DESCRIPTION_MAX,
  OCCASION_NAME_MAX,
  PHOTO_ALT_MAX,
  PRODUCT_DESCRIPTION_MAX,
  PRODUCT_MEANING_MAX,
  PRODUCT_NAME_MAX,
  SLUG_MIN_LENGTH,
} from "./catalog-limits";
import { COLOR_KEYS } from "./colors";
import { OCCASION_SLUGS } from "./occasions";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "./slug";

/**
 * What a complete category and product look like (specs/004-product-catalog data-model.md).
 * The seed validates with these before it writes anything, and `catalog-seed.test.ts` runs
 * them over the seed data, so a product missing a language never reaches the database (FR-031).
 * No `server-only` import: the seed script and unit tests use this file outside Next.js.
 */

export const SCENT_LEVELS = ["NONE", "LIGHT", "MEDIUM", "STRONG"] as const;
export const LIFESPAN_UNITS = ["DAY", "WEEK", "MONTH", "YEAR"] as const;

// The limits are shared with the admin panel (specs/008-admin-panel research R15).
export { MAX_CARE_TIPS, MIN_PRODUCT_IMAGES };

const slug = z.string().min(SLUG_MIN_LENGTH).max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN);

function text(max: number) {
  return z.string().trim().min(1).max(max);
}

export const categorySeedSchema = z.object({
  slug,
  nameEn: text(CATEGORY_NAME_MAX),
  nameAr: text(CATEGORY_NAME_MAX),
  position: z.int().min(1).max(4),
});

/** One of the eight occasions (specs/005-shop-discovery data-model.md "Seed data"). */
export const occasionSeedSchema = z.object({
  slug: slug.pipe(z.enum(OCCASION_SLUGS)),
  /** Fixed display order, 1–8 (FR-001). */
  position: z.int().min(1).max(8),
  nameEn: text(OCCASION_NAME_MAX),
  nameAr: text(OCCASION_NAME_MAX),
  /** One or two sentences (FR-002). */
  descriptionEn: text(OCCASION_DESCRIPTION_MAX),
  descriptionAr: text(OCCASION_DESCRIPTION_MAX),
});

/** A non-empty list of distinct values from `values` (005 FR-020, FR-034). */
function distinctList<const T extends readonly [string, ...string[]]>(values: T) {
  return z
    .array(z.enum(values))
    .min(1)
    .refine((items) => new Set(items).size === items.length, { message: "must not repeat a value" });
}

export const productImageSeedSchema = z.object({
  /** 1 is the main photo, 2 the hover photo (FR-034). */
  position: z.int().min(1),
  path: z.string().regex(/^\/images\/products\/[a-z0-9-]+\.jpg$/),
  altEn: text(PHOTO_ALT_MAX),
  altAr: text(PHOTO_ALT_MAX),
});

const careTips = z.array(text(CARE_TIP_MAX)).min(1).max(MAX_CARE_TIPS);

export const productSeedSchema = z
  .object({
    slug,
    categorySlug: slug,
    /** Store display order across the whole catalog (FR-007). */
    position: z.int().min(1),
    nameEn: text(PRODUCT_NAME_MAX),
    nameAr: text(PRODUCT_NAME_MAX),
    descriptionEn: text(PRODUCT_DESCRIPTION_MAX),
    descriptionAr: text(PRODUCT_DESCRIPTION_MAX),
    /** Price in the store currency's smallest unit (cents); constitution Principle VIII. */
    priceMinor: z.int().positive(),
    scentLevel: z.enum(SCENT_LEVELS),
    meaningEn: text(PRODUCT_MEANING_MAX),
    meaningAr: text(PRODUCT_MEANING_MAX),
    careTipsEn: careTips,
    careTipsAr: careTips,
    lifespanMin: z.int().min(LIFESPAN_MIN_VALUE).max(LIFESPAN_MAX_VALUE),
    lifespanMax: z.int().min(LIFESPAN_MIN_VALUE).max(LIFESPAN_MAX_VALUE),
    lifespanUnit: z.enum(LIFESPAN_UNITS),
    images: z.array(productImageSeedSchema).min(MIN_PRODUCT_IMAGES).max(MAX_PRODUCT_IMAGES),
    /** One or more colors for the shop color filter (005 FR-020). */
    colors: distinctList(COLOR_KEYS),
    /** One or more occasions this product suits (005 FR-004, FR-034). */
    occasionSlugs: distinctList(OCCASION_SLUGS),
    /** Shown on the home page when true (005 FR-031). */
    featured: z.boolean(),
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
export type OccasionSeed = z.infer<typeof occasionSeedSchema>;
export type ProductImageSeed = z.infer<typeof productImageSeedSchema>;
export type ProductSeed = z.infer<typeof productSeedSchema>;
export type ScentLevelValue = (typeof SCENT_LEVELS)[number];
export type LifespanUnitValue = (typeof LIFESPAN_UNITS)[number];

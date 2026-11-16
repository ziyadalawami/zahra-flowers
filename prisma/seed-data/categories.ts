import type { CategorySeed } from "../../src/lib/catalog/product-schema";

/** The four fixed categories, in display order (specs/004-product-catalog FR-001, FR-003). */
export const CATEGORY_SEEDS: readonly CategorySeed[] = [
  { position: 1, slug: "bouquets", nameEn: "Bouquets", nameAr: "باقات" },
  { position: 2, slug: "single-flowers", nameEn: "Single flowers", nameAr: "زهور مفردة" },
  { position: 3, slug: "plants", nameEn: "Plants", nameAr: "نباتات" },
  { position: 4, slug: "gift-boxes", nameEn: "Gift boxes", nameAr: "صناديق هدايا" },
];

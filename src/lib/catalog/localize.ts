import type { AppLocale } from "@/i18n/routing";
import { isOccasionSlug, type OccasionSlug } from "./occasions";
import type { LifespanUnitValue, ScentLevelValue } from "./product-schema";
import { ratingSummary, type RatingSummaryView } from "@/lib/reviews/review-rules";
import { isOutOfStock } from "./stock-rules";

/**
 * Turns bilingual database rows into single-language shapes for the page's locale
 * (specs/004-product-catalog research R1). These are the only functions that read `*En`/`*Ar`
 * fields, so a page can never mix languages or fall back to the other one (FR-032).
 *
 * Inputs are structural types, not Prisma types, so this file has no server-only import and
 * the style guide can build sample views without a database.
 */

type BilingualCategory = { slug: string; nameEn: string; nameAr: string };

type BilingualOccasion = {
  slug: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
};

type BilingualImage = {
  path: string;
  altEn: string;
  altAr: string;
  /** The card's hover photo (specs/010-product-extras research R1); absent in detail reads. */
  isHover?: boolean;
};

type BilingualProductCard = {
  slug: string;
  nameEn: string;
  nameAr: string;
  priceMinor: number;
  /** Units left. Only `inStock` reaches the view (specs/011-product-inventory FR-009). */
  stock: number;
  /** Published review count and star total (specs/017-product-reviews research R2). */
  ratingCount: number;
  ratingSum: number;
  images: readonly BilingualImage[];
};

type BilingualFlowerInfo = {
  scentLevel: ScentLevelValue;
  meaningEn: string;
  meaningAr: string;
  careTipsEn: readonly string[];
  careTipsAr: readonly string[];
  lifespanMin: number;
  lifespanMax: number;
  lifespanUnit: LifespanUnitValue;
};

type BilingualProductDetail = BilingualProductCard &
  BilingualFlowerInfo & {
    id: string;
    descriptionEn: string;
    descriptionAr: string;
    category: BilingualCategory;
  };

export type CategoryView = { slug: string; name: string };

/** An occasion in one language (specs/005-shop-discovery data-model.md). */
export type OccasionView = { slug: OccasionSlug; name: string; description: string };

export type ImageView = { path: string; alt: string };

export type ProductCardView = {
  slug: string;
  name: string;
  priceMinor: number;
  /** The first photo by position (specs/010-product-extras clarification Q3). */
  mainImage: ImageView;
  /** The photo flagged `isHover`; `null` if none is, and the card then never switches. */
  hoverImage: ImageView | null;
  /** False when the product is out of stock (specs/011-product-inventory FR-006, FR-009). */
  inStock: boolean;
  /** Published reviews only; null when there are none (specs/017-product-reviews FR-019). */
  rating: RatingSummaryView | null;
};

export type FlowerInfoView = {
  scentLevel: ScentLevelValue;
  meaning: string;
  careTips: string[];
  lifespan: { min: number; max: number; unit: LifespanUnitValue };
};

export type ProductDetailView = {
  id: string;
  slug: string;
  name: string;
  /** One entry per paragraph. */
  description: string[];
  priceMinor: number;
  /** False when the product is out of stock (specs/011-product-inventory FR-006, FR-009). */
  inStock: boolean;
  category: CategoryView;
  images: ImageView[];
  flowerInfo: FlowerInfoView;
  /** Published reviews only; null when there are none (specs/017-product-reviews FR-020). */
  rating: RatingSummaryView | null;
};

function pick<T>(locale: AppLocale, en: T, ar: T): T {
  return locale === "ar" ? ar : en;
}

/**
 * A bare bilingual name in the page's language: the admin dashboard's top products (current or
 * sold name) and stock alerts (specs/022-admin-dashboard research R5).
 */
export function localizeName(item: { nameEn: string; nameAr: string }, locale: AppLocale): string {
  return pick(locale, item.nameEn, item.nameAr);
}

function localizeImage(image: BilingualImage, locale: AppLocale): ImageView {
  return { path: image.path, alt: pick(locale, image.altEn, image.altAr) };
}

/** Paragraphs are separated by a blank line in the stored text. */
export function splitParagraphs(text: string): string[] {
  return text
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph.length > 0);
}

export function localizeCategory(category: BilingualCategory, locale: AppLocale): CategoryView {
  return { slug: category.slug, name: pick(locale, category.nameEn, category.nameAr) };
}

export function localizeOccasion(occasion: BilingualOccasion, locale: AppLocale): OccasionView {
  if (!isOccasionSlug(occasion.slug)) {
    throw new Error(`Unknown occasion slug ${occasion.slug}`);
  }
  return {
    slug: occasion.slug,
    name: pick(locale, occasion.nameEn, occasion.nameAr),
    description: pick(locale, occasion.descriptionEn, occasion.descriptionAr),
  };
}

export function localizeProductCard(
  product: BilingualProductCard,
  locale: AppLocale,
): ProductCardView {
  // Images arrive in position order: the first is the main photo. The hover photo is the one
  // flagged `isHover`, wherever it sits (specs/010-product-extras research R1).
  const [main] = product.images;
  const hover = product.images.find((image) => image.isHover === true);
  if (!main) {
    throw new Error(`Product ${product.slug} has no photos`);
  }
  return {
    slug: product.slug,
    name: pick(locale, product.nameEn, product.nameAr),
    priceMinor: product.priceMinor,
    mainImage: localizeImage(main, locale),
    hoverImage: hover ? localizeImage(hover, locale) : null,
    inStock: !isOutOfStock(product.stock),
    rating: ratingSummary(product.ratingSum, product.ratingCount),
  };
}

/** One saved product on the wishlist page (specs/016-wishlist data-model.md). */
export type WishlistItemView = {
  slug: string;
  name: string;
  priceMinor: number;
  /** Never the count (specs/011-product-inventory FR-009). */
  inStock: boolean;
  /** The main photo; null only if a product somehow has none. */
  mainImage: ImageView | null;
  /** Published reviews only (specs/017-product-reviews FR-019). */
  rating: RatingSummaryView | null;
};

type BilingualWishlistProduct = {
  slug: string;
  nameEn: string;
  nameAr: string;
  priceMinor: number;
  stock: number;
  ratingCount: number;
  ratingSum: number;
  /** The main photo only (position 1). */
  images: readonly BilingualImage[];
};

export function localizeWishlistItem(product: BilingualWishlistProduct, locale: AppLocale): WishlistItemView {
  const [main] = product.images;
  return {
    slug: product.slug,
    name: pick(locale, product.nameEn, product.nameAr),
    priceMinor: product.priceMinor,
    inStock: !isOutOfStock(product.stock),
    mainImage: main ? localizeImage(main, locale) : null,
    rating: ratingSummary(product.ratingSum, product.ratingCount),
  };
}

export function localizeFlowerInfo(product: BilingualFlowerInfo, locale: AppLocale): FlowerInfoView {
  return {
    scentLevel: product.scentLevel,
    meaning: pick(locale, product.meaningEn, product.meaningAr),
    careTips: [...pick(locale, product.careTipsEn, product.careTipsAr)],
    lifespan: {
      min: product.lifespanMin,
      max: product.lifespanMax,
      unit: product.lifespanUnit,
    },
  };
}

export function localizeProductDetail(
  product: BilingualProductDetail,
  locale: AppLocale,
): ProductDetailView {
  return {
    id: product.id,
    slug: product.slug,
    name: pick(locale, product.nameEn, product.nameAr),
    description: splitParagraphs(pick(locale, product.descriptionEn, product.descriptionAr)),
    priceMinor: product.priceMinor,
    inStock: !isOutOfStock(product.stock),
    category: localizeCategory(product.category, locale),
    images: product.images.map((image) => localizeImage(image, locale)),
    flowerInfo: localizeFlowerInfo(product, locale),
    rating: ratingSummary(product.ratingSum, product.ratingCount),
  };
}

/** A plain-text summary for meta descriptions: at most `max` characters, cut at a word. */
export function summarize(paragraphs: readonly string[], max = 160): string {
  const text = paragraphs.join(" ").replace(/\s+/g, " ").trim();
  if (text.length <= max) {
    return text;
  }
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:،؛]+$/u, "")}…`;
}

/** A product in one language, for review pages and "Ready to review" (specs/017-product-reviews). */
export type ReviewProductView = {
  id: string;
  slug: string;
  name: string;
  /** The main photo, or null if the product has none. */
  image: ImageView | null;
};

export type BilingualReviewProduct = {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  /** The main photo only (position 1). */
  images: BilingualImage[];
};

export function localizeReviewProduct(product: BilingualReviewProduct, locale: AppLocale): ReviewProductView {
  const [main] = product.images;
  return {
    id: product.id,
    slug: product.slug,
    name: pick(locale, product.nameEn, product.nameAr),
    image: main ? localizeImage(main, locale) : null,
  };
}

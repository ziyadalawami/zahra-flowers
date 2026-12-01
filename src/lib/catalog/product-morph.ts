/**
 * The product photo morph (design-motion 2026-11-29, "morph"; CSS in globals.css, "Product photo
 * morph"): opening a product from its card carries the card's photo into the product page's first
 * photo, and the page's link back to its category carries it home again.
 *
 * Only navigations tagged with `PRODUCT_MORPH_TYPES` morph. A product can sit in two shop lists
 * (all products and its category), so an untagged pair would also glide between tabs; browser
 * Back carries no type, so it stays instant.
 */
export const PRODUCT_MORPH_TYPES = ["product-morph"];

/** `share` for both ends: the morph class for tagged navigations, nothing otherwise. */
export const PRODUCT_MORPH_SHARE = { "product-morph": "product-morph", default: "none" };

/** How wide the product page's photos are: the gallery uses it, and so does the warm-up on press. */
export const PRODUCT_PHOTO_SIZES = "(min-width: 1024px) 42rem, 100vw";

/** The shared name of one product's photo. */
export function productMorphName(slug: string): string {
  return `product-photo-${slug}`;
}

import { describe, expect, it } from "vitest";
import { localizeProductCard } from "../../src/lib/catalog/localize";

// specs/010-product-extras research R1: main = first photo, hover = the flagged photo.

const photo = (n: number, isHover = false) => ({
  path: `/images/products/p-${n}.jpg`,
  altEn: `Photo ${n}`,
  altAr: `صورة ${n}`,
  isHover,
});

const product = (images: ReturnType<typeof photo>[]) => ({
  slug: "p",
  nameEn: "Peony",
  nameAr: "فاوانيا",
  priceMinor: 4500,
  images,
});

describe("localizeProductCard photos", () => {
  it("takes the hover photo from the flag, even at position 3", () => {
    const card = localizeProductCard(product([photo(1), photo(2), photo(3, true)]), "en");
    expect(card.mainImage.path).toBe("/images/products/p-1.jpg");
    expect(card.hoverImage?.path).toBe("/images/products/p-3.jpg");
  });

  it("has no hover photo when none is flagged", () => {
    const card = localizeProductCard(product([photo(1), photo(2)]), "ar");
    expect(card.mainImage.alt).toBe("صورة 1");
    expect(card.hoverImage).toBeNull();
  });

  it("always uses the first photo as the main photo", () => {
    const card = localizeProductCard(product([photo(1), photo(2, true)]), "en");
    expect(card.mainImage.path).toBe("/images/products/p-1.jpg");
    expect(card.hoverImage?.path).toBe("/images/products/p-2.jpg");
  });
});

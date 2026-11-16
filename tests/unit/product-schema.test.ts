import { describe, expect, it } from "vitest";
import { productSeedSchema, type ProductSeed } from "@/lib/catalog/product-schema";
import { isValidSlug } from "@/lib/catalog/slug";

// specs/004-product-catalog data-model.md "Validation"; FR-022, FR-025, FR-028, FR-031, FR-034.

function validProduct(): ProductSeed {
  return {
    slug: "peony-cloud",
    categorySlug: "bouquets",
    position: 1,
    nameEn: "Peony Cloud",
    nameAr: "سحابة الفاونيا",
    descriptionEn: "Soft pink peonies.\n\nTied by hand.",
    descriptionAr: "فاونيا وردية ناعمة.\n\nمربوطة باليد.",
    priceMinor: 6500,
    scentLevel: "MEDIUM",
    meaningEn: "Happiness and good fortune.",
    meaningAr: "السعادة والحظ الطيب.",
    careTipsEn: ["Trim the stems.", "Change the water every two days."],
    careTipsAr: ["قص السيقان.", "غيّر الماء كل يومين."],
    lifespanMin: 5,
    lifespanMax: 7,
    lifespanUnit: "DAY",
    images: [
      { position: 1, path: "/images/products/peony-cloud-1.jpg", altEn: "Pink peonies", altAr: "فاونيا وردية" },
      { position: 2, path: "/images/products/peony-cloud-2.jpg", altEn: "Peony close-up", altAr: "فاونيا عن قرب" },
    ],
    colors: ["pink"],
    occasionSlugs: ["anniversary"],
    featured: false,
  };
}

function expectInvalid(change: (product: ProductSeed) => void) {
  const product = validProduct();
  change(product);
  expect(productSeedSchema.safeParse(product).success).toBe(false);
}

describe("productSeedSchema", () => {
  it("accepts a complete product", () => {
    expect(productSeedSchema.safeParse(validProduct()).success).toBe(true);
  });

  it("accepts a single duration (min equals max)", () => {
    const product = { ...validProduct(), lifespanMin: 2, lifespanMax: 2 };
    expect(productSeedSchema.safeParse(product).success).toBe(true);
  });

  it.each([
    "nameEn",
    "nameAr",
    "descriptionEn",
    "descriptionAr",
    "meaningEn",
    "meaningAr",
  ] as const)("rejects a blank %s (both languages are required)", (field) => {
    expectInvalid((product) => {
      product[field] = "   ";
    });
  });

  it.each(["nameAr", "descriptionAr", "meaningAr", "careTipsAr", "scentLevel"] as const)(
    "rejects a missing %s",
    (field) => {
      const product: Partial<ProductSeed> = validProduct();
      delete product[field];
      expect(productSeedSchema.safeParse(product).success).toBe(false);
    },
  );

  it.each([0, -100, 19.99])("rejects price %d (must be a positive integer of cents)", (price) => {
    expectInvalid((product) => {
      product.priceMinor = price;
    });
  });

  it("rejects a product with only one photo", () => {
    expectInvalid((product) => {
      product.images = product.images.slice(0, 1);
    });
  });

  it("rejects photo positions with a gap", () => {
    expectInvalid((product) => {
      product.images[1].position = 3;
    });
  });

  it("rejects a photo without Arabic alt text", () => {
    expectInvalid((product) => {
      product.images[0].altAr = "";
    });
  });

  it("rejects a photo path outside /images/products/", () => {
    expectInvalid((product) => {
      product.images[0].path = "/photos/peony.jpg";
    });
  });

  it("rejects zero care tips and more than six", () => {
    expectInvalid((product) => {
      product.careTipsEn = [];
      product.careTipsAr = [];
    });
    expectInvalid((product) => {
      product.careTipsEn = Array.from({ length: 7 }, () => "Tip.");
      product.careTipsAr = Array.from({ length: 7 }, () => "نصيحة.");
    });
  });

  it("rejects different numbers of tips in the two languages", () => {
    expectInvalid((product) => {
      product.careTipsAr = product.careTipsAr.slice(0, 1);
    });
  });

  it("rejects a lifespan whose minimum is above its maximum", () => {
    expectInvalid((product) => {
      product.lifespanMin = 8;
    });
  });

  it.each(["Peony Cloud", "peony_cloud", "-peony", "ab", "فاونيا"])("rejects slug %s", (slug) => {
    expectInvalid((product) => {
      product.slug = slug;
    });
  });
});

describe("isValidSlug", () => {
  it.each(["bouquets", "single-flowers", "peony-cloud-2"])("accepts %s", (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });

  it.each(["", "Bad_Slug", "a--b", "trailing-", "has space", "../etc", "x".repeat(81)])(
    "rejects %s",
    (slug) => {
      expect(isValidSlug(slug)).toBe(false);
    },
  );

  // specs/005-shop-discovery FR-020, FR-034.
  it("needs at least one known color and occasion, with no repeats", () => {
    expectInvalid((product) => {
      product.colors = [];
    });
    expectInvalid((product) => {
      product.occasionSlugs = [];
    });
    expectInvalid((product) => {
      product.colors = ["pink", "pink"];
    });
    expectInvalid((product) => {
      (product.colors as string[]).push("teal");
    });
    expectInvalid((product) => {
      (product.occasionSlugs as string[]).push("birthday");
    });
  });
});

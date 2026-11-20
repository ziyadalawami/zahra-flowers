import { describe, expect, it } from "vitest";
import {
  productFieldErrors,
  productInputSchema,
  readProductForm,
  type ProductFormInput,
} from "@/lib/admin/product-input";
import { slugify } from "@/lib/admin/slugify";

// specs/008-admin-panel FR-008, FR-009, FR-017, data-model.md "productInputSchema"
// (FR-028: product input validation, price conversion and the care-tips rule are tested).

const schema = productInputSchema(2);

function valid(overrides: Partial<ProductFormInput> = {}): ProductFormInput {
  return {
    nameEn: "Peony Cloud",
    nameAr: "غيمة الفاوانيا",
    descriptionEn: "Soft pink peonies.",
    descriptionAr: "فاوانيا وردية ناعمة.",
    slug: "peony-cloud",
    price: "45",
    categoryId: "category-1",
    occasionIds: ["occasion-1"],
    colors: ["pink"],
    featured: false,
    scentLevel: "LIGHT",
    meaningEn: "Romance",
    meaningAr: "الرومانسية",
    careTipsEn: ["Trim the stems"],
    careTipsAr: ["قص السيقان"],
    lifespanMin: "5",
    lifespanMax: "7",
    lifespanUnit: "DAY",
    photos: [
      { imageId: "image-1", altEn: "Main", altAr: "رئيسية" },
      { fileId: "file-1", altEn: "Detail", altAr: "تفاصيل" },
    ],
    stock: "20",
    ...overrides,
  };
}

/** The input without the starting stock, as the edit form sends it. */
function withoutStock(input: ProductFormInput): ProductFormInput {
  const copy = { ...input };
  delete copy.stock;
  return copy;
}

function errorsFor(input: ProductFormInput): Record<string, string> {
  const result = schema.safeParse(input);
  return result.success ? {} : productFieldErrors(result.error);
}

describe("productInputSchema", () => {
  it("accepts a complete product and converts the price and numbers", () => {
    const result = schema.parse(valid({ price: "٤٥٫٥٠", lifespanMin: "٣", lifespanMax: "۷" }));
    expect(result.priceMinor).toBe(4550);
    expect(result.lifespanMin).toBe(3);
    expect(result.lifespanMax).toBe(7);
    expect(result.photos).toEqual([
      { imageId: "image-1", altEn: "Main", altAr: "رئيسية", isHover: false },
      { fileId: "file-1", altEn: "Detail", altAr: "تفاصيل", isHover: true },
    ]);
  });

  it("trims text and treats text that is empty after trimming as missing", () => {
    expect(schema.parse(valid({ nameEn: "  Peony  " })).nameEn).toBe("Peony");
    expect(errorsFor(valid({ nameAr: "   " }))).toMatchObject({ nameAr: "required" });
    expect(errorsFor(valid({ meaningEn: "" }))).toMatchObject({ meaningEn: "required" });
  });

  it("enforces each length limit at the limit and one past it", () => {
    const limits: [keyof ProductFormInput, number][] = [
      ["nameEn", 100],
      ["nameAr", 100],
      ["descriptionEn", 2000],
      ["descriptionAr", 2000],
      ["meaningEn", 300],
      ["meaningAr", 300],
    ];
    for (const [field, max] of limits) {
      expect(errorsFor(valid({ [field]: "a".repeat(max) }))[field], field).toBeUndefined();
      expect(errorsFor(valid({ [field]: "a".repeat(max + 1) }))[field], field).toBe("tooLong");
    }
    expect(errorsFor(valid({ careTipsEn: ["a".repeat(201)] }))["careTipsEn"]).toBe("tooLong");
    expect(
      errorsFor(valid({ photos: [{ imageId: "i", altEn: "a".repeat(151), altAr: "ب" }, { fileId: "f", altEn: "a", altAr: "ب" }] }))[
        "photos.0.altEn"
      ],
    ).toBe("tooLong");
  });

  it("normalizes description line endings to \\n", () => {
    expect(schema.parse(valid({ descriptionEn: "One.\r\n\r\nTwo." })).descriptionEn).toBe("One.\n\nTwo.");
  });

  it("applies the care-tips rule: empty tips dropped, 1–6, same count in both languages", () => {
    expect(schema.parse(valid({ careTipsEn: ["A", " ", "B"], careTipsAr: ["أ", "ب", ""] })).careTipsEn).toEqual(["A", "B"]);
    expect(errorsFor(valid({ careTipsEn: ["", " "], careTipsAr: [""] }))).toMatchObject({ careTipsEn: "careTipsRequired" });
    expect(errorsFor(valid({ careTipsEn: ["A", "B", "C"], careTipsAr: ["أ", "ب"] }))).toMatchObject({
      careTipsAr: "careTipsCount",
    });
    const seven = Array.from({ length: 7 }, (_, index) => `Tip ${index}`);
    expect(errorsFor(valid({ careTipsEn: seven, careTipsAr: seven }))).toMatchObject({ careTipsEn: "careTipsTooMany" });
  });

  it("reports cross-field errors together with field errors (FR-009)", () => {
    expect(
      errorsFor(valid({ nameAr: "", careTipsEn: ["A", "B"], careTipsAr: ["أ"], lifespanMin: "7", lifespanMax: "3" })),
    ).toMatchObject({ nameAr: "required", careTipsAr: "careTipsCount", lifespanMax: "lifespanOrder" });
  });

  it("checks the lifespan numbers and their order", () => {
    expect(errorsFor(valid({ lifespanMin: "7", lifespanMax: "3" }))).toMatchObject({ lifespanMax: "lifespanOrder" });
    expect(errorsFor(valid({ lifespanMin: "0" }))).toMatchObject({ lifespanMin: "lifespanRange" });
    expect(errorsFor(valid({ lifespanMax: "1000" }))).toMatchObject({ lifespanMax: "lifespanRange" });
    expect(errorsFor(valid({ lifespanMin: "2.5" }))).toMatchObject({ lifespanMin: "lifespanFormat" });
    expect(errorsFor(valid({ lifespanMin: "" }))).toMatchObject({ lifespanMin: "lifespanFormat" });
    expect(errorsFor(valid({ lifespanUnit: "HOUR" }))).toHaveProperty("lifespanUnit");
  });

  it("requires 1–8 distinct known colors and allows 0–8 distinct occasions", () => {
    expect(errorsFor(valid({ colors: [] }))).toMatchObject({ colors: "colorsRequired" });
    expect(errorsFor(valid({ colors: ["pink", "pink"] }))).toHaveProperty("colors");
    expect(errorsFor(valid({ colors: ["teal"] }))).toHaveProperty("colors");
    expect(schema.parse(valid({ occasionIds: [] })).occasionIds).toEqual([]);
    expect(errorsFor(valid({ occasionIds: ["a", "a"] }))).toHaveProperty("occasionIds");
  });

  it("requires a category and a scent level", () => {
    expect(errorsFor(valid({ categoryId: "" }))).toMatchObject({ categoryId: "categoryRequired" });
    expect(errorsFor(valid({ scentLevel: "LOUD" }))).toHaveProperty("scentLevel");
  });

  it("needs 2–8 photos after removals, each with one source and both text alternatives", () => {
    const photo = (n: number) => ({ fileId: `file-${n}`, altEn: `Photo ${n}`, altAr: `صورة ${n}` });
    expect(errorsFor(valid({ photos: [photo(1)] }))).toMatchObject({ photos: "photoCount" });
    expect(errorsFor(valid({ photos: Array.from({ length: 9 }, (_, n) => photo(n)) }))).toMatchObject({ photos: "photoCount" });
    expect(errorsFor(valid({ photos: [photo(1), { ...photo(2), remove: true }] }))).toMatchObject({ photos: "photoCount" });
    expect(errorsFor(valid({ photos: [photo(1), { ...photo(2), altAr: " " }] }))).toMatchObject({
      "photos.1.altAr": "photoAltRequired",
    });
    expect(errorsFor(valid({ photos: [photo(1), { altEn: "x", altAr: "س" }] }))).toHaveProperty("photos");
    expect(errorsFor(valid({ photos: [photo(1), { ...photo(2), imageId: "image-2" }] }))).toHaveProperty("photos");
  });

  it("orders photos by their position numbers when given, keeping list order for ties", () => {
    const photos = [
      { fileId: "a", altEn: "A", altAr: "أ", position: "3" },
      { fileId: "b", altEn: "B", altAr: "ب", position: "1" },
      { fileId: "c", altEn: "C", altAr: "ج", position: "3" },
    ];
    expect(schema.parse(valid({ photos })).photos.map((photo) => photo.fileId)).toEqual(["b", "a", "c"]);
  });

  describe("main and hover photos (specs/010-product-extras FR-021 to FR-026)", () => {
    const photos = ["a", "b", "c", "d"].map((id) => ({ fileId: id, altEn: id, altAr: id }));
    const order = (input: ProductFormInput) => schema.parse(input).photos.map((photo) => photo.fileId);
    const hover = (input: ProductFormInput) =>
      schema.parse(input).photos.flatMap((photo) => (photo.isHover ? [photo.fileId] : []));

    it("moves the main to the front and marks the chosen hover, in Latin or Arabic-Indic digits", () => {
      expect(order(valid({ photos, mainPhoto: "2", hoverPhoto: "3" }))).toEqual(["c", "a", "b", "d"]);
      expect(hover(valid({ photos, mainPhoto: "2", hoverPhoto: "3" }))).toEqual(["d"]);
      expect(order(valid({ photos, mainPhoto: "٢", hoverPhoto: "٣" }))).toEqual(["c", "a", "b", "d"]);
      expect(hover(valid({ photos, mainPhoto: "۲", hoverPhoto: "۳" }))).toEqual(["d"]);
    });

    it("treats invalid choices as missing, without a field error", () => {
      for (const bad of ["x", "-1", "99", ""]) {
        expect(errorsFor(valid({ photos, mainPhoto: bad, hoverPhoto: bad }))).toEqual({});
        expect(order(valid({ photos, mainPhoto: bad, hoverPhoto: bad }))).toEqual(["a", "b", "c", "d"]);
        expect(hover(valid({ photos, mainPhoto: bad, hoverPhoto: bad }))).toEqual(["b"]);
      }
    });

    it("always marks exactly one photo after the first as the hover", () => {
      for (const main of [undefined, "0", "1", "3"]) {
        for (const chosen of [undefined, "0", "1", "3"]) {
          const result = schema.parse(valid({ photos, mainPhoto: main, hoverPhoto: chosen })).photos;
          expect(result.filter((photo) => photo.isHover)).toHaveLength(1);
          expect(result[0].isHover).toBe(false);
        }
      }
    });

    it("finds the chosen rows after removals and typed positions", () => {
      const typed = [
        { fileId: "a", altEn: "A", altAr: "أ", position: "2" },
        { fileId: "b", altEn: "B", altAr: "ب", remove: true },
        { fileId: "c", altEn: "C", altAr: "ج", position: "1" },
        { fileId: "d", altEn: "D", altAr: "د", position: "3" },
      ];
      // Typed order c, a, d; the main (row 3, "d") moves to the front; the hover is row 0 ("a").
      expect(order(valid({ photos: typed, mainPhoto: "3", hoverPhoto: "0" }))).toEqual(["d", "c", "a"]);
      expect(hover(valid({ photos: typed, mainPhoto: "3", hoverPhoto: "0" }))).toEqual(["a"]);
      // The removed row can't be the hover: the photo after the main takes over.
      expect(hover(valid({ photos: typed, hoverPhoto: "1" }))).toEqual(["a"]);
    });

    it("keeps the photo count and text errors unchanged", () => {
      expect(errorsFor(valid({ photos: [photos[0]], mainPhoto: "0" }))).toMatchObject({ photos: "photoCount" });
      expect(errorsFor(valid({ photos: [photos[0], { ...photos[1], altEn: "" }], hoverPhoto: "1" }))).toMatchObject({
        "photos.1.altEn": "photoAltRequired",
      });
    });
  });

  it("checks the slug and derives it from the English name when empty", () => {
    expect(schema.parse(valid({ slug: "" })).slug).toBe("peony-cloud");
    expect(errorsFor(valid({ slug: "Peony Cloud" }))).toMatchObject({ slug: "slugFormat" });
    expect(errorsFor(valid({ slug: "ab" }))).toMatchObject({ slug: "slugFormat" });
    expect(errorsFor(valid({ slug: "a".repeat(81) }))).toMatchObject({ slug: "slugFormat" });
    expect(errorsFor(valid({ slug: "", nameEn: "وردة" }))).toMatchObject({ slug: "slugFromName" });
  });

  it("maps every price problem to its own message", () => {
    expect(errorsFor(valid({ price: "abc" }))).toMatchObject({ price: "priceFormat" });
    expect(errorsFor(valid({ price: "4.555" }))).toMatchObject({ price: "priceTooManyDecimals" });
    expect(errorsFor(valid({ price: "0" }))).toMatchObject({ price: "priceZero" });
    expect(errorsFor(valid({ price: "100001" }))).toMatchObject({ price: "priceTooLarge" });
    expect(errorsFor(valid({ price: "" }))).toMatchObject({ price: "required" });
  });

  it("refuses religious occasions and birthdays in any text (FR-017)", () => {
    expect(errorsFor(valid({ nameEn: "Christmas Roses" }))).toMatchObject({ nameEn: "religiousOccasion" });
    expect(errorsFor(valid({ descriptionAr: "باقة مثالية لعيد الميلاد" }))).toMatchObject({
      descriptionAr: "religiousOccasion",
    });
    expect(errorsFor(valid({ careTipsEn: ["Perfect for Easter"] }))).toMatchObject({ careTipsEn: "religiousOccasion" });
    expect(
      errorsFor(valid({ photos: [{ imageId: "i", altEn: "Birthday flowers", altAr: "ورد" }, { fileId: "f", altEn: "a", altAr: "ب" }] })),
    ).toMatchObject({ "photos.0.altEn": "religiousOccasion" });
  });

  it("reads the version only as a positive integer", () => {
    expect(schema.parse(valid({ version: "3" })).version).toBe(3);
    expect(errorsFor(valid({ version: "0" }))).toHaveProperty("version");
  });

  // specs/011-product-inventory FR-002, research R8, data-model.md §3.
  describe("starting stock (new products)", () => {
    it("takes a whole number from 0 to 9999, in Latin or Arabic-Indic digits", () => {
      expect(schema.parse(valid({ stock: "0" })).stock).toBe(0);
      expect(schema.parse(valid({ stock: " 12 " })).stock).toBe(12);
      expect(schema.parse(valid({ stock: "9999" })).stock).toBe(9999);
      expect(schema.parse(valid({ stock: "١٢" })).stock).toBe(12);
      expect(schema.parse(valid({ stock: "۷" })).stock).toBe(7);
    });

    it("is required and refuses anything else", () => {
      for (const stock of ["", "-1", "10000", "2.5", "abc", "+3"]) {
        expect(errorsFor(valid({ stock })), stock).toMatchObject({ stock: "stockInvalid" });
      }
      expect(errorsFor(withoutStock(valid()))).toMatchObject({ stock: "stockInvalid" });
    });

    it("has no stock change on a new product", () => {
      expect(schema.parse(valid({ stock: "4" })).stockChange).toBe(0);
    });
  });

  describe("stock change (edits)", () => {
    const edit = (stockChange?: string) => {
      const rest = withoutStock(valid({ version: "3" }));
      return stockChange === undefined ? rest : { ...rest, stockChange };
    };

    it("is optional; empty, missing or zero means no change", () => {
      expect(schema.parse(edit()).stockChange).toBe(0);
      expect(schema.parse(edit("")).stockChange).toBe(0);
      expect(schema.parse(edit("  ")).stockChange).toBe(0);
      expect(schema.parse(edit("0")).stockChange).toBe(0);
      expect(schema.parse(edit("+٠")).stockChange).toBe(0);
      expect(schema.parse(edit()).stock).toBeUndefined();
    });

    it("takes a signed whole number of up to four digits", () => {
      expect(schema.parse(edit("+12")).stockChange).toBe(12);
      expect(schema.parse(edit("12")).stockChange).toBe(12);
      expect(schema.parse(edit("-3")).stockChange).toBe(-3);
      expect(schema.parse(edit("−3")).stockChange).toBe(-3);
      expect(schema.parse(edit("٣")).stockChange).toBe(3);
      expect(schema.parse(edit("-9999")).stockChange).toBe(-9999);
    });

    it("refuses decimals, double signs, more than four digits and letters", () => {
      for (const change of ["2.5", "--3", "+-3", "+12345", "abc", "3-"]) {
        expect(errorsFor(edit(change)), change).toMatchObject({ stockChange: "stockChangeInvalid" });
      }
    });

    it("ignores a starting stock sent with an edit", () => {
      expect(schema.parse({ ...edit("+1"), stock: "500" }).stock).toBeUndefined();
    });
  });
});

describe("readProductForm", () => {
  it("reads indexed and repeated fields from FormData", () => {
    const form = new FormData();
    form.set("nameEn", "Peony");
    form.append("colors", "pink");
    form.append("colors", "white");
    form.append("occasionIds", "o1");
    form.set("featured", "on");
    form.set("careTipsEn[1]", "Second");
    form.set("careTipsEn[0]", "First");
    form.set("photos[1].fileId", "f2");
    form.set("photos[1].altEn", "Two");
    form.set("photos[0].imageId", "i1");
    form.set("photos[0].remove", "on");
    form.set("mainPhoto", "1");
    form.set("stockChange", "+5");
    const input = readProductForm(form);
    expect(input.stockChange).toBe("+5");
    expect(input).not.toHaveProperty("stock");
    expect(input.mainPhoto).toBe("1");
    expect(input).not.toHaveProperty("hoverPhoto");
    expect(input.colors).toEqual(["pink", "white"]);
    expect(input.occasionIds).toEqual(["o1"]);
    expect(input.featured).toBe(true);
    expect(input.careTipsEn).toEqual(["First", "Second"]);
    expect(input.photos).toEqual([
      { imageId: "i1", altEn: "", altAr: "", remove: true },
      { fileId: "f2", altEn: "Two", altAr: "" },
    ]);
  });
});

describe("slugify", () => {
  it("makes a Latin kebab-case slug", () => {
    expect(slugify("Rosé Garden 2")).toBe("rose-garden-2");
    expect(slugify("  Peony -- Cloud!  ")).toBe("peony-cloud");
    expect(slugify("وردة")).toBe("");
    expect(slugify("A".repeat(90)).length).toBe(80);
  });
});

import { formatMinorForInput } from "@/lib/money";
import type { ProductFormInput } from "./product-input";
import type { AdminProductForm } from "./product-store";

/**
 * The product form's starting values (specs/008-admin-panel data-model.md "AdminProductForm").
 * Pure: the price is written back with plain digits so saving it unchanged gives the same
 * amount (research R9).
 */
export function productFormValues(product: AdminProductForm, fractionDigits: number): ProductFormInput {
  return {
    nameEn: product.nameEn,
    nameAr: product.nameAr,
    descriptionEn: product.descriptionEn,
    descriptionAr: product.descriptionAr,
    slug: product.slug,
    price: formatMinorForInput(product.priceMinor, fractionDigits),
    categoryId: product.categoryId,
    occasionIds: product.occasionIds,
    colors: product.colors,
    featured: product.featured,
    scentLevel: product.scentLevel,
    meaningEn: product.meaningEn,
    meaningAr: product.meaningAr,
    careTipsEn: product.careTipsEn,
    careTipsAr: product.careTipsAr,
    lifespanMin: String(product.lifespanMin),
    lifespanMax: String(product.lifespanMax),
    lifespanUnit: product.lifespanUnit,
    photos: product.photos.map((photo) => ({
      imageId: photo.imageId,
      altEn: photo.altEn,
      altAr: photo.altAr,
      isHover: photo.isHover,
    })),
    version: String(product.version),
  };
}

/** An empty form for a new product. */
export const EMPTY_PRODUCT_FORM: ProductFormInput = {
  nameEn: "",
  nameAr: "",
  descriptionEn: "",
  descriptionAr: "",
  slug: "",
  price: "",
  categoryId: "",
  occasionIds: [],
  colors: [],
  featured: false,
  scentLevel: "NONE",
  meaningEn: "",
  meaningAr: "",
  careTipsEn: [],
  careTipsAr: [],
  lifespanMin: "",
  lifespanMax: "",
  lifespanUnit: "DAY",
  photos: [],
  stock: "",
};

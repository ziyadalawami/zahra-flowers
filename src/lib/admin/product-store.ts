import "server-only";
import type { AppLocale } from "@/i18n/routing";
import { isUniqueConstraintError } from "@/lib/auth/error-mapping";
import type { ColorKey } from "@/lib/catalog/colors";
import { prisma } from "@/lib/db";
import { photoFilePath } from "./photo-store";
import type { ProductInput } from "./product-input";

/**
 * Products as the admin panel reads and writes them (specs/008-admin-panel FR-007–FR-015,
 * research R9, R10). The panel edits both languages, so unlike the storefront (which reads
 * `*En`/`*Ar` only through `src/lib/catalog/localize.ts`) these rows carry both. Call only after
 * `requireAdmin` or `authorizeAdminAction`.
 */

function inLocale(locale: AppLocale, en: string, ar: string): string {
  return locale === "ar" ? ar : en;
}

export type AdminProductRow = {
  id: string;
  slug: string;
  name: string;
  nameEn: string;
  nameAr: string;
  categoryName: string;
  categorySlug: string;
  priceMinor: number;
  featured: boolean;
  position: number;
  mainImage: { path: string; alt: string } | null;
};

/** Every product in store order (FR-007). */
export async function listAdminProducts(locale: AppLocale): Promise<AdminProductRow[]> {
  const rows = await prisma.product.findMany({
    orderBy: { position: "asc" },
    select: {
      id: true,
      slug: true,
      nameEn: true,
      nameAr: true,
      priceMinor: true,
      featured: true,
      position: true,
      category: { select: { slug: true, nameEn: true, nameAr: true } },
      images: { orderBy: { position: "asc" }, take: 1, select: { path: true, altEn: true, altAr: true } },
    },
  });
  return rows.map((row) => {
    const image = row.images[0];
    return {
      id: row.id,
      slug: row.slug,
      name: inLocale(locale, row.nameEn, row.nameAr),
      nameEn: row.nameEn,
      nameAr: row.nameAr,
      categoryName: inLocale(locale, row.category.nameEn, row.category.nameAr),
      categorySlug: row.category.slug,
      priceMinor: row.priceMinor,
      featured: row.featured,
      position: row.position,
      mainImage: image ? { path: image.path, alt: inLocale(locale, image.altEn, image.altAr) } : null,
    };
  });
}

export type AdminProductPhoto = { imageId: string; path: string; altEn: string; altAr: string; isHover: boolean };

/** Every field of one product in both languages, for the edit form. */
export type AdminProductForm = {
  id: string;
  slug: string;
  version: number;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  priceMinor: number;
  categoryId: string;
  occasionIds: string[];
  colors: ColorKey[];
  featured: boolean;
  scentLevel: string;
  meaningEn: string;
  meaningAr: string;
  careTipsEn: string[];
  careTipsAr: string[];
  lifespanMin: number;
  lifespanMax: number;
  lifespanUnit: string;
  photos: AdminProductPhoto[];
};

export async function readAdminProductForm(id: string): Promise<AdminProductForm | null> {
  const row = await prisma.product.findUnique({
    where: { id },
    include: {
      images: { orderBy: { position: "asc" }, select: { id: true, path: true, altEn: true, altAr: true, isHover: true } },
      occasions: { select: { occasionId: true } },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    version: row.version,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    descriptionEn: row.descriptionEn,
    descriptionAr: row.descriptionAr,
    priceMinor: row.priceMinor,
    categoryId: row.categoryId,
    occasionIds: row.occasions.map((occasion) => occasion.occasionId),
    colors: row.colors.map((color) => color.toLowerCase() as ColorKey),
    featured: row.featured,
    scentLevel: row.scentLevel,
    meaningEn: row.meaningEn,
    meaningAr: row.meaningAr,
    careTipsEn: row.careTipsEn,
    careTipsAr: row.careTipsAr,
    lifespanMin: row.lifespanMin,
    lifespanMax: row.lifespanMax,
    lifespanUnit: row.lifespanUnit,
    photos: row.images.map((image) => ({
      imageId: image.id,
      path: image.path,
      altEn: image.altEn,
      altAr: image.altAr,
      isHover: image.isHover,
    })),
  };
}

export type CatalogOption = { id: string; slug: string; name: string };

export async function listCategoryOptions(locale: AppLocale): Promise<CatalogOption[]> {
  const rows = await prisma.category.findMany({
    orderBy: { position: "asc" },
    select: { id: true, slug: true, nameEn: true, nameAr: true },
  });
  return rows.map((row) => ({ id: row.id, slug: row.slug, name: inLocale(locale, row.nameEn, row.nameAr) }));
}

export async function listOccasionOptions(locale: AppLocale): Promise<CatalogOption[]> {
  const rows = await prisma.occasion.findMany({
    orderBy: { position: "asc" },
    select: { id: true, slug: true, nameEn: true, nameAr: true },
  });
  return rows.map((row) => ({ id: row.id, slug: row.slug, name: inLocale(locale, row.nameEn, row.nameAr) }));
}

/** The product's name in the panel's language, for the delete confirmation. */
export async function readProductName(id: string, locale: AppLocale): Promise<string | null> {
  const row = await prisma.product.findUnique({ where: { id }, select: { nameEn: true, nameAr: true } });
  return row ? inLocale(locale, row.nameEn, row.nameAr) : null;
}

export type ProductWriteResult =
  | { result: "success"; id: string; slug: string }
  | { result: "stale" | "deleted" }
  | { result: "invalid"; fieldErrors: Record<string, string> };

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
type ImageRow = {
  productId: string;
  position: number;
  path: string;
  altEn: string;
  altAr: string;
  fileId: string | null;
  /** Exactly one per product, never position 1 (specs/010-product-extras FR-022, data-model §1). */
  isHover: boolean;
};

class WriteRefused extends Error {
  constructor(readonly fieldErrors: Record<string, string>) {
    super("write refused");
  }
}

/** The category and occasions must exist (data-model.md); checked in the transaction. */
async function checkReferences(tx: Tx, input: ProductInput): Promise<void> {
  const category = await tx.category.findUnique({ where: { id: input.categoryId }, select: { id: true } });
  if (!category) throw new WriteRefused({ categoryId: "categoryRequired" });
  if (input.occasionIds.length > 0) {
    const count = await tx.occasion.count({ where: { id: { in: input.occasionIds } } });
    if (count !== input.occasionIds.length) throw new WriteRefused({ occasionIds: "invalid" });
  }
}

/**
 * Turns the form's photo list into image rows. An `imageId` must be one of this product's
 * images (its path and file are kept); a `fileId` must exist and be unused or already this
 * product's. Anything else is `photoUnavailable` (another tab may have used or swept it).
 */
async function imageRows(tx: Tx, productId: string | null, input: ProductInput): Promise<ImageRow[]> {
  const existing = productId
    ? await tx.productImage.findMany({ where: { productId }, select: { id: true, path: true, fileId: true } })
    : [];
  const byId = new Map(existing.map((image) => [image.id, image]));
  const fileIds = input.photos.flatMap((photo) => ("fileId" in photo && photo.fileId ? [photo.fileId] : []));
  const files = fileIds.length
    ? await tx.photoFile.findMany({
        where: { id: { in: fileIds } },
        select: { id: true, productImage: { select: { productId: true } } },
      })
    : [];
  const usable = new Set(
    files.filter((file) => !file.productImage || file.productImage.productId === productId).map((file) => file.id),
  );
  const seen = new Set<string>();

  return input.photos.map((photo, index) => {
    const base = {
      productId: productId ?? "",
      position: index + 1,
      altEn: photo.altEn,
      altAr: photo.altAr,
      isHover: photo.isHover,
    };
    if ("imageId" in photo && photo.imageId) {
      const image = byId.get(photo.imageId);
      if (!image || seen.has(image.id)) throw new WriteRefused({ photos: "photoUnavailable" });
      seen.add(image.id);
      return { ...base, path: image.path, fileId: image.fileId };
    }
    const fileId = "fileId" in photo ? photo.fileId : "";
    if (!fileId || !usable.has(fileId) || seen.has(fileId)) throw new WriteRefused({ photos: "photoUnavailable" });
    seen.add(fileId);
    return { ...base, path: photoFilePath(fileId), fileId };
  });
}

function productData(input: ProductInput) {
  return {
    slug: input.slug,
    categoryId: input.categoryId,
    nameEn: input.nameEn,
    nameAr: input.nameAr,
    descriptionEn: input.descriptionEn,
    descriptionAr: input.descriptionAr,
    priceMinor: input.priceMinor,
    scentLevel: input.scentLevel,
    meaningEn: input.meaningEn,
    meaningAr: input.meaningAr,
    careTipsEn: input.careTipsEn,
    careTipsAr: input.careTipsAr,
    lifespanMin: input.lifespanMin,
    lifespanMax: input.lifespanMax,
    lifespanUnit: input.lifespanUnit,
    colors: input.colors,
    featured: input.featured,
  };
}

async function replaceChildren(tx: Tx, productId: string, images: ImageRow[], occasionIds: string[]) {
  await tx.productImage.deleteMany({ where: { productId } });
  await tx.productImage.createMany({ data: images.map((image) => ({ ...image, productId })) });
  await tx.productOccasion.deleteMany({ where: { productId } });
  if (occasionIds.length > 0) {
    await tx.productOccasion.createMany({ data: occasionIds.map((occasionId) => ({ productId, occasionId })) });
  }
}

/**
 * Maps a unique violation: the slug if another product has it, otherwise a photo (a photo file
 * already in use, or a second hover photo, `product_images_one_hover`, which `arrangePhotos`
 * rules out).
 */
async function uniqueViolation(slug: string, productId: string | null): Promise<ProductWriteResult> {
  const owner = await prisma.product.findUnique({ where: { slug }, select: { id: true } });
  if (owner && owner.id !== productId) return { result: "invalid", fieldErrors: { slug: "slugTaken" } };
  return { result: "invalid", fieldErrors: { photos: "photoUnavailable" } };
}

/**
 * Saves an edit only if nobody saved the product since the form was loaded (`version`,
 * research R9), replacing its photos and occasions, in one transaction.
 */
export async function updateProduct({
  id,
  version,
  input,
}: {
  id: string;
  version: number;
  input: ProductInput;
}): Promise<ProductWriteResult> {
  try {
    return await prisma.$transaction(async (tx): Promise<ProductWriteResult> => {
      const current = await tx.product.findUnique({ where: { id }, select: { version: true } });
      if (!current) return { result: "deleted" };
      if (current.version !== version) return { result: "stale" };
      await checkReferences(tx, input);
      const images = await imageRows(tx, id, input);
      const { count } = await tx.product.updateMany({
        where: { id, version },
        data: { ...productData(input), version: { increment: 1 } },
      });
      if (count === 0) return { result: "stale" };
      await replaceChildren(tx, id, images, input.occasionIds);
      return { result: "success", id, slug: input.slug };
    });
  } catch (error) {
    if (error instanceof WriteRefused) return { result: "invalid", fieldErrors: error.fieldErrors };
    if (isUniqueConstraintError(error)) return uniqueViolation(input.slug, id);
    throw error;
  }
}

/** Adds a product at the end of the store order (FR-011). */
export async function createProduct(input: ProductInput): Promise<ProductWriteResult> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await prisma.$transaction(async (tx): Promise<ProductWriteResult> => {
        await checkReferences(tx, input);
        const images = await imageRows(tx, null, input);
        const last = await tx.product.aggregate({ _max: { position: true } });
        const product = await tx.product.create({
          data: { ...productData(input), position: (last._max.position ?? 0) + 1, version: 1 },
          select: { id: true },
        });
        await replaceChildren(tx, product.id, images, input.occasionIds);
        return { result: "success", id: product.id, slug: input.slug };
      });
    } catch (error) {
      if (error instanceof WriteRefused) return { result: "invalid", fieldErrors: error.fieldErrors };
      if (isUniqueConstraintError(error)) {
        const mapped = await uniqueViolation(input.slug, null);
        const slugTaken = mapped.result === "invalid" && mapped.fieldErrors.slug === "slugTaken";
        // Not the slug: most likely two admins picked the same last position. Try once more.
        if (!slugTaken && attempt === 0) continue;
        return mapped;
      }
      throw error;
    }
  }
}

/**
 * Deletes a product (research R10): its images and occasion links cascade; cart lines and
 * order lines keep their rows with `product_id` set to null, so orders keep their copies.
 */
export async function deleteProduct(id: string): Promise<{ result: "success" | "deleted" }> {
  const { count } = await prisma.product.deleteMany({ where: { id } });
  return { result: count === 0 ? "deleted" : "success" };
}

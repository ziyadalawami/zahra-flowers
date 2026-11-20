"use server";

import { z } from "zod";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { authorizeAdminAction } from "@/lib/admin/access";
import { withAdminNonce, type AdminActionState } from "@/lib/admin/action-state";
import { logAdminEvent } from "@/lib/admin/log";
import { processProductPhoto } from "@/lib/admin/photo-processing";
import { MAX_PENDING_UPLOADS, MAX_PHOTO_BYTES } from "@/lib/admin/photo-rules";
import { countPendingUploads, insertPhotoFile, sweepUnattachedPhotos } from "@/lib/admin/photo-store";
import { productFieldErrors, productInputSchema, readProductForm, type ProductFormInput } from "@/lib/admin/product-input";
import { createProduct, deleteProduct, readProductName, updateProduct } from "@/lib/admin/product-store";
import { revalidateCatalog } from "@/lib/admin/revalidate-catalog";
import { parseActionLocale } from "@/lib/auth/action-helpers";
import { describeError } from "@/lib/auth/log";
import { env } from "@/lib/env";
import { currencyFractionDigits } from "@/lib/money";

/**
 * Product Server Actions (specs/008-admin-panel contracts/routes.md "Server Actions", research
 * R5–R11, R14). Every one starts with `authorizeAdminAction`. Forms pass them straight to
 * `useActionState` (never `.bind()`), with the locale in a hidden field.
 */

export type PhotoUploadError = "photoType" | "photoTooLarge" | "photoTooSmall" | "photoUnreadable" | "tooManyPending";

export type ProductActionData = {
  /** The typed values, echoed back so the form keeps them (FR-009). */
  form?: ProductFormInput;
  /** A photo just uploaded (the JavaScript upload, or the no-JS `intent=upload`). */
  fileId?: string;
  previewUrl?: string;
  photoError?: PhotoUploadError;
  /** The product's name, for the delete confirmation. */
  productName?: string;
  /**
   * The stock at the moment a stock change was refused, so the form can show it
   * (specs/011-product-inventory FR-002, research R8).
   */
  currentStock?: number;
};

type State = AdminActionState<ProductActionData>;

/** A cuid, as Prisma creates them. */
const idSchema = z.string().regex(/^[a-z0-9]{20,40}$/);

function productIdFrom(formData: FormData): string | null {
  const parsed = idSchema.safeParse(formData.get("productId"));
  return parsed.success ? parsed.data : null;
}

function returnPathFor(productId: string | null): string {
  return productId ? `/admin/products/${productId}` : "/admin/products/new";
}

type UploadOutcome = { ok: true; fileId: string; previewUrl: string } | { ok: false; error: PhotoUploadError };

/** Checks, processes and stores one photo (research R5, R7). */
async function storePhoto(file: File, adminId: string): Promise<UploadOutcome> {
  await sweepUnattachedPhotos();
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "photoTooLarge" };
  if ((await countPendingUploads(adminId)) >= MAX_PENDING_UPLOADS) return { ok: false, error: "tooManyPending" };
  const processed = await processProductPhoto(Buffer.from(await file.arrayBuffer()));
  if (!processed.ok) {
    logAdminEvent("photo rejected", "failure", { adminId, reason: processed.error });
    return { ok: false, error: processed.error };
  }
  const stored = await insertPhotoFile({ ...processed, adminId });
  logAdminEvent("photo uploaded", "success", { adminId, fileId: stored.fileId });
  return { ok: true, ...stored };
}

/** One photo from the photo manager (JavaScript): returns its file id and preview address. */
export async function uploadProductPhotoAction(_previous: State, formData: FormData): Promise<State> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const auth = await authorizeAdminAction(locale, returnPathFor(productIdFrom(formData)));
  if (!auth.ok) return withAdminNonce({ status: auth.status });

  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    return withAdminNonce({ status: "invalid", data: { photoError: "photoUnreadable" } });
  }
  try {
    const outcome = await storePhoto(photo, auth.adminId);
    return outcome.ok
      ? withAdminNonce({ status: "success", data: { fileId: outcome.fileId, previewUrl: outcome.previewUrl } })
      : withAdminNonce({ status: "invalid", data: { photoError: outcome.error } });
  } catch (error) {
    logAdminEvent("unexpected error", "failure", { adminId: auth.adminId, reason: `uploadPhoto:${describeError(error)}` });
    return withAdminNonce({ status: "error" });
  }
}

/** The no-JavaScript upload: adds the photo to the form's list without saving the product (R7). */
async function uploadWithoutScript(form: ProductFormInput, formData: FormData, adminId: string): Promise<State> {
  const photo = formData.get("photoFile");
  if (!(photo instanceof File) || photo.size === 0) {
    return withAdminNonce({ status: "invalid", data: { form, photoError: "photoUnreadable" } });
  }
  const outcome = await storePhoto(photo, adminId);
  if (!outcome.ok) return withAdminNonce({ status: "invalid", data: { form, photoError: outcome.error } });
  const withPhoto = { ...form, photos: [...form.photos, { fileId: outcome.fileId, altEn: "", altAr: "" }] };
  return withAdminNonce({
    status: "success",
    data: { form: withPhoto, fileId: outcome.fileId, previewUrl: outcome.previewUrl },
  });
}

type SaveOutcome = { redirectTo: string } | { state: State };

async function save(form: ProductFormInput, productId: string | null, adminId: string): Promise<SaveOutcome> {
  await sweepUnattachedPhotos();
  const parsed = productInputSchema(currencyFractionDigits(env.STORE_CURRENCY)).safeParse(form);
  if (!parsed.success) {
    return { state: withAdminNonce({ status: "invalid", fieldErrors: productFieldErrors(parsed.error), data: { form } }) };
  }
  const input = parsed.data;

  if (productId && input.version === undefined) {
    return { state: withAdminNonce({ status: "error", data: { form } }) };
  }
  const result = productId
    ? await updateProduct({ id: productId, version: input.version ?? 0, input })
    : await createProduct(input);

  switch (result.result) {
    case "success":
      revalidateCatalog();
      logAdminEvent(productId ? "product updated" : "product created", "success", { adminId, productId: result.id });
      if (productId && input.stockChange !== 0) {
        logAdminEvent("stock adjusted", "success", {
          adminId,
          productId: result.id,
          delta: input.stockChange,
          newStock: result.stock,
        });
      }
      return { redirectTo: `/admin/products/${result.id}?saved=1${productId ? "" : "&created=1"}` };
    case "invalid":
      return {
        state: withAdminNonce({
          status: "invalid",
          fieldErrors: result.fieldErrors,
          data: result.currentStock === undefined ? { form } : { form, currentStock: result.currentStock },
        }),
      };
    case "stale":
    case "deleted":
      return { state: withAdminNonce({ status: result.result, data: { form } }) };
  }
}

/**
 * Saves a product (`intent=save`), creating it when there is no `productId`, or adds a photo
 * without JavaScript (`intent=upload`). A save redirects to the edit page with `?saved=1`, so the
 * form reloads with the new image ids and version.
 */
export async function saveProductAction(_previous: State, formData: FormData): Promise<State> {
  const locale: AppLocale | null = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const productId = productIdFrom(formData);
  const auth = await authorizeAdminAction(locale, returnPathFor(productId));
  if (!auth.ok) return withAdminNonce({ status: auth.status });

  const form = readProductForm(formData);
  let outcome: SaveOutcome;
  try {
    if (formData.get("intent") === "upload") return await uploadWithoutScript(form, formData, auth.adminId);
    outcome = await save(form, productId, auth.adminId);
  } catch (error) {
    logAdminEvent("unexpected error", "failure", {
      adminId: auth.adminId,
      productId: productId ?? undefined,
      reason: `saveProduct:${describeError(error)}`,
    });
    return withAdminNonce({ status: "error", data: { form } });
  }
  if ("state" in outcome) return outcome.state;
  return redirect({ href: outcome.redirectTo, locale });
}

const deleteInputSchema = z.object({ productId: idSchema, intent: z.enum(["review", "confirm"]) });

/** Deletes a product in two steps (FR-014, research R10, R11). */
export async function deleteProductAction(_previous: State, formData: FormData): Promise<State> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return withAdminNonce({ status: "error" });
  const parsed = deleteInputSchema.safeParse({ productId: formData.get("productId"), intent: formData.get("intent") });
  const auth = await authorizeAdminAction(locale, returnPathFor(parsed.success ? parsed.data.productId : null));
  if (!auth.ok) return withAdminNonce({ status: auth.status });
  if (!parsed.success) return withAdminNonce({ status: "error" });
  const { productId, intent } = parsed.data;

  try {
    if (intent === "review") {
      const productName = await readProductName(productId, locale);
      return withAdminNonce(productName ? { status: "confirm", data: { productName } } : { status: "deleted" });
    }
    const result = await deleteProduct(productId);
    if (result.result === "deleted") return withAdminNonce({ status: "deleted" });
    await sweepUnattachedPhotos();
    revalidateCatalog();
    logAdminEvent("product deleted", "success", { adminId: auth.adminId, productId });
  } catch (error) {
    logAdminEvent("unexpected error", "failure", { adminId: auth.adminId, productId, reason: `deleteProduct:${describeError(error)}` });
    return withAdminNonce({ status: "error" });
  }
  return redirect({ href: "/admin/products?deleted=1", locale });
}

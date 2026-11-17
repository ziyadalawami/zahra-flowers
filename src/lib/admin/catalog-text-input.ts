import { z } from "zod";
import { CATEGORY_NAME_MAX, OCCASION_DESCRIPTION_MAX, OCCASION_NAME_MAX } from "@/lib/catalog/catalog-limits";
import { findReligiousTerm } from "@/lib/catalog/content-rules";

/**
 * Category and occasion text (specs/008-admin-panel FR-016, FR-017, data-model.md
 * "categoryInputSchema and occasionInputSchema"). Pure. Only names and descriptions can change:
 * slugs and positions are fixed. Errors are keys under `admin.errors.*`.
 */

function text(max: number) {
  return z
    .string()
    .trim()
    .min(1, "required")
    .max(max, "tooLong")
    .refine((value) => findReligiousTerm(value) === null, "religiousOccasion");
}

const id = z.string().regex(/^[a-z0-9]{20,40}$/);

export const categoryInputSchema = z.object({
  categoryId: id,
  nameEn: text(CATEGORY_NAME_MAX),
  nameAr: text(CATEGORY_NAME_MAX),
});

export const occasionInputSchema = z.object({
  occasionId: id,
  nameEn: text(OCCASION_NAME_MAX),
  nameAr: text(OCCASION_NAME_MAX),
  descriptionEn: text(OCCASION_DESCRIPTION_MAX),
  descriptionAr: text(OCCASION_DESCRIPTION_MAX),
});

export const CATALOG_TEXT_FIELDS = ["nameEn", "nameAr", "descriptionEn", "descriptionAr"] as const;
export type CatalogTextField = (typeof CATALOG_TEXT_FIELDS)[number];
export type CatalogTextValues = Partial<Record<CatalogTextField, string>>;

/** The first error for each field. */
export function catalogTextFieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (typeof field === "string") errors[field] ??= issue.message;
  }
  return errors;
}

/** The typed text fields, for echoing back after a failed save. */
export function readCatalogText(formData: FormData): CatalogTextValues {
  const values: CatalogTextValues = {};
  for (const field of CATALOG_TEXT_FIELDS) {
    const value = formData.get(field);
    if (typeof value === "string") values[field] = value;
  }
  return values;
}

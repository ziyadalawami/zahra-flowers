import { z } from "zod";
import {
  CARE_TIP_MAX,
  LIFESPAN_MAX_VALUE,
  LIFESPAN_MIN_VALUE,
  MAX_CARE_TIPS,
  MAX_PRODUCT_IMAGES,
  MIN_CARE_TIPS,
  MIN_PRODUCT_IMAGES,
  PHOTO_ALT_MAX,
  PRODUCT_DESCRIPTION_MAX,
  PRODUCT_MEANING_MAX,
  PRODUCT_NAME_MAX,
  SLUG_MIN_LENGTH,
} from "@/lib/catalog/catalog-limits";
import { COLOR_KEYS, type ColorEnumValue } from "@/lib/catalog/colors";
import { findReligiousTerm } from "@/lib/catalog/content-rules";
import { toLatinDigits } from "@/lib/catalog/price-input";
import { LIFESPAN_UNITS, SCENT_LEVELS } from "@/lib/catalog/product-schema";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "@/lib/catalog/slug";
import { MAX_STOCK } from "@/lib/catalog/stock-rules";
import { parseMoneyInput, type MoneyInputError } from "@/lib/money";
import { arrangePhotos, parsePhotoChoice } from "./photo-roles";
import { slugify } from "./slugify";

/**
 * The product form's input (specs/008-admin-panel FR-008, FR-009, FR-017, data-model.md
 * "productInputSchema"). Pure: the action checks category and occasion ids against the database.
 * Every error message is a key under `admin.errors.*`.
 */

export type ProductPhotoInput = {
  imageId?: string;
  fileId?: string;
  altEn: string;
  altAr: string;
  /** A typed position (the no-JavaScript reorder), Latin or Arabic-Indic digits. */
  position?: string;
  remove?: boolean;
  /** The stored hover flag, for the edit form's starting values only (never read from a post). */
  isHover?: boolean;
};

/** The raw form values, as `readProductForm` reads them. */
export type ProductFormInput = {
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  slug: string;
  price: string;
  categoryId: string;
  occasionIds: string[];
  colors: string[];
  featured: boolean;
  scentLevel: string;
  meaningEn: string;
  meaningAr: string;
  careTipsEn: string[];
  careTipsAr: string[];
  lifespanMin: string;
  lifespanMax: string;
  lifespanUnit: string;
  photos: ProductPhotoInput[];
  /** The `photos[n]` index chosen as the main photo (specs/010-product-extras FR-021). */
  mainPhoto?: string;
  /** The `photos[n]` index chosen as the hover photo (FR-022). */
  hoverPhoto?: string;
  version?: string;
  /** New products only: the starting stock (specs/011-product-inventory FR-002). */
  stock?: string;
  /** Edits only: a signed change such as `+12` or `-3`, applied when saving (research R8). */
  stockChange?: string;
};

export const PRODUCT_TEXT_FIELDS = [
  "nameEn",
  "nameAr",
  "descriptionEn",
  "descriptionAr",
  "slug",
  "price",
  "categoryId",
  "scentLevel",
  "meaningEn",
  "meaningAr",
  "lifespanMin",
  "lifespanMax",
  "lifespanUnit",
  "version",
] as const;

const PRICE_ERRORS: Record<MoneyInputError, string> = {
  required: "required",
  format: "priceFormat",
  tooManyDecimals: "priceTooManyDecimals",
  zero: "priceZero",
  tooLarge: "priceTooLarge",
};

function noReligiousTerm(value: string): boolean {
  return findReligiousTerm(value) === null;
}

/** Required text: trimmed, 1–max, no religious occasion or birthday (FR-017). */
function requiredText(max: number) {
  return z
    .string()
    .trim()
    .min(1, "required")
    .max(max, "tooLong")
    .refine(noReligiousTerm, "religiousOccasion");
}

/** Like `requiredText`, with line endings normalized to `\n` first. */
function paragraphs(max: number) {
  return z
    .string()
    .transform((value) => value.replace(/\r\n?/g, "\n"))
    .pipe(requiredText(max));
}

function distinct(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

const careTips = z
  .array(z.string())
  .transform((tips) => tips.map((tip) => tip.trim()).filter((tip) => tip !== ""))
  .pipe(
    z
      .array(requiredText(CARE_TIP_MAX))
      .min(MIN_CARE_TIPS, "careTipsRequired")
      .max(MAX_CARE_TIPS, "careTipsTooMany"),
  );

const lifespanNumber = z.string().transform((raw, context) => {
  const text = toLatinDigits(raw.trim());
  if (!/^\d{1,6}$/.test(text)) {
    context.issues.push({ code: "custom", message: "lifespanFormat", input: raw });
    return z.NEVER;
  }
  const value = Number.parseInt(text, 10);
  if (value < LIFESPAN_MIN_VALUE || value > LIFESPAN_MAX_VALUE) {
    context.issues.push({ code: "custom", message: "lifespanRange", input: raw });
    return z.NEVER;
  }
  return value;
});

const photoEntry = z.object({
  imageId: z.string().optional(),
  fileId: z.string().optional(),
  altEn: z.string(),
  altAr: z.string(),
  position: z.string().optional(),
  remove: z.boolean().optional(),
});

function altTextError(value: string): string | null {
  const text = value.trim();
  if (text === "") return "photoAltRequired";
  if (text.length > PHOTO_ALT_MAX) return "tooLong";
  if (!noReligiousTerm(text)) return "religiousOccasion";
  return null;
}

function positionOf(photo: ProductPhotoInput): number {
  const text = toLatinDigits(photo.position?.trim() ?? "");
  return /^\d{1,3}$/.test(text) ? Number.parseInt(text, 10) : Number.POSITIVE_INFINITY;
}

const photos = z
  .array(photoEntry)
  .superRefine((entries, context) => {
    let kept = 0;
    entries.forEach((photo, index) => {
      if (photo.remove) return;
      kept += 1;
      const hasImage = Boolean(photo.imageId);
      const hasFile = Boolean(photo.fileId);
      if (hasImage === hasFile) context.addIssue({ code: "custom", message: "photoSource", path: [] });
      for (const field of ["altEn", "altAr"] as const) {
        const error = altTextError(photo[field]);
        if (error) context.addIssue({ code: "custom", message: error, path: [index, field] });
      }
    });
    if (kept < MIN_PRODUCT_IMAGES || kept > MAX_PRODUCT_IMAGES) {
      context.addIssue({ code: "custom", message: "photoCount", path: [] });
    }
  })
  // Each kept row keeps the index it was submitted under, so the main and hover choices (radio
  // values) still find it after removals and the typed-position sort (010 research R2).
  .transform((entries) =>
    entries
      .map((photo, index) => ({ photo, index, position: positionOf(photo) }))
      .filter(({ photo }) => !photo.remove)
      // Array.prototype.sort is stable, so equal positions keep list order.
      .sort((a, b) => a.position - b.position || a.index - b.index)
      .map(({ photo, index }) => ({
        submittedIndex: index,
        value: photo.imageId
          ? { imageId: photo.imageId, altEn: photo.altEn.trim(), altAr: photo.altAr.trim() }
          : { fileId: photo.fileId ?? "", altEn: photo.altEn.trim(), altAr: photo.altAr.trim() },
      })),
  );

/** A main or hover choice: a row index, or `null` when missing or invalid (never an error). */
const photoChoice = z.string().optional().transform(parsePhotoChoice);

const version = z
  .string()
  .optional()
  .transform((raw, context) => {
    if (raw === undefined || raw === "") return undefined;
    if (!/^\d{1,9}$/.test(raw) || Number.parseInt(raw, 10) < 1) {
      context.issues.push({ code: "custom", message: "invalid", input: raw });
      return z.NEVER;
    }
    return Number.parseInt(raw, 10);
  });

/** Digits only, Latin or Arabic-Indic (specs/011-product-inventory data-model.md §3). */
const STOCK_TEXT = /^\d{1,4}$/;
/** An optional sign, then one to four digits; the Unicode minus (U+2212) counts as `-`. */
const STOCK_CHANGE_TEXT = /^([+-]?)(\d{1,4})$/;

/** A new product's starting stock: required, 0–9999. `undefined` when not sent (an edit). */
const startingStock = z
  .string()
  .optional()
  .transform((raw, context) => {
    if (raw === undefined) return undefined;
    const text = toLatinDigits(raw.trim());
    const value = STOCK_TEXT.test(text) ? Number.parseInt(text, 10) : Number.NaN;
    if (!(value >= 0 && value <= MAX_STOCK)) {
      context.issues.push({ code: "custom", message: "stockInvalid", input: raw });
      return z.NEVER;
    }
    return value;
  });

/** An edit's stock change: empty or missing means 0 (no change). The range is checked when saving. */
const stockChange = z
  .string()
  .optional()
  .transform((raw, context) => {
    const text = toLatinDigits((raw ?? "").trim()).replace(/−/g, "-");
    if (text === "") return 0;
    const match = STOCK_CHANGE_TEXT.exec(text);
    if (!match) {
      context.issues.push({ code: "custom", message: "stockChangeInvalid", input: raw });
      return z.NEVER;
    }
    const value = Number.parseInt(match[2], 10);
    return match[1] === "-" ? -value : value;
  });

/** The product schema for a currency with `fractionDigits` decimals (2 for USD). */
export function productInputSchema(fractionDigits: number) {
  return z
    .object({
      nameEn: requiredText(PRODUCT_NAME_MAX),
      nameAr: requiredText(PRODUCT_NAME_MAX),
      descriptionEn: paragraphs(PRODUCT_DESCRIPTION_MAX),
      descriptionAr: paragraphs(PRODUCT_DESCRIPTION_MAX),
      slug: z
        .string()
        .trim()
        .refine(
          (value) =>
            value === "" ||
            (value.length >= SLUG_MIN_LENGTH && value.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(value)),
          "slugFormat",
        ),
      price: z.string().transform((raw, context) => {
        const result = parseMoneyInput(raw, fractionDigits);
        if ("error" in result) {
          context.issues.push({ code: "custom", message: PRICE_ERRORS[result.error], input: raw });
          return z.NEVER;
        }
        return result.minor;
      }),
      categoryId: z.string().trim().min(1, "categoryRequired"),
      occasionIds: z.array(z.string().min(1)).max(8, "invalid").refine(distinct, "invalid"),
      colors: z
        .array(z.enum(COLOR_KEYS, "invalid"))
        .min(1, "colorsRequired")
        .max(COLOR_KEYS.length, "invalid")
        .refine(distinct, "invalid")
        .transform((keys) => keys.map((key) => key.toUpperCase() as ColorEnumValue)),
      featured: z.boolean(),
      scentLevel: z.enum(SCENT_LEVELS, "invalid"),
      meaningEn: requiredText(PRODUCT_MEANING_MAX),
      meaningAr: requiredText(PRODUCT_MEANING_MAX),
      careTipsEn: careTips,
      careTipsAr: careTips,
      lifespanMin: lifespanNumber,
      lifespanMax: lifespanNumber,
      lifespanUnit: z.enum(LIFESPAN_UNITS, "invalid"),
      photos,
      mainPhoto: photoChoice,
      hoverPhoto: photoChoice,
      version,
      stock: startingStock,
      stockChange,
    })
    // Cross-field rules run even when other fields failed, so every error shows at once (FR-009).
    // Fields that failed their own checks may still hold raw values here, hence the guards.
    .superRefine(
      (input, context) => {
        const tipCount = (tips: unknown) =>
          Array.isArray(tips) ? tips.filter((tip) => typeof tip === "string" && tip.trim() !== "").length : null;
        const en = tipCount(input.careTipsEn);
        const ar = tipCount(input.careTipsAr);
        if (en !== null && ar !== null && en > 0 && ar > 0 && en !== ar) {
          context.addIssue({ code: "custom", message: "careTipsCount", path: ["careTipsAr"] });
        }
        const { lifespanMin: min, lifespanMax: max } = input;
        if (typeof min === "number" && typeof max === "number" && min > max) {
          context.addIssue({ code: "custom", message: "lifespanOrder", path: ["lifespanMax"] });
        }
        if (input.slug === "" && typeof input.nameEn === "string" && slugify(input.nameEn).length < SLUG_MIN_LENGTH) {
          context.addIssue({ code: "custom", message: "slugFromName", path: ["slug"] });
        }
        // A new product (no version) needs a starting stock (specs/011-product-inventory FR-002).
        if (input.version === undefined && input.stock === undefined) {
          context.addIssue({ code: "custom", message: "stockInvalid", path: ["stock"] });
        }
      },
      { when: () => true },
    )
    .transform((input) => {
      const { price, mainPhoto, hoverPhoto, photos: rows, stock, stockChange: change, ...rest } = input;
      // The main photo moves to the front; exactly one other photo is the hover (FR-021–FR-024).
      const arranged = arrangePhotos(rows, mainPhoto, hoverPhoto);
      const photos = arranged.photos.map((photo, index) => ({ ...photo, isHover: index === arranged.hoverAt }));
      // A new product sets its stock; an edit only changes it (specs/011-product-inventory R8).
      const isEdit = rest.version !== undefined;
      return {
        ...rest,
        photos,
        slug: input.slug === "" ? slugify(input.nameEn) : input.slug,
        priceMinor: price,
        stock: isEdit ? undefined : stock,
        stockChange: isEdit ? change : 0,
      };
    });
}

export type ProductInput = z.output<ReturnType<typeof productInputSchema>>;

/**
 * Field errors keyed by field name (`photos.2.altEn` for one photo's text). Care-tip, color and
 * occasion errors go on the list; a photo problem that isn't about one text goes on `photos`.
 * The first error for a field wins.
 */
export function productFieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const [field, index, part] = issue.path;
    if (typeof field !== "string") continue;
    const key =
      field === "photos" && typeof index === "number" && typeof part === "string" ? `photos.${index}.${part}` : field;
    errors[key] ??= issue.message;
  }
  return errors;
}

function indexedValues(formData: FormData, field: string): string[] {
  const pattern = new RegExp(`^${field}\\[(\\d{1,2})\\]$`);
  const entries: [number, string][] = [];
  for (const [name, value] of formData.entries()) {
    const match = pattern.exec(name);
    if (match && typeof value === "string") entries.push([Number(match[1]), value]);
  }
  return entries.sort((a, b) => a[0] - b[0]).map(([, value]) => value);
}

const PHOTO_PARTS = ["imageId", "fileId", "altEn", "altAr", "position", "remove"] as const;
type PhotoPart = (typeof PHOTO_PARTS)[number];

function isPhotoPart(value: string): value is PhotoPart {
  return PHOTO_PARTS.some((part) => part === value);
}

function readPhotos(formData: FormData): ProductPhotoInput[] {
  const byIndex = new Map<number, Partial<Record<PhotoPart, string>>>();
  for (const [name, value] of formData.entries()) {
    const match = /^photos\[(\d{1,2})\]\.(\w+)$/.exec(name);
    if (!match || typeof value !== "string" || !isPhotoPart(match[2])) continue;
    const index = Number(match[1]);
    const entry = byIndex.get(index) ?? {};
    entry[match[2]] = value;
    byIndex.set(index, entry);
  }
  return [...byIndex.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, entry]) => ({
      ...(entry.imageId ? { imageId: entry.imageId } : {}),
      ...(entry.fileId ? { fileId: entry.fileId } : {}),
      altEn: entry.altEn ?? "",
      altAr: entry.altAr ?? "",
      ...(entry.position !== undefined ? { position: entry.position } : {}),
      ...(entry.remove !== undefined ? { remove: true } : {}),
    }));
}

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function optionalText(
  formData: FormData,
  name: "mainPhoto" | "hoverPhoto" | "stock" | "stockChange",
): Partial<Record<typeof name, string>> {
  const value = formData.get(name);
  return typeof value === "string" ? { [name]: value } : {};
}

function strings(formData: FormData, name: string): string[] {
  return formData.getAll(name).filter((value): value is string => typeof value === "string");
}

/** Reads the product form, including indexed (`photos[0].fileId`) and repeated (`colors`) names. */
export function readProductForm(formData: FormData): ProductFormInput {
  const versionValue = formData.get("version");
  return {
    nameEn: text(formData, "nameEn"),
    nameAr: text(formData, "nameAr"),
    descriptionEn: text(formData, "descriptionEn"),
    descriptionAr: text(formData, "descriptionAr"),
    slug: text(formData, "slug"),
    price: text(formData, "price"),
    categoryId: text(formData, "categoryId"),
    occasionIds: strings(formData, "occasionIds"),
    colors: strings(formData, "colors"),
    featured: formData.has("featured"),
    scentLevel: text(formData, "scentLevel"),
    meaningEn: text(formData, "meaningEn"),
    meaningAr: text(formData, "meaningAr"),
    careTipsEn: indexedValues(formData, "careTipsEn"),
    careTipsAr: indexedValues(formData, "careTipsAr"),
    lifespanMin: text(formData, "lifespanMin"),
    lifespanMax: text(formData, "lifespanMax"),
    lifespanUnit: text(formData, "lifespanUnit"),
    photos: readPhotos(formData),
    ...optionalText(formData, "mainPhoto"),
    ...optionalText(formData, "hoverPhoto"),
    ...optionalText(formData, "stock"),
    ...optionalText(formData, "stockChange"),
    ...(typeof versionValue === "string" ? { version: versionValue } : {}),
  };
}

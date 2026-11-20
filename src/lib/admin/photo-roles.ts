import { toLatinDigits } from "@/lib/catalog/price-input";

/**
 * Main and hover photo rules (specs/010-product-extras FR-021 to FR-024, research R2, data-model
 * §3 "Admin photo input"). Pure, shared by the server (`product-input.ts`) and the browser
 * preview (`PhotoManager`).
 *
 * - The main photo is always the first one: choosing a main moves it to the front, and the other
 *   photos keep their relative order.
 * - The hover photo is exactly one other photo. When the chosen hover is missing, removed or is
 *   now the main photo, the photo right after the main takes over.
 */

/**
 * A submitted main or hover choice (`photos[n]` index, Latin or Arabic-Indic digits), or `null`
 * when missing or invalid. Never an error: the fallback rules apply instead.
 */
export function parsePhotoChoice(raw: string | undefined): number | null {
  const text = toLatinDigits(raw?.trim() ?? "");
  return /^\d{1,2}$/.test(text) ? Number.parseInt(text, 10) : null;
}

/** A kept photo row with the index it was submitted under (`photos[n]`, the radio value). */
export type PhotoRoleRow<T> = { submittedIndex: number; value: T };

/**
 * Orders the kept rows (already in typed-position order) and picks the hover.
 * `hoverAt` is the hover's index in `photos`: never 0, and -1 only with fewer than two photos.
 */
export function arrangePhotos<T>(
  rows: readonly PhotoRoleRow<T>[],
  mainIndex: number | null,
  hoverIndex: number | null,
): { photos: T[]; hoverAt: number } {
  const mainAt = mainIndex === null ? -1 : rows.findIndex((row) => row.submittedIndex === mainIndex);
  const ordered = mainAt > 0 ? [rows[mainAt], ...rows.slice(0, mainAt), ...rows.slice(mainAt + 1)] : [...rows];
  if (ordered.length < 2) {
    return { photos: ordered.map((row) => row.value), hoverAt: -1 };
  }
  const chosen = hoverIndex === null ? -1 : ordered.findIndex((row) => row.submittedIndex === hoverIndex);
  return { photos: ordered.map((row) => row.value), hoverAt: chosen > 0 ? chosen : 1 };
}

/** The hover photo's index for `count` photos in the browser: the choice if valid, otherwise 1. */
export function resolveHoverIndex(count: number, hoverIndex: number | null): number {
  return hoverIndex !== null && hoverIndex >= 1 && hoverIndex < count ? hoverIndex : 1;
}

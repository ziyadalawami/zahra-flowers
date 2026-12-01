import { toLatinDigits } from "@/lib/catalog/price-input";

/*
 * The cart limits and quantity parsing the browser needs (the quantity stepper on every product
 * card). Kept apart from cart-rules.ts, which imports zod, so zod stays out of the browser
 * (mobile-perf 2026-11-30). cart-rules.ts re-exports all of it and builds its schema on `quantityFromText`.
 */

/** Most of one product a cart can hold (FR-015). Kept in step with the migration's CHECK. */
export const MAX_QUANTITY_PER_PRODUCT = 10;
/** The quantity field takes at most two digits (1–10). */
export const QUANTITY_INPUT_MAX_LENGTH = 2;

const QUANTITY_TEXT = /^\d{1,3}$/;

/** A typed quantity as a number (Latin and Arabic-Indic digits), or NaN when it isn't one. */
export function quantityFromText(text: string): number {
  const latin = toLatinDigits(text.trim());
  return QUANTITY_TEXT.test(latin) ? Number.parseInt(latin, 10) : Number.NaN;
}

/** A quantity from 1 to 10 (the same rule as `quantitySchema`), or null. */
export function parseQuantity(value: number | string): number | null {
  const quantity = typeof value === "number" ? value : quantityFromText(value);
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY_PER_PRODUCT ? quantity : null;
}

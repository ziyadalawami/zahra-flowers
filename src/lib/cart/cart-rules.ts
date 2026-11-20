import { z } from "zod";
import { toLatinDigits } from "@/lib/catalog/price-input";

/**
 * The cart's rules as plain functions (specs/006-shopping-cart research R5, constitution IV):
 * limits, quantity parsing, totals, the header badge text and the login merge. No Next or
 * Prisma imports, so the server, the client and the unit tests all share one definition.
 */

/** Most of one product a cart can hold (FR-015). Kept in step with the migration's CHECK. */
export const MAX_QUANTITY_PER_PRODUCT = 10;
/** Most different products a cart can hold (FR-016). */
export const MAX_CART_LINES = 50;
/** A guest cart is kept this long after its last change (FR-023). */
export const GUEST_CART_MAX_AGE_DAYS = 30;
/** New guest carts one connection may start per hour (research R4). */
export const MAX_NEW_GUEST_CARTS_PER_HOUR = 30;
/** Above this the header badge shows "99+" (FR-021). */
export const BADGE_MAX = 99;
/** The quantity field takes at most two digits (1–10). */
export const QUANTITY_INPUT_MAX_LENGTH = 2;

const QUANTITY_TEXT = /^\d{1,3}$/;

function quantityFromText(text: string): number {
  const latin = toLatinDigits(text.trim());
  return QUANTITY_TEXT.test(latin) ? Number.parseInt(latin, 10) : Number.NaN;
}

/**
 * A quantity from a form or a number: a whole number from 1 to 10. Latin, Arabic-Indic (٠–٩)
 * and Eastern Arabic-Indic (۰–۹) digits are accepted, like the shop's price fields (FR-011).
 */
export const quantitySchema = z
  .union([z.number(), z.string()])
  .transform((value) => (typeof value === "number" ? value : quantityFromText(value)))
  .pipe(z.number().int().min(1).max(MAX_QUANTITY_PER_PRODUCT));

/**
 * The most of one product a cart may hold: its stock or the per-product limit, whichever is
 * smaller (specs/011-product-inventory FR-010, research R5). 0 means it can't be added.
 */
export function maxCartQuantity(stock: number): number {
  return Math.max(0, Math.min(stock, MAX_QUANTITY_PER_PRODUCT));
}

/** Adds to a line's quantity, capped at the per-product limit. `capped` is true when it had to cap. */
export function addQuantity(current: number, added: number): { quantity: number; capped: boolean } {
  const wanted = current + added;
  return wanted > MAX_QUANTITY_PER_PRODUCT
    ? { quantity: MAX_QUANTITY_PER_PRODUCT, capped: true }
    : { quantity: wanted, capped: false };
}

function assertSafeInteger(value: number, name: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${name} must be a safe integer`);
  }
}

/** Unit price × quantity, in minor units (constitution VIII: integers only). */
export function lineTotalMinor(unitPriceMinor: number, quantity: number): number {
  assertSafeInteger(unitPriceMinor, "unitPriceMinor");
  assertSafeInteger(quantity, "quantity");
  const total = unitPriceMinor * quantity;
  assertSafeInteger(total, "line total");
  return total;
}

/** The sum of every line total, in minor units (FR-008, SC-003). */
export function cartTotalMinor(lines: readonly { unitPriceMinor: number; quantity: number }[]): number {
  let total = 0;
  for (const line of lines) {
    total += lineTotalMinor(line.unitPriceMinor, line.quantity);
    assertSafeInteger(total, "cart total");
  }
  return total;
}

/** The number of items: 3 of one bouquet counts as 3 (clarified 2026-11-16). */
export function totalQuantity(lines: readonly { quantity: number }[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

/**
 * The header badge text (FR-021): nothing for an empty cart, the count up to 99, then "99+".
 * `formatNumber` formats for the page's language.
 */
export function formatBadgeCount(total: number, formatNumber: (value: number) => string): string | null {
  if (total <= 0) {
    return null;
  }
  return total > BADGE_MAX ? `${formatNumber(BADGE_MAX)}+` : formatNumber(total);
}

/** One cart line as the merge sees it. */
export type MergeLine = { productId: string; quantity: number; addedAt: Date };

export type MergeResult = {
  lines: MergeLine[];
  /** A product in both carts was capped at the per-product limit. */
  quantityCapped: boolean;
  /** Some guest products did not fit within the 50-line limit. */
  linesDropped: boolean;
};

function byAddedAt(a: MergeLine, b: MergeLine): number {
  return a.addedAt.getTime() - b.addedAt.getTime();
}

/**
 * Merges a guest cart into an account cart at login (FR-025, clarified 2026-11-16): products in
 * one cart are kept; quantities of products in both are added and capped at 10, keeping the
 * account line's first-added time; account lines come first, then new guest lines in the order
 * they were added, until the 50-line limit.
 *
 * `limitFor` gives each product's limit (`maxCartQuantity(stock)`, specs/011-product-inventory
 * research R5). Guest quantities are added only up to it, a guest-only product with limit 0 is left
 * out, and an account line is never lowered: the cart never changes a quantity by itself (FR-013).
 * `quantityCapped` is set whenever a limit applied.
 */
export function mergeCartLines(
  account: readonly MergeLine[],
  guest: readonly MergeLine[],
  limitFor: (productId: string) => number = () => MAX_QUANTITY_PER_PRODUCT,
): MergeResult {
  const lines = [...account].sort(byAddedAt).map((line) => ({ ...line }));
  const byProduct = new Map(lines.map((line) => [line.productId, line]));
  let quantityCapped = false;
  let linesDropped = false;

  for (const guestLine of [...guest].sort(byAddedAt)) {
    const limit = Math.min(limitFor(guestLine.productId), MAX_QUANTITY_PER_PRODUCT);
    const existing = byProduct.get(guestLine.productId);
    if (existing) {
      const wanted = existing.quantity + guestLine.quantity;
      const merged = Math.max(existing.quantity, Math.min(wanted, limit));
      quantityCapped ||= merged < wanted;
      existing.quantity = merged;
    } else if (limit <= 0) {
      quantityCapped = true;
    } else if (lines.length < MAX_CART_LINES) {
      const copy = { ...guestLine, quantity: Math.min(guestLine.quantity, limit) };
      quantityCapped ||= copy.quantity < guestLine.quantity;
      lines.push(copy);
      byProduct.set(copy.productId, copy);
    } else {
      linesDropped = true;
    }
  }

  return { lines, quantityCapped, linesDropped };
}

import type { AppLocale } from "@/i18n/routing";
import { cartTotalMinor, lineTotalMinor, totalQuantity } from "./cart-rules";

/**
 * Turns bilingual cart rows into one language (specs/006-shopping-cart data-model.md "Read
 * models"). The only cart code that reads `*En`/`*Ar` fields; there is no fallback to the other
 * language. Structural input types, so this file has no server-only import.
 */

type BilingualName = { nameEn: string; nameAr: string };

export type CartRowsInput = {
  lines: readonly {
    quantity: number;
    product: BilingualName & {
      slug: string;
      priceMinor: number;
      /** Units left (specs/011-product-inventory research R6). Not copied into the view. */
      stock: number;
      images: readonly { path: string; altEn: string; altAr: string }[];
    };
  }[];
  /** Lines whose product has left the store (research R9). */
  productsRemoved: number;
  pendingNotices: readonly ("MERGE_QUANTITY_CAPPED" | "MERGE_LINES_DROPPED")[];
};

/**
 * Whether a line can be bought as it is (specs/011-product-inventory FR-011, research R6). The
 * available number is only given for a short line, the one case where customers may see it
 * (FR-009).
 */
export type LineAvailability = { kind: "ok" } | { kind: "short"; available: number } | { kind: "outOfStock" };

export type CartLineView = {
  slug: string;
  name: string;
  mainImage: { path: string; alt: string } | null;
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
  availability: LineAvailability;
};

export type CartPageNotice =
  | { kind: "productsRemoved"; count: number }
  | { kind: "mergeQuantityCapped" }
  | { kind: "mergeLinesDropped" };

export type CartView = {
  lines: CartLineView[];
  totalQuantity: number;
  totalMinor: number;
  notices: CartPageNotice[];
  /** A line is short or out of stock: checkout waits until it is fixed (FR-012). */
  needsAttention: boolean;
};

export const EMPTY_CART_VIEW: CartView = {
  lines: [],
  totalQuantity: 0,
  totalMinor: 0,
  notices: [],
  needsAttention: false,
};

function availabilityOf(quantity: number, stock: number): LineAvailability {
  if (stock <= 0) return { kind: "outOfStock" };
  if (quantity > stock) return { kind: "short", available: stock };
  return { kind: "ok" };
}

export function localizeProductName(product: BilingualName, locale: AppLocale): string {
  return locale === "ar" ? product.nameAr : product.nameEn;
}

export function localizeCart(rows: CartRowsInput | null, locale: AppLocale): CartView {
  if (!rows) {
    return EMPTY_CART_VIEW;
  }
  const lines = rows.lines.map((line): CartLineView => {
    const [image] = line.product.images;
    return {
      slug: line.product.slug,
      name: localizeProductName(line.product, locale),
      mainImage: image ? { path: image.path, alt: locale === "ar" ? image.altAr : image.altEn } : null,
      unitPriceMinor: line.product.priceMinor,
      quantity: line.quantity,
      lineTotalMinor: lineTotalMinor(line.product.priceMinor, line.quantity),
      availability: availabilityOf(line.quantity, line.product.stock),
    };
  });

  const notices: CartPageNotice[] = [];
  if (rows.productsRemoved > 0) {
    notices.push({ kind: "productsRemoved", count: rows.productsRemoved });
  }
  if (rows.pendingNotices.includes("MERGE_QUANTITY_CAPPED")) {
    notices.push({ kind: "mergeQuantityCapped" });
  }
  if (rows.pendingNotices.includes("MERGE_LINES_DROPPED")) {
    notices.push({ kind: "mergeLinesDropped" });
  }

  return {
    lines,
    totalQuantity: totalQuantity(lines),
    totalMinor: cartTotalMinor(lines),
    notices,
    needsAttention: lines.some((line) => line.availability.kind !== "ok"),
  };
}

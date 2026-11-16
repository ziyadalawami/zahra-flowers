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
      images: readonly { path: string; altEn: string; altAr: string }[];
    };
  }[];
  /** Lines whose product has left the store (research R9). */
  productsRemoved: number;
  pendingNotices: readonly ("MERGE_QUANTITY_CAPPED" | "MERGE_LINES_DROPPED")[];
};

export type CartLineView = {
  slug: string;
  name: string;
  mainImage: { path: string; alt: string } | null;
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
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
};

export const EMPTY_CART_VIEW: CartView = { lines: [], totalQuantity: 0, totalMinor: 0, notices: [] };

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
  };
}

/**
 * Stock rules as plain functions (specs/011-product-inventory research R1, R3; constitution IV).
 * No Next or Prisma imports, so the catalog, cart, checkout, admin panel and unit tests share one
 * definition. "Out of stock" and "low stock" are always derived from the count, never stored.
 */

/** A product with this many units or fewer (and more than 0) is low stock (FR-005, clarified Q3). */
export const LOW_STOCK_THRESHOLD = 5;
/** The largest stock a product can have. Kept in step with the `products_stock_range` CHECK. */
export const MAX_STOCK = 9999;

export type StockLevel = "ok" | "low" | "out";

/** Out when stock is 0, low when stock is from 1 to 5, ok above (FR-005). */
export function stockLevel(stock: number): StockLevel {
  if (stock <= 0) return "out";
  if (stock <= LOW_STOCK_THRESHOLD) return "low";
  return "ok";
}

export function isOutOfStock(stock: number): boolean {
  return stock <= 0;
}

/**
 * The products whose line quantity is above their stock, in line order (FR-014, FR-019). A product
 * missing from `stockById` counts as stock 0. Callers pass stock read under row locks.
 */
export function findStockShortages(
  lines: readonly { productId: string; quantity: number }[],
  stockById: ReadonlyMap<string, number>,
): string[] {
  const short: string[] = [];
  for (const line of lines) {
    if (line.quantity > (stockById.get(line.productId) ?? 0)) {
      short.push(line.productId);
    }
  }
  return short;
}

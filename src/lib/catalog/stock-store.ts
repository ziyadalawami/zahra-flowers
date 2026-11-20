import "server-only";
import type { prisma } from "@/lib/db";
import { MAX_STOCK, findStockShortages } from "./stock-rules";

/**
 * Stock writes shared by checkout and the admin panel (specs/011-product-inventory research R3,
 * R7). They run inside the caller's transaction.
 */

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

export type StockLine = { productId: string; quantity: number };

/**
 * Locks the products' rows (in id order, so two transactions never wait on each other in a cycle)
 * and returns their stock. Parameterized raw SQL (constitution VI): Prisma has no SELECT … FOR UPDATE.
 */
async function lockStock(tx: Tx, productIds: readonly string[]): Promise<Map<string, number>> {
  const ids = [...new Set(productIds)].sort();
  if (ids.length === 0) return new Map();
  const rows = await tx.$queryRaw<{ id: string; stock: number }[]>`
    SELECT "id", "stock" FROM "products" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR UPDATE`;
  return new Map(rows.map((row) => [row.id, row.stock]));
}

/** Lines of one product added together, so an order with a product twice is checked once. */
function combine(lines: readonly StockLine[]): StockLine[] {
  const byId = new Map<string, number>();
  for (const line of lines) byId.set(line.productId, (byId.get(line.productId) ?? 0) + line.quantity);
  return [...byId].map(([productId, quantity]) => ({ productId, quantity }));
}

/**
 * Takes the lines' units from stock, or nothing at all: with too little stock for any line it
 * returns those product ids and writes nothing (FR-014, FR-019). On success it returns the ids that
 * reached 0, so the caller can refresh the shop's cached listings.
 */
export async function takeStock(
  tx: Tx,
  lines: readonly StockLine[],
): Promise<{ ok: true; soldOut: string[] } | { ok: false; productIds: string[] }> {
  const combined = combine(lines);
  const stockById = await lockStock(
    tx,
    combined.map((line) => line.productId),
  );
  const short = findStockShortages(combined, stockById);
  if (short.length > 0) return { ok: false, productIds: short };

  const soldOut: string[] = [];
  for (const line of combined) {
    await tx.product.update({ where: { id: line.productId }, data: { stock: { decrement: line.quantity } } });
    if ((stockById.get(line.productId) ?? 0) === line.quantity) soldOut.push(line.productId);
  }
  return { ok: true, soldOut };
}

/**
 * Returns the lines' units to stock (FR-016). Products deleted since are skipped. Returns the ids
 * that were at 0 and are back on sale. A release that would pass the maximum stops at it, so the
 * CHECK never fails a cancellation.
 */
export async function releaseStock(tx: Tx, lines: readonly StockLine[]): Promise<{ restocked: string[] }> {
  const combined = combine(lines);
  const stockById = await lockStock(
    tx,
    combined.map((line) => line.productId),
  );
  const restocked: string[] = [];
  for (const line of combined) {
    const before = stockById.get(line.productId);
    if (before === undefined) continue;
    await tx.$executeRaw`
      UPDATE "products" SET "stock" = LEAST("stock" + ${line.quantity}, ${MAX_STOCK}) WHERE "id" = ${line.productId}`;
    if (before === 0) restocked.push(line.productId);
  }
  return { restocked };
}

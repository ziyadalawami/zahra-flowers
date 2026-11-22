import "server-only";
import { prisma } from "@/lib/db";
import { addItemInTx } from "@/lib/cart/cart-store";
import type { Prisma } from "../../../generated/prisma/client";
import { describeError, logWishlistEvent } from "./log";
import { MAX_WISHLIST_ITEMS, classifyMove, decideSave, type MoveOutcome } from "./wishlist-rules";

/**
 * Wishlist reads and writes (specs/016-wishlist data-model.md, research R1, R7, R8). Every
 * function is scoped to the user id it is given, which callers take from the server session,
 * never from a form (FR-022, FR-023). No price is stored: names and prices come from the product.
 */

type Tx = Prisma.TransactionClient;

type ProductName = { nameEn: string; nameAr: string };

async function lockUser(tx: Tx, userId: string): Promise<void> {
  // Parameterized raw SQL (constitution VI): Prisma has no SELECT … FOR UPDATE. The same first
  // lock as checkout and the address store, so the lock order stays user → cart rows (R7).
  await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
}

/** The saved product slugs, newest first, for the hearts (research R2). */
export async function readSavedSlugs(userId: string): Promise<string[]> {
  const rows = await prisma.wishlistItem.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_WISHLIST_ITEMS,
    select: { product: { select: { slug: true } } },
  });
  return rows.map((row) => row.product.slug);
}

/** The wishlist page's rows, newest first (FR-011), with each product's main photo only. */
export async function readWishlist(userId: string) {
  return prisma.wishlistItem.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_WISHLIST_ITEMS,
    select: {
      createdAt: true,
      product: {
        select: {
          slug: true,
          nameEn: true,
          nameAr: true,
          priceMinor: true,
          stock: true,
          ratingCount: true,
          ratingSum: true,
          images: { where: { position: 1 }, select: { path: true, altEn: true, altAr: true } },
        },
      },
    },
  });
}

export type SaveResult =
  | { ok: true; product: ProductName; productId: string; inserted: boolean }
  | { ok: false; error: "productNotFound" | "wishlistFull"; productId: string | null };

/**
 * Saves a product (FR-002, FR-019). Locking the user row serializes a customer's own saves, so
 * two tabs can't both pass the 100 check. Saving a saved product succeeds; sold-out products save
 * like any other (US1 scenario 7).
 */
export async function saveToWishlist(userId: string, slug: string): Promise<SaveResult> {
  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const product = await tx.product.findUnique({
      where: { slug },
      select: { id: true, nameEn: true, nameAr: true },
    });
    if (!product) return { ok: false as const, error: "productNotFound" as const, productId: null };

    const existing = await tx.wishlistItem.findUnique({
      where: { userId_productId: { userId, productId: product.id } },
      select: { id: true },
    });
    const count = existing ? 0 : await tx.wishlistItem.count({ where: { userId } });
    const decision = decideSave({ alreadySaved: existing !== null, count });
    if (decision === "full") {
      return { ok: false as const, error: "wishlistFull" as const, productId: product.id };
    }
    if (decision === "insert") {
      await tx.wishlistItem.create({ data: { userId, productId: product.id } });
    }
    const name = { nameEn: product.nameEn, nameAr: product.nameAr };
    return { ok: true as const, product: name, productId: product.id, inserted: decision === "insert" };
  });
}

/**
 * Removes a product (FR-002, FR-015). Removing a product that isn't saved is the same as a
 * successful removal (spec edge cases). Returns the product's names, or null if it doesn't exist.
 */
export async function removeFromWishlist(userId: string, slug: string): Promise<{ product: ProductName | null }> {
  const product = await prisma.product.findUnique({
    where: { slug },
    select: { id: true, nameEn: true, nameAr: true },
  });
  if (!product) return { product: null };
  await prisma.wishlistItem.deleteMany({ where: { userId, productId: product.id } });
  return { product: { nameEn: product.nameEn, nameAr: product.nameAr } };
}

export type MoveResult =
  | { ok: true; totalQuantity: number; product: ProductName }
  | { ok: false; error: Exclude<MoveOutcome, "ok"> | "notSaved" };

/** Rolls back a refused move, including an empty cart created on the way (research R7). */
class MoveRefused extends Error {
  constructor(readonly reason: Exclude<MoveOutcome, "ok">) {
    super(`move refused: ${reason}`);
  }
}

/**
 * Moves one unit to the cart and removes the product from the wishlist, together or not at all
 * (FR-012, FR-013). The cart's own add runs inside this transaction, so the cart rules (10 per
 * product, the stock cap, 50 lines) apply unchanged.
 */
export async function moveToCart(userId: string, slug: string): Promise<MoveResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const entry = await tx.wishlistItem.findFirst({
        where: { userId, product: { slug } },
        select: { id: true },
      });
      if (!entry) return { ok: false as const, error: "notSaved" as const };

      const added = await addItemInTx(tx, { owner: { kind: "user", userId }, productSlug: slug, quantity: 1 });
      const outcome = classifyMove(added);
      if (outcome !== "ok" || !added.ok) {
        throw new MoveRefused(outcome === "ok" ? "productNotFound" : outcome);
      }
      await tx.wishlistItem.delete({ where: { id: entry.id } });
      return { ok: true as const, totalQuantity: added.totalQuantity, product: added.product };
    });
  } catch (error) {
    if (error instanceof MoveRefused) return { ok: false, error: error.reason };
    throw error;
  }
}

/**
 * The product a guest chose before logging in (research R5). Best effort: never throws, so it can
 * never fail the login.
 */
export async function saveAfterLogin(
  userId: string,
  slug: string,
): Promise<SaveResult | { ok: false; error: "unexpected"; productId: null }> {
  try {
    const result = await saveToWishlist(userId, slug);
    if (!result.ok && result.error === "wishlistFull") {
      logWishlistEvent("wishlist full", "failure", { userId, productId: result.productId ?? undefined });
    }
    return result;
  } catch (error) {
    logWishlistEvent("save after login failure", "failure", { userId, reason: describeError(error) });
    return { ok: false, error: "unexpected", productId: null };
  }
}

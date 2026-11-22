import "server-only";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { getSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { CartNotice, type Prisma } from "../../../generated/prisma/client";
import {
  GUEST_CART_MAX_AGE_DAYS,
  MAX_CART_LINES,
  MAX_NEW_GUEST_CARTS_PER_HOUR,
  MAX_QUANTITY_PER_PRODUCT,
  maxCartQuantity,
  mergeCartLines,
} from "./cart-rules";
import { hashGuestToken, readGuestToken } from "./guest-token";
import type { CartRowsInput } from "./localize-cart";

/**
 * Cart reads and writes (specs/006-shopping-cart data-model.md, research R1, R4, R6, R8, R9).
 *
 * - Every function finds the cart from the owner it is given (the session or the guest cookie,
 *   resolved on the server by `resolveCartOwner`), never from an id sent by a form (FR-027).
 * - Reads never write (analysis U1): a stale guest cart reads as missing, and lines whose product
 *   was deleted are left out and counted, not removed.
 * - No price is stored or accepted: callers get product names, and totals come from the
 *   product rows (FR-017).
 */

export type CartOwner = { kind: "user"; userId: string } | { kind: "guest"; tokenHash: string } | { kind: "none" };

export type CartError = "productNotFound" | "cartFull" | "tooManyCarts" | "outOfStock";

type ProductName = { nameEn: string; nameAr: string };

export type CartWriteResult =
  | {
      ok: true;
      totalQuantity: number;
      product: ProductName;
      capped: boolean;
      /**
       * Set when the product's stock (not the 10-per-product limit) lowered what was asked for:
       * the number now available (specs/011-product-inventory FR-009, FR-010).
       */
      available: number | null;
    }
  | { ok: false; error: CartError };

/**
 * What a write may set a line to (specs/011-product-inventory research R5): `wanted` capped at
 * `maxCartQuantity(stock)`, and the available number when the stock was the reason.
 */
function capToStock(wanted: number, stock: number): { quantity: number; capped: boolean; available: number | null } {
  const limit = maxCartQuantity(stock);
  if (wanted <= limit) return { quantity: wanted, capped: false, available: null };
  return { quantity: limit, capped: true, available: stock < MAX_QUANTITY_PER_PRODUCT ? stock : null };
}

type Tx = Prisma.TransactionClient;

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const STALE_SWEEP_BATCH = 100;

function staleBefore(): Date {
  return new Date(Date.now() - GUEST_CART_MAX_AGE_DAYS * DAY_MS);
}

/** The cart's owner for this request: a logged-in session always wins over a guest cookie (FR-024, FR-027). */
export async function resolveCartOwner(): Promise<CartOwner> {
  const session = await getSession();
  if (session) {
    return { kind: "user", userId: session.user.id };
  }
  const token = readGuestToken(await cookies());
  return token ? { kind: "guest", tokenHash: hashGuestToken(token) } : { kind: "none" };
}

/** Prisma filter for the owner's live cart; guest carts older than 30 days don't match (FR-023). */
function liveCartWhere(owner: CartOwner): Prisma.CartWhereInput | null {
  switch (owner.kind) {
    case "user":
      return { userId: owner.userId };
    case "guest":
      return { guestTokenHash: owner.tokenHash, updatedAt: { gte: staleBefore() } };
    case "none":
      return null;
  }
}

/** The header count (GET /api/cart): items whose product still exists. */
export async function readCartSummary(owner: CartOwner): Promise<{ totalQuantity: number }> {
  const cart = liveCartWhere(owner);
  if (!cart) {
    return { totalQuantity: 0 };
  }
  const result = await prisma.cartItem.aggregate({
    where: { cart, productId: { not: null } },
    _sum: { quantity: true },
  });
  return { totalQuantity: result._sum.quantity ?? 0 };
}

/** The cart page's rows, or null when there is no live cart. Lines are in the order first added. */
export async function readCartRows(owner: CartOwner): Promise<CartRowsInput | null> {
  const where = liveCartWhere(owner);
  if (!where) {
    return null;
  }
  const cart = await prisma.cart.findFirst({
    where,
    select: {
      pendingNotices: true,
      items: {
        orderBy: [{ addedAt: "asc" }, { id: "asc" }],
        select: {
          quantity: true,
          product: {
            select: {
              slug: true,
              nameEn: true,
              nameAr: true,
              priceMinor: true,
              stock: true,
              images: { orderBy: { position: "asc" }, take: 1, select: { path: true, altEn: true, altAr: true } },
            },
          },
        },
      },
    },
  });
  if (!cart) {
    return null;
  }
  const lines = cart.items.flatMap((item) => (item.product ? [{ quantity: item.quantity, product: item.product }] : []));
  return {
    lines,
    productsRemoved: cart.items.length - lines.length,
    pendingNotices: cart.pendingNotices,
  };
}

/** The owner's cart for a write, deleting it first if it is a stale guest cart. */
async function findCartForWrite(tx: Tx, owner: CartOwner) {
  if (owner.kind === "none") {
    return null;
  }
  const cart = await tx.cart.findUnique({
    where: owner.kind === "user" ? { userId: owner.userId } : { guestTokenHash: owner.tokenHash },
    select: { id: true, updatedAt: true },
  });
  if (cart && owner.kind === "guest" && cart.updatedAt < staleBefore()) {
    await tx.cart.delete({ where: { id: cart.id } });
    return null;
  }
  return cart;
}

async function sumQuantity(tx: Tx, cartId: string): Promise<number> {
  const result = await tx.cartItem.aggregate({
    where: { cartId, productId: { not: null } },
    _sum: { quantity: true },
  });
  return result._sum.quantity ?? 0;
}

async function touchCart(tx: Tx, cartId: string): Promise<void> {
  await tx.cart.update({ where: { id: cartId }, data: { updatedAt: new Date() } });
}

/** Deletes a bounded batch of guest carts not changed for 30 days (research R4). */
export async function deleteStaleGuestCarts(): Promise<void> {
  const stale = await prisma.cart.findMany({
    where: { guestTokenHash: { not: null }, updatedAt: { lt: staleBefore() } },
    select: { id: true },
    take: STALE_SWEEP_BATCH,
  });
  if (stale.length > 0) {
    await prisma.cart.deleteMany({ where: { id: { in: stale.map((cart) => cart.id) } } });
  }
}

export type AddItemInput = {
  owner: CartOwner;
  productSlug: string;
  quantity: number;
  /**
   * For a visitor without a cart: the hash of the token the caller will set as `cart_token`, and
   * the keyed hash of their IP for the creation limit.
   */
  newGuest?: { tokenHash: string; deviceKey: string };
};

/** What `addItemInTx` reports on success, beyond `CartWriteResult`. */
export type AddItemExtras = {
  createdGuestCart: boolean;
  previousUpdatedAt: Date | null;
  /** The line's quantity before and after the write (specs/016-wishlist research R7). */
  previousQuantity: number;
  quantity: number;
};

export type AddItemResult = (Extract<CartWriteResult, { ok: true }> & AddItemExtras) | Extract<CartWriteResult, { ok: false }>;

/**
 * Adds a product (FR-001–FR-003, FR-016, FR-019, research R8). One line per product, capped at
 * `min(stock, 10)` by a single atomic upsert, so two tabs adding at once can never duplicate or
 * overshoot. An out-of-stock product is refused before the cart is touched
 * (specs/011-product-inventory FR-007, FR-010, research R5).
 */
export async function addItem(input: AddItemInput): Promise<AddItemResult> {
  const result = await prisma.$transaction((tx) => addItemInTx(tx, input));
  if (result.ok && result.createdGuestCart) {
    await deleteStaleGuestCarts();
  }
  return result;
}

/**
 * `addItem`'s work inside a caller's transaction, so "Move to cart" can add and remove the
 * wishlist entry together (specs/016-wishlist FR-012, research R7). It also reports the line's
 * quantity before and after: the upsert never lowers a line, so an unchanged quantity means
 * nothing was added.
 */
export async function addItemInTx(tx: Tx, { owner, productSlug, quantity, newGuest }: AddItemInput): Promise<AddItemResult> {
  const product = await tx.product.findUnique({
    where: { slug: productSlug },
    select: { id: true, nameEn: true, nameAr: true, stock: true },
  });
  if (!product) {
    return { ok: false as const, error: "productNotFound" as const };
  }
  if (product.stock <= 0) {
    return { ok: false as const, error: "outOfStock" as const };
  }

  let cart = await findCartForWrite(tx, owner);
  const previousUpdatedAt = cart?.updatedAt ?? null;
  let createdGuestCart = false;
  if (!cart) {
    if (owner.kind === "user") {
      cart = await tx.cart.upsert({
        where: { userId: owner.userId },
        create: { userId: owner.userId },
        update: {},
        select: { id: true, updatedAt: true },
      });
    } else {
      const tokenHash = owner.kind === "guest" ? owner.tokenHash : newGuest?.tokenHash;
      if (!tokenHash || !newGuest) {
        throw new Error("A new guest cart needs a token hash and a device key");
      }
      const recent = await tx.cart.count({
        where: { deviceKey: newGuest.deviceKey, createdAt: { gt: new Date(Date.now() - HOUR_MS) } },
      });
      if (recent >= MAX_NEW_GUEST_CARTS_PER_HOUR) {
        return { ok: false as const, error: "tooManyCarts" as const };
      }
      cart = await tx.cart.create({
        data: { guestTokenHash: tokenHash, deviceKey: newGuest.deviceKey },
        select: { id: true, updatedAt: true },
      });
      createdGuestCart = true;
    }
  }

  const existing = await tx.cartItem.findUnique({
    where: { cartId_productId: { cartId: cart.id, productId: product.id } },
    select: { quantity: true },
  });
  if (!existing) {
    const lineCount = await tx.cartItem.count({ where: { cartId: cart.id, productId: { not: null } } });
    if (lineCount >= MAX_CART_LINES) {
      return { ok: false as const, error: "cartFull" as const };
    }
  }
  const limit = maxCartQuantity(product.stock);
  const { capped, available } = capToStock((existing?.quantity ?? 0) + quantity, product.stock);
  const added = Math.min(quantity, limit);

  // Parameterized raw SQL (constitution VI): Prisma's upsert cannot cap an increment atomically.
  // GREATEST keeps a line already above the limit as it is: adding never lowers it (FR-013).
  await tx.$executeRaw`
    INSERT INTO "cart_items" ("id", "cart_id", "product_id", "quantity")
    VALUES (${randomUUID()}, ${cart.id}, ${product.id}, ${added})
    ON CONFLICT ("cart_id", "product_id")
    DO UPDATE SET "quantity" = GREATEST("cart_items"."quantity", LEAST("cart_items"."quantity" + EXCLUDED."quantity", ${limit}))`;
  await touchCart(tx, cart.id);
  const line = await tx.cartItem.findUnique({
    where: { cartId_productId: { cartId: cart.id, productId: product.id } },
    select: { quantity: true },
  });

  return {
    ok: true as const,
    totalQuantity: await sumQuantity(tx, cart.id),
    product: { nameEn: product.nameEn, nameAr: product.nameAr },
    capped,
    available,
    createdGuestCart,
    previousUpdatedAt,
    previousQuantity: existing?.quantity ?? 0,
    quantity: line?.quantity ?? 0,
  };
}

/**
 * Sets one line's quantity (FR-009), capped at `min(stock, 10)` (specs/011-product-inventory
 * FR-010). An out-of-stock product can only be removed. An unknown line is `productNotFound`;
 * nothing is written.
 */
export async function setItemQuantity(owner: CartOwner, productSlug: string, quantity: number): Promise<CartWriteResult> {
  return prisma.$transaction(async (tx) => {
    const cart = await findCartForWrite(tx, owner);
    const product = await tx.product.findUnique({
      where: { slug: productSlug },
      select: { id: true, nameEn: true, nameAr: true, stock: true },
    });
    if (!cart || !product) {
      return { ok: false as const, error: "productNotFound" as const };
    }
    if (product.stock <= 0) {
      return { ok: false as const, error: "outOfStock" as const };
    }
    const fitted = capToStock(quantity, product.stock);
    const updated = await tx.cartItem.updateMany({
      where: { cartId: cart.id, productId: product.id },
      data: { quantity: fitted.quantity },
    });
    if (updated.count === 0) {
      return { ok: false as const, error: "productNotFound" as const };
    }
    await touchCart(tx, cart.id);
    return {
      ok: true as const,
      totalQuantity: await sumQuantity(tx, cart.id),
      product: { nameEn: product.nameEn, nameAr: product.nameAr },
      capped: fitted.capped,
      available: fitted.available,
    };
  });
}

/**
 * "Change to N" (specs/011-product-inventory FR-011, research R5): lowers one line to what is
 * available now, read in this transaction rather than taken from the page. It never raises a line.
 * At stock 0 it is `outOfStock` and the line can only be removed.
 */
export async function fitItemToStock(owner: CartOwner, productSlug: string): Promise<CartWriteResult> {
  return prisma.$transaction(async (tx) => {
    const cart = await findCartForWrite(tx, owner);
    const product = await tx.product.findUnique({
      where: { slug: productSlug },
      select: { id: true, nameEn: true, nameAr: true, stock: true },
    });
    if (!cart || !product) {
      return { ok: false as const, error: "productNotFound" as const };
    }
    const where = { cartId_productId: { cartId: cart.id, productId: product.id } };
    const line = await tx.cartItem.findUnique({ where, select: { quantity: true } });
    if (!line) {
      return { ok: false as const, error: "productNotFound" as const };
    }
    if (product.stock <= 0) {
      return { ok: false as const, error: "outOfStock" as const };
    }
    const quantity = Math.min(line.quantity, maxCartQuantity(product.stock));
    if (quantity !== line.quantity) {
      await tx.cartItem.update({ where, data: { quantity } });
      await touchCart(tx, cart.id);
    }
    return {
      ok: true as const,
      totalQuantity: await sumQuantity(tx, cart.id),
      product: { nameEn: product.nameEn, nameAr: product.nameAr },
      capped: false,
      available: null,
    };
  });
}

/** Removes one line (FR-010). */
export async function removeItem(owner: CartOwner, productSlug: string): Promise<CartWriteResult> {
  return prisma.$transaction(async (tx) => {
    const cart = await findCartForWrite(tx, owner);
    const product = await tx.product.findUnique({
      where: { slug: productSlug },
      select: { id: true, nameEn: true, nameAr: true },
    });
    if (!cart || !product) {
      return { ok: false as const, error: "productNotFound" as const };
    }
    const removed = await tx.cartItem.deleteMany({ where: { cartId: cart.id, productId: product.id } });
    if (removed.count === 0) {
      return { ok: false as const, error: "productNotFound" as const };
    }
    await touchCart(tx, cart.id);
    return {
      ok: true as const,
      totalQuantity: await sumQuantity(tx, cart.id),
      product: { nameEn: product.nameEn, nameAr: product.nameAr },
      capped: false,
      available: null,
    };
  });
}

/** Clears the cart page's notices: deletes lines whose product has gone and the merge notices (research R13). */
export async function dismissNotices(owner: CartOwner): Promise<{ totalQuantity: number }> {
  return prisma.$transaction(async (tx) => {
    const cart = await findCartForWrite(tx, owner);
    if (!cart) {
      return { totalQuantity: 0 };
    }
    await tx.cartItem.deleteMany({ where: { cartId: cart.id, productId: null } });
    await tx.cart.update({ where: { id: cart.id }, data: { pendingNotices: [] } });
    return { totalQuantity: await sumQuantity(tx, cart.id) };
  });
}

/**
 * Merges the guest cart into the account cart at login (FR-025, research R6), in one
 * transaction: both carts' lines go through `mergeCartLines`, the account cart is rewritten with
 * the result, notices are recorded, and the guest cart is deleted. Lines whose product has gone
 * stay in the account cart so their notice still shows.
 */
export async function mergeGuestCartIntoAccount(userId: string, guestToken: string | null): Promise<void> {
  if (!guestToken) {
    return;
  }
  const guestTokenHash = hashGuestToken(guestToken);
  await prisma.$transaction(async (tx) => {
    const guest = await tx.cart.findUnique({
      where: { guestTokenHash },
      select: {
        id: true,
        updatedAt: true,
        items: { where: { productId: { not: null } }, select: { productId: true, quantity: true, addedAt: true } },
      },
    });
    if (!guest) {
      return;
    }
    if (guest.updatedAt < staleBefore() || guest.items.length === 0) {
      await tx.cart.delete({ where: { id: guest.id } });
      return;
    }

    const account = await tx.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
      select: {
        id: true,
        pendingNotices: true,
        items: { where: { productId: { not: null } }, select: { productId: true, quantity: true, addedAt: true } },
      },
    });

    const toMergeLines = (items: typeof guest.items) =>
      items.flatMap((item) => (item.productId ? [{ productId: item.productId, quantity: item.quantity, addedAt: item.addedAt }] : []));
    // Guest quantities are added only up to each product's stock (specs/011-product-inventory
    // FR-010, research R5).
    const productIds = [
      ...new Set([...account.items, ...guest.items].flatMap((item) => (item.productId ? [item.productId] : []))),
    ];
    const stocks = await tx.product.findMany({ where: { id: { in: productIds } }, select: { id: true, stock: true } });
    const stockById = new Map(stocks.map((product) => [product.id, product.stock]));
    const merged = mergeCartLines(toMergeLines(account.items), toMergeLines(guest.items), (productId) =>
      maxCartQuantity(stockById.get(productId) ?? 0),
    );

    await tx.cart.delete({ where: { id: guest.id } });
    await tx.cartItem.deleteMany({ where: { cartId: account.id, productId: { not: null } } });
    await tx.cartItem.createMany({
      data: merged.lines.map((line) => ({
        cartId: account.id,
        productId: line.productId,
        quantity: line.quantity,
        addedAt: line.addedAt,
      })),
    });

    const notices = new Set(account.pendingNotices);
    if (merged.quantityCapped) notices.add(CartNotice.MERGE_QUANTITY_CAPPED);
    if (merged.linesDropped) notices.add(CartNotice.MERGE_LINES_DROPPED);
    await tx.cart.update({
      where: { id: account.id },
      data: { pendingNotices: [...notices], updatedAt: new Date() },
    });
  });
}

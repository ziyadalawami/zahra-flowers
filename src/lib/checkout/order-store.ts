import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import type { AppLocale } from "@/i18n/routing";
import { cartTotalMinor } from "@/lib/cart/cart-rules";
import { takeStock } from "@/lib/catalog/stock-store";
import type { CheckoutDetails } from "./checkout-schema";
import {
  deliveryWindow,
  isDeliveryDateAllowed,
  isoDateToUtcDate,
  utcDateToIsoDate,
  type IsoDate,
} from "./delivery-date";
import {
  diffReviewedCart,
  generateOrderNumber,
  orderLimitError,
  type OrderLimitError,
  type ReviewedCart,
} from "./order-rules";
import type { CheckoutChanges } from "./action-state";

/**
 * Checkout drafts and orders (specs/007-checkout data-model.md "Store functions", research R1,
 * R5, R6). Every function is scoped to the user id it is given, which callers take from the
 * session on the server, never from a form (constitution VI).
 */

const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const DRAFT_SWEEP_BATCH = 100;
const ORDER_NUMBER_ATTEMPTS = 3;

function draftFreshAfter(now = Date.now()): Date {
  return new Date(now - DRAFT_MAX_AGE_MS);
}

export type CheckoutDraftView = Omit<CheckoutDetails, "deliveryDate"> & {
  checkoutKey: string;
  deliveryDate: IsoDate;
};

/** The user's draft, or null when there is none or it is older than 24 hours. Never writes. */
export async function readDraft(userId: string): Promise<CheckoutDraftView | null> {
  const draft = await prisma.checkoutDraft.findFirst({
    where: { userId, updatedAt: { gte: draftFreshAfter() } },
  });
  if (!draft) return null;
  return {
    checkoutKey: draft.checkoutKey,
    recipientName: draft.recipientName,
    recipientPhone: draft.recipientPhone,
    recipientIsBuyer: draft.recipientIsBuyer,
    addressStreet: draft.addressStreet,
    addressArea: draft.addressArea,
    addressCity: draft.addressCity,
    addressNotes: draft.addressNotes,
    deliveryDate: utcDateToIsoDate(draft.deliveryDate),
    giftMessage: draft.giftMessage,
  };
}

/**
 * Saves validated details (research R1). The checkout key is created once and kept across edits,
 * so every tab reviewing this draft places the same order. Then removes a batch of expired drafts.
 */
export async function saveDraft(userId: string, details: CheckoutDetails): Promise<void> {
  const data = {
    recipientName: details.recipientName,
    recipientPhone: details.recipientPhone,
    recipientIsBuyer: details.recipientIsBuyer,
    addressStreet: details.addressStreet,
    addressArea: details.addressArea,
    addressCity: details.addressCity,
    addressNotes: details.addressNotes,
    deliveryDate: isoDateToUtcDate(details.deliveryDate),
    giftMessage: details.giftMessage,
  };
  await prisma.checkoutDraft.upsert({
    where: { userId },
    create: { userId, checkoutKey: randomUUID(), ...data },
    update: data,
  });

  const expired = await prisma.checkoutDraft.findMany({
    where: { updatedAt: { lt: draftFreshAfter() } },
    select: { id: true },
    take: DRAFT_SWEEP_BATCH,
  });
  if (expired.length > 0) {
    await prisma.checkoutDraft.deleteMany({ where: { id: { in: expired.map((draft) => draft.id) } } });
  }
}

/** The counts behind the order limits (FR-020a), for the notice shown before the form. */
export async function readOrderLimits(userId: string, today: IsoDate): Promise<{ pendingCount: number; todayCount: number }> {
  const [pendingCount, todayCount] = await Promise.all([
    prisma.order.count({ where: { userId, status: "PENDING" } }),
    prisma.order.count({ where: { userId, placedOnStoreDate: isoDateToUtcDate(today) } }),
  ]);
  return { pendingCount, todayCount };
}

export type PlaceOrderInput = {
  userId: string;
  locale: AppLocale;
  checkoutKey: string;
  reviewed: ReviewedCart;
  now: Date;
};

export type PlaceOrderResult =
  | {
      ok: true;
      orderId: string;
      orderNumber: string;
      repeated: boolean;
      /** Products this order sold out (specs/011-product-inventory research R10). */
      soldOut: string[];
    }
  | { ok: false; error: "draftMissing" | "deliveryDateUnavailable" | "cartEmpty" | OrderLimitError }
  /** Too little stock for these products: nothing was written (FR-014, FR-019). */
  | { ok: false; error: "stockShort"; productIds: string[] }
  | { ok: false; error: "cartChanged"; changes: CheckoutChanges };

/**
 * Places the order in one transaction (FR-019, research R5):
 * lock the user row, return an existing order for this checkout key (FR-020), check the draft, the
 * delivery date (FR-012), the limits (FR-020a) and the reviewed cart (FR-018), then create the
 * order with copied names and prices, take its units from stock (specs/011-product-inventory
 * FR-014, research R3: the product rows are locked, so two customers can never buy the same last
 * unit), empty the cart and delete the draft. Any failure writes nothing.
 */
export async function placeOrder({ userId, locale, checkoutKey, reviewed, now }: PlaceOrderInput): Promise<PlaceOrderResult> {
  return prisma.$transaction(async (tx): Promise<PlaceOrderResult> => {
    // Parameterized raw SQL (constitution VI): Prisma has no SELECT … FOR UPDATE.
    await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;

    const existing = await tx.order.findUnique({
      where: { checkoutKey },
      select: { id: true, orderNumber: true, userId: true },
    });
    if (existing && existing.userId === userId) {
      return { ok: true, orderId: existing.id, orderNumber: existing.orderNumber, repeated: true, soldOut: [] };
    }

    const draft = await tx.checkoutDraft.findFirst({
      where: { userId, checkoutKey, updatedAt: { gte: draftFreshAfter(now.getTime()) } },
    });
    if (!draft) {
      return { ok: false, error: "draftMissing" };
    }

    const window = deliveryWindow(now, env.STORE_TIME_ZONE);
    if (!isDeliveryDateAllowed(utcDateToIsoDate(draft.deliveryDate), window)) {
      return { ok: false, error: "deliveryDateUnavailable" };
    }

    const today = isoDateToUtcDate(window.today);
    const [pendingCount, todayCount] = await Promise.all([
      tx.order.count({ where: { userId, status: "PENDING" } }),
      tx.order.count({ where: { userId, placedOnStoreDate: today } }),
    ]);
    const limit = orderLimitError({ pendingCount, todayCount });
    if (limit) {
      return { ok: false, error: limit };
    }

    const cart = await tx.cart.findUnique({
      where: { userId },
      select: {
        id: true,
        items: {
          where: { productId: { not: null } },
          orderBy: [{ addedAt: "asc" }, { id: "asc" }],
          select: {
            quantity: true,
            product: { select: { id: true, slug: true, nameEn: true, nameAr: true, priceMinor: true } },
          },
        },
      },
    });
    const lines = (cart?.items ?? []).flatMap((item) => (item.product ? [{ quantity: item.quantity, product: item.product }] : []));
    if (!cart || lines.length === 0) {
      return { ok: false, error: "cartEmpty" };
    }

    const live: ReviewedCart = {
      lines: lines.map((line) => ({ slug: line.product.slug, quantity: line.quantity, unitPriceMinor: line.product.priceMinor })),
      totalMinor: cartTotalMinor(lines.map((line) => ({ unitPriceMinor: line.product.priceMinor, quantity: line.quantity }))),
    };
    const diff = diffReviewedCart(reviewed, live);
    if (diff) {
      return { ok: false, error: "cartChanged", changes: await localizeChanges(tx, diff, locale) };
    }

    const taken = await takeStock(
      tx,
      lines.map((line) => ({ productId: line.product.id, quantity: line.quantity })),
    );
    if (!taken.ok) {
      return { ok: false, error: "stockShort", productIds: taken.productIds };
    }

    const orderNumber = await uniqueOrderNumber(tx);
    const order = await tx.order.create({
      data: {
        orderNumber,
        checkoutKey,
        userId,
        currency: env.STORE_CURRENCY,
        totalMinor: live.totalMinor,
        recipientName: draft.recipientName,
        recipientPhone: draft.recipientPhone,
        recipientIsBuyer: draft.recipientIsBuyer,
        addressStreet: draft.addressStreet,
        addressArea: draft.addressArea,
        addressCity: draft.addressCity,
        addressNotes: draft.addressNotes,
        deliveryDate: draft.deliveryDate,
        giftMessage: draft.giftMessage,
        placedOnStoreDate: today,
        items: {
          create: lines.map((line, index) => ({
            productId: line.product.id,
            nameEn: line.product.nameEn,
            nameAr: line.product.nameAr,
            unitPriceMinor: line.product.priceMinor,
            quantity: line.quantity,
            position: index + 1,
          })),
        },
      },
      select: { id: true, orderNumber: true },
    });

    // Empty the cart, including lines whose product has gone, and its notices.
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.cart.update({ where: { id: cart.id }, data: { pendingNotices: [], updatedAt: now } });
    await tx.checkoutDraft.delete({ where: { id: draft.id } });

    return { ok: true, orderId: order.id, orderNumber: order.orderNumber, repeated: false, soldOut: taken.soldOut };
  });
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * A number not used yet. Checked before inserting, because a failed INSERT would abort the
 * transaction; with 2^40 numbers a clash is already vanishingly rare (research R4).
 */
async function uniqueOrderNumber(tx: Tx): Promise<string> {
  for (let attempt = 0; attempt < ORDER_NUMBER_ATTEMPTS; attempt += 1) {
    const candidate = generateOrderNumber(randomInt);
    const taken = await tx.order.findUnique({ where: { orderNumber: candidate }, select: { id: true } });
    if (!taken) return candidate;
  }
  throw new Error("Could not find a free order number");
}

/** Turns changed slugs into product names in the page's language; unknown products are left out. */
async function localizeChanges(tx: Tx, diff: CheckoutChanges, locale: AppLocale): Promise<CheckoutChanges> {
  const slugs = [...new Set([...diff.removed, ...diff.added, ...diff.quantityChanged, ...diff.priceChanged])];
  const products = await tx.product.findMany({ where: { slug: { in: slugs } }, select: { slug: true, nameEn: true, nameAr: true } });
  const names = new Map(products.map((product) => [product.slug, locale === "ar" ? product.nameAr : product.nameEn]));
  const toNames = (list: string[]) => list.flatMap((slug) => names.get(slug) ?? []);
  return {
    removed: toNames(diff.removed),
    added: toNames(diff.added),
    quantityChanged: toNames(diff.quantityChanged),
    priceChanged: toNames(diff.priceChanged),
  };
}

/** What an order page reads; also used by the admin order page (specs/008-admin-panel). */
export const ORDER_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  currency: true,
  totalMinor: true,
  recipientName: true,
  recipientPhone: true,
  recipientIsBuyer: true,
  addressStreet: true,
  addressArea: true,
  addressCity: true,
  addressNotes: true,
  deliveryDate: true,
  giftMessage: true,
  placedAt: true,
  items: {
    orderBy: { position: "asc" },
    select: {
      nameEn: true,
      nameAr: true,
      unitPriceMinor: true,
      quantity: true,
      product: {
        select: { images: { orderBy: { position: "asc" }, take: 1, select: { path: true, altEn: true, altAr: true } } },
      },
    },
  },
} as const;

export type OrderRow = NonNullable<Awaited<ReturnType<typeof findOrder>>>;

function findOrder(orderNumber: string) {
  return prisma.order.findUnique({ where: { orderNumber }, select: { ...ORDER_SELECT, userId: true } });
}

/** The order if it belongs to this user, otherwise null, so pages can 404 alike (FR-024). */
export async function readOrderForOwner(userId: string, orderNumber: string): Promise<OrderRow | null> {
  const order = await findOrder(orderNumber);
  return order && order.userId === userId ? order : null;
}

/** The user's orders, newest first, for "My orders" (FR-024a). */
export async function listOrders(userId: string) {
  return prisma.order.findMany({
    where: { userId },
    orderBy: [{ placedAt: "desc" }, { id: "desc" }],
    select: { orderNumber: true, status: true, currency: true, totalMinor: true, deliveryDate: true, placedAt: true },
  });
}

export type OrderListRow = Awaited<ReturnType<typeof listOrders>>[number];

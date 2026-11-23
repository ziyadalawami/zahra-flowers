import "server-only";
import { randomInt, randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { cardPaymentAllowed, paymentDeadline, type PaymentMethodValue } from "@/lib/payments/payment-rules";
import { evaluateCouponById } from "@/lib/coupons/coupon-store";
import type { CouponRefusalReason } from "@/lib/coupons/coupon-rules";
import { env } from "@/lib/env";
import type { AppLocale } from "@/i18n/routing";
import { takeStock } from "@/lib/catalog/stock-store";
import type { CheckoutDetails } from "./checkout-schema";
import { OPEN_ORDER_STATUSES } from "./order-status";
import {
  deliveryWindow,
  isDeliveryDateAllowed,
  isoDateToUtcDate,
  storeDateTime,
  utcDateToIsoDate,
  type IsoDate,
} from "./delivery-date";
import { slotStatus, type DeliverySlotKeyValue, type SlotStatus } from "./delivery-slots";
import {
  diffReviewedCart,
  diffReviewedCoupon,
  diffReviewedDelivery,
  generateOrderNumber,
  orderLimitError,
  type OrderLimitError,
  type ReviewedCart,
  type ReviewedCoupon,
} from "./order-rules";
import type { CheckoutChanges } from "./action-state";
import { orderTotals } from "./order-pricing";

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

export type CheckoutDraftView = Omit<CheckoutDetails, "deliveryDate" | "deliverySlot"> & {
  checkoutKey: string;
  deliveryDate: IsoDate;
  /** Null for drafts from before 012 or after a slot refusal (research R5): choose one again. */
  deliverySlot: DeliverySlotKeyValue | null;
  /** The applied coupon, re-evaluated on every render (specs/018-discount-coupons research R5). */
  couponId: string | null;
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
    deliverySlot: draft.deliverySlot,
    giftMessage: draft.giftMessage,
    couponId: draft.couponId,
  };
}

/**
 * Saves validated details (research R1). The checkout key is created once and kept across edits,
 * so every tab reviewing this draft places the same order. Then removes a batch of expired drafts.
 * The applied coupon is left alone, so editing the details keeps it (specs/018-discount-coupons
 * research R5).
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
    deliverySlot: details.deliverySlot,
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

/**
 * Forgets the draft's slot after "Place order" found it unavailable, so the details form asks for
 * another (specs/012-delivery-slots-fee FR-008, research R5). Separate from `placeOrder`, whose
 * transaction must write nothing when it refuses.
 */
export async function clearDraftSlot(userId: string, checkoutKey: string): Promise<void> {
  await prisma.checkoutDraft.updateMany({ where: { userId, checkoutKey }, data: { deliverySlot: null } });
}

/** The counts behind the order limits (FR-020a), for the notice shown before the form. */
export async function readOrderLimits(userId: string, today: IsoDate): Promise<{ openCount: number; todayCount: number }> {
  const [openCount, todayCount] = await Promise.all([
    prisma.order.count({ where: { userId, status: { in: [...OPEN_ORDER_STATUSES] } } }),
    prisma.order.count({ where: { userId, placedOnStoreDate: isoDateToUtcDate(today) } }),
  ]);
  return { openCount, todayCount };
}

export type PlaceOrderInput = {
  userId: string;
  locale: AppLocale;
  checkoutKey: string;
  reviewed: ReviewedCart;
  now: Date;
  /** Chosen on the review page (specs/015-card-payments FR-001). A repeat keeps the first choice. */
  paymentMethod: PaymentMethodValue;
};

export type PlaceOrderResult =
  | {
      ok: true;
      orderId: string;
      orderNumber: string;
      repeated: boolean;
      /** The saved order's method: a repeated "Place order" returns the first one's. */
      paymentMethod: PaymentMethodValue;
      /** Products this order sold out (specs/011-product-inventory research R10). */
      soldOut: string[];
    }
  | { ok: false; error: "draftMissing" | "deliveryDateUnavailable" | "cartEmpty" | OrderLimitError }
  /** Card payment can't take this total: 0 or below the provider minimum (018 FR-017, R10). */
  | { ok: false; error: "cardNotAllowed" }
  /** The slot is full, switched off or too late for today: nothing was written (012 FR-008). */
  | { ok: false; error: "slotUnavailable"; reason: Exclude<SlotStatus, "available"> }
  /** Too little stock for these products: nothing was written (FR-014, FR-019). */
  | { ok: false; error: "stockShort"; productIds: string[] }
  | { ok: false; error: "cartChanged"; changes: CheckoutChanges };

/**
 * Every order for one slot waits on that slot's row lock (step 5), so placements of the same slot
 * run one after another. Prisma's defaults (2 s to get a connection, 5 s in all) fail the later
 * ones of a busy moment with P2028 although nothing is wrong; these limits let them queue and still
 * end a stuck transaction (011 SC-001: ten customers on the last unit).
 */
const PLACE_ORDER_TRANSACTION = { maxWait: 10_000, timeout: 30_000 } as const;

/**
 * Places the order in one transaction (FR-019, research R5). Any failure writes nothing. In order
 * (specs/012-delivery-slots-fee contracts/routes-and-actions.md "placeOrder order of checks"):
 *
 * 1. lock the user row; return an existing order for this checkout key (FR-020);
 * 2. the draft, which must have a slot;
 * 3. the delivery date (FR-012) and 4. the order limits (FR-020a);
 * 5. lock the delivery settings (`FOR SHARE`) and the slot row (`FOR UPDATE`), so the fee and the
 *    slot can't change and two customers can't take the slot's last place (012 research R4);
 * 6. the slot must be available for the date, counted inside the transaction (012 FR-007);
 * 6a. lock the draft's coupon (`FOR UPDATE`) and evaluate it with uses counted inside the
 *    transaction, so two customers can't take its last use (specs/018-discount-coupons R3);
 * 7. the reviewed coupon first, then the cart, total and delivery fee and times (FR-018, 012
 *    FR-014, research R7; 018 research R6); card payment must be possible for the total (018 R10);
 * 8. take the units from stock (specs/011-product-inventory research R3, product rows locked);
 * 9. create the order with copied names, prices, amounts, slot times and coupon terms, empty the
 *    cart and delete the draft.
 *
 * Lock order is always user → settings → slot → coupon → products.
 */
export async function placeOrder({
  userId,
  locale,
  checkoutKey,
  reviewed,
  now,
  paymentMethod,
}: PlaceOrderInput): Promise<PlaceOrderResult> {
  return prisma.$transaction(
    async (tx): Promise<PlaceOrderResult> => {
      // Parameterized raw SQL (constitution VI): Prisma has no SELECT … FOR UPDATE.
      await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;

      const existing = await tx.order.findUnique({
        where: { checkoutKey },
        select: { id: true, orderNumber: true, userId: true, paymentMethod: true },
      });
      if (existing && existing.userId === userId) {
        return {
          ok: true,
          orderId: existing.id,
          orderNumber: existing.orderNumber,
          repeated: true,
          paymentMethod: existing.paymentMethod,
          soldOut: [],
        };
      }

      const draft = await tx.checkoutDraft.findFirst({
        where: { userId, checkoutKey, updatedAt: { gte: draftFreshAfter(now.getTime()) } },
      });
      // A draft without a slot (from before 012, or after a refusal) goes back to the form.
      const slotKey = draft?.deliverySlot;
      if (!draft || !slotKey) {
        return { ok: false, error: "draftMissing" };
      }

      const slots = await tx.deliverySlot.findMany({
        orderBy: { position: "asc" },
        select: { key: true, startMinute: true, endMinute: true, capacity: true, enabled: true },
      });
      const window = deliveryWindow(now, env.STORE_TIME_ZONE, slots);
      const deliveryDate = utcDateToIsoDate(draft.deliveryDate);
      if (!isDeliveryDateAllowed(deliveryDate, window)) {
        return { ok: false, error: "deliveryDateUnavailable" };
      }

      const today = isoDateToUtcDate(window.today);
      // Open orders: Pending, Preparing and Out for delivery (specs/013-order-tracking-cancel FR-022).
      const [openCount, todayCount] = await Promise.all([
        tx.order.count({ where: { userId, status: { in: [...OPEN_ORDER_STATUSES] } } }),
        tx.order.count({ where: { userId, placedOnStoreDate: today } }),
      ]);
      const limit = orderLimitError({ openCount, todayCount });
      if (limit) {
        return { ok: false, error: limit };
      }

      // Parameterized raw SQL (constitution VI): Prisma has no FOR SHARE / FOR UPDATE.
      const [settings] = await tx.$queryRaw<{ fee_minor: number }[]>`
        SELECT "fee_minor" FROM "delivery_settings" WHERE "id" = 1 FOR SHARE`;
      const [slotRow] = await tx.$queryRaw<
        { start_minute: number; end_minute: number; capacity: number; enabled: boolean }[]
      >`SELECT "start_minute", "end_minute", "capacity", "enabled" FROM "delivery_slots"
        WHERE "key" = ${slotKey}::"DeliverySlotKey" FOR UPDATE`;
      if (!settings || !slotRow) throw new Error("Delivery settings are missing: run the migrations");
      const slot = {
        key: slotKey,
        startMinute: slotRow.start_minute,
        endMinute: slotRow.end_minute,
        capacity: slotRow.capacity,
        enabled: slotRow.enabled,
      };
      const booked = await tx.order.count({
        where: { deliveryDate: draft.deliveryDate, deliverySlot: slotKey, status: { not: "CANCELLED" } },
      });
      const status = slotStatus({ date: deliveryDate, slot, now: storeDateTime(now, env.STORE_TIME_ZONE), booked });
      if (status !== "available") {
        return { ok: false, error: "slotUnavailable", reason: status };
      }

      // Step 6a (specs/018-discount-coupons research R3). Parameterized raw SQL (constitution VI).
      if (draft.couponId) {
        await tx.$queryRaw`SELECT "id" FROM "coupons" WHERE "id" = ${draft.couponId} FOR UPDATE`;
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

      const priced = lines.map((line) => ({ unitPriceMinor: line.product.priceMinor, quantity: line.quantity }));
      const subtotalMinor = orderTotals({ lines: priced, deliveryFeeMinor: 0 }).subtotalMinor;
      // The coupon under its lock, with uses counted inside the transaction (018 research R2, R3).
      const evaluated = draft.couponId
        ? await evaluateCouponById({ couponId: draft.couponId, userId, subtotalMinor, now, db: tx })
        : null;
      const evaluation = evaluated?.evaluation ?? null;
      const appliedCoupon = evaluated?.coupon && evaluation?.ok ? evaluated.coupon : null;
      const liveCoupon: ReviewedCoupon | null =
        appliedCoupon && evaluation?.ok ? { couponId: appliedCoupon.id, discountMinor: evaluation.discountMinor } : null;
      const liveRefusal: CouponRefusalReason | null = evaluation && !evaluation.ok ? evaluation.reason : null;

      // One calculation for the comparison and the stored amounts, with the locked fee and the
      // live discount, so both totals include them (012 research R6, R7; 018 research R4).
      const totals = orderTotals({
        lines: priced,
        deliveryFeeMinor: settings.fee_minor,
        discountMinor: liveCoupon?.discountMinor ?? 0,
      });
      const live: ReviewedCart = {
        lines: lines.map((line) => ({ slug: line.product.slug, quantity: line.quantity, unitPriceMinor: line.product.priceMinor })),
        totalMinor: totals.totalMinor,
        delivery: { feeMinor: settings.fee_minor, slot: slotKey, startMinute: slot.startMinute, endMinute: slot.endMinute },
        coupon: liveCoupon,
      };
      // The coupon is compared first: when it differs, it explains a different total, so the cart
      // comparison then looks at the lines only (018 research R6).
      const couponChanged = diffReviewedCoupon(reviewed.coupon, liveCoupon, liveRefusal);
      const diff = diffReviewedCart(reviewed, couponChanged ? { ...live, totalMinor: reviewed.totalMinor } : live);
      const deliveryDiff = diffReviewedDelivery(reviewed.delivery, live.delivery);
      if (diff || deliveryDiff || couponChanged) {
        const changes = diff
          ? await localizeChanges(tx, diff, locale)
          : { removed: [], added: [], quantityChanged: [], priceChanged: [] };
        return {
          ok: false,
          error: "cartChanged",
          changes: { ...changes, ...deliveryDiff, ...(couponChanged ? { couponChanged } : {}) },
        };
      }

      // A forged card post can't open a payment the provider would refuse (018 FR-017, R10).
      if (paymentMethod === "CARD" && !cardPaymentAllowed(totals.totalMinor, env.STORE_CURRENCY)) {
        return { ok: false, error: "cardNotAllowed" };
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
          subtotalMinor: totals.subtotalMinor,
          deliveryFeeMinor: totals.deliveryFeeMinor,
          totalMinor: totals.totalMinor,
          // The coupon and a copy of its terms (specs/018-discount-coupons research R7).
          discountMinor: totals.discountMinor,
          ...(appliedCoupon
            ? {
                couponId: appliedCoupon.id,
                couponCode: appliedCoupon.code,
                couponKind: appliedCoupon.kind,
                couponPercent: appliedCoupon.percent,
                couponAmountMinor: appliedCoupon.amountMinor,
                couponMaxDiscountMinor: appliedCoupon.maxDiscountMinor,
              }
            : {}),
          recipientName: draft.recipientName,
          recipientPhone: draft.recipientPhone,
          recipientIsBuyer: draft.recipientIsBuyer,
          addressStreet: draft.addressStreet,
          addressArea: draft.addressArea,
          addressCity: draft.addressCity,
          addressNotes: draft.addressNotes,
          deliveryDate: draft.deliveryDate,
          deliverySlot: slotKey,
          slotStartMinute: slot.startMinute,
          slotEndMinute: slot.endMinute,
          giftMessage: draft.giftMessage,
          // The review page's language, for every email about this order (014 FR-008).
          locale,
          placedAt: now,
          placedOnStoreDate: today,
          // A card order is placed Unpaid and held for 30 minutes (specs/015-card-payments FR-004,
          // FR-014, clarification Q1); a cash order has no deadline.
          paymentMethod,
          paymentStatus: "UNPAID",
          paymentDeadline: paymentMethod === "CARD" ? paymentDeadline(now) : null,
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

      return {
        ok: true,
        orderId: order.id,
        orderNumber: order.orderNumber,
        repeated: false,
        paymentMethod,
        soldOut: taken.soldOut,
      };
    },
    PLACE_ORDER_TRANSACTION,
  );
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
  subtotalMinor: true,
  deliveryFeeMinor: true,
  totalMinor: true,
  // specs/018-discount-coupons FR-016.
  discountMinor: true,
  couponCode: true,
  recipientName: true,
  recipientPhone: true,
  recipientIsBuyer: true,
  addressStreet: true,
  addressArea: true,
  addressCity: true,
  addressNotes: true,
  deliveryDate: true,
  deliverySlot: true,
  slotStartMinute: true,
  slotEndMinute: true,
  giftMessage: true,
  placedAt: true,
  // specs/015-card-payments data-model.md: the payment, and the latest decline for its reason.
  paymentMethod: true,
  paymentStatus: true,
  paidAt: true,
  paymentDeadline: true,
  paymentReference: true,
  refundState: true,
  refundedAt: true,
  paymentAttempts: {
    where: { status: "FAILED" },
    orderBy: { updatedAt: "desc" },
    take: 1,
    select: { failureCode: true },
  },
  items: {
    orderBy: { position: "asc" },
    select: {
      nameEn: true,
      nameAr: true,
      unitPriceMinor: true,
      quantity: true,
      product: {
        select: {
          // The order page's review links (specs/017-product-reviews research R14).
          id: true,
          slug: true,
          images: { orderBy: { position: "asc" }, take: 1, select: { path: true, altEn: true, altAr: true } },
        },
      },
    },
  },
} as const;

export type OrderRow = NonNullable<Awaited<ReturnType<typeof findOrder>>>;

/**
 * The customer's read also loads the status history for the timeline
 * (specs/013-order-tracking-cancel FR-006, research R5); the admin page reads it separately.
 */
function findOrder(orderNumber: string) {
  return prisma.order.findUnique({
    where: { orderNumber },
    select: {
      ...ORDER_SELECT,
      userId: true,
      statusChanges: {
        orderBy: { changedAt: "asc" },
        select: { fromStatus: true, toStatus: true, changedAt: true, actor: true },
      },
    },
  });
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
    select: {
      orderNumber: true,
      status: true,
      currency: true,
      totalMinor: true,
      discountMinor: true,
      couponCode: true,
      deliveryDate: true,
      deliverySlot: true,
      slotStartMinute: true,
      slotEndMinute: true,
      placedAt: true,
      paymentMethod: true,
      paymentStatus: true,
      paymentDeadline: true,
    },
  });
}

export type OrderListRow = Awaited<ReturnType<typeof listOrders>>[number];

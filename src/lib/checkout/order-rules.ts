import { z } from "zod";
import { MAX_CART_LINES, MAX_QUANTITY_PER_PRODUCT } from "@/lib/cart/cart-rules";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "@/lib/catalog/slug";
import type { CouponRefusalReason } from "@/lib/coupons/coupon-rules";
import { DELIVERY_SLOT_KEYS } from "./delivery-slots";

/**
 * Order rules as plain functions (specs/007-checkout research R4, R6; FR-020a, FR-022): order
 * numbers, the reviewed-cart comparison and the order limits. No Next or Prisma imports.
 */

/** Crockford Base32 without I, L, O and U, so a number can be read aloud (research R4). */
export const ORDER_NUMBER_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const ORDER_NUMBER_LENGTH = 8;
/** Kept in step with the `orders_number_format` CHECK in the migration. */
export const ORDER_NUMBER_PATTERN = /^[0-9A-HJKMNP-TV-Z]{8}$/;

/**
 * At most this many open orders (Pending, Preparing or Out for delivery) per account
 * (specs/007-checkout FR-020a; specs/013-order-tracking-cancel clarification, FR-022).
 */
export const MAX_OPEN_ORDERS = 5;
/** At most this many orders per account per store calendar day (FR-020a). */
export const MAX_ORDERS_PER_DAY = 10;

/** A random order number; `randomInt(max)` returns an integer in [0, max) (`crypto.randomInt`). */
export function generateOrderNumber(randomInt: (max: number) => number): string {
  let number = "";
  for (let i = 0; i < ORDER_NUMBER_LENGTH; i += 1) {
    number += ORDER_NUMBER_ALPHABET[randomInt(ORDER_NUMBER_ALPHABET.length)];
  }
  return number;
}

/** "K7MQ4T9D" → "K7MQ-4T9D". */
export function formatOrderNumber(number: string): string {
  return `${number.slice(0, 4)}-${number.slice(4)}`;
}

/** An order number from a URL segment (any case, dash optional), or null if it can't be one. */
export function parseOrderNumberParam(value: string): string | null {
  const number = value.toUpperCase().replace("-", "");
  return ORDER_NUMBER_PATTERN.test(number) ? number : null;
}

/**
 * An order number typed into the admin search (specs/008-admin-panel research R12): spaces and
 * dashes removed, any case, and the look-alike letters read as the digits the alphabet uses
 * (I and L as 1, O as 0, Crockford decoding). Null if it can't be an order number. Customer
 * URLs keep using `parseOrderNumberParam`.
 */
export function normalizeOrderNumberInput(raw: string): string | null {
  const number = raw
    .replace(/[\s-]+/g, "")
    .toUpperCase()
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0");
  return ORDER_NUMBER_PATTERN.test(number) ? number : null;
}

const reviewedLineSchema = z.object({
  slug: z.string().max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN),
  quantity: z.number().int().min(1).max(MAX_QUANTITY_PER_PRODUCT),
  unitPriceMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});

const minuteOfDay = z.number().int().min(0).max(1440);

/** The fee and slot times the customer reviewed (specs/012-delivery-slots-fee research R7). */
const reviewedDeliverySchema = z.object({
  feeMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  slot: z.enum(DELIVERY_SLOT_KEYS),
  startMinute: minuteOfDay,
  endMinute: minuteOfDay,
});

export type ReviewedDelivery = z.infer<typeof reviewedDeliverySchema>;

/** The coupon the customer reviewed, if any (specs/018-discount-coupons research R6). */
const reviewedCouponSchema = z.object({
  couponId: z.string().min(1).max(64),
  discountMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
});

export type ReviewedCoupon = z.infer<typeof reviewedCouponSchema>;

/**
 * The cart as the customer reviewed it, sent back with "Place order" (research R6). Its
 * `totalMinor` includes the delivery fee (012 research R7) and the coupon discount
 * (specs/018-discount-coupons research R6).
 */
export const reviewedCartSchema = z.object({
  lines: z.array(reviewedLineSchema).max(MAX_CART_LINES),
  totalMinor: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  delivery: reviewedDeliverySchema,
  coupon: reviewedCouponSchema.nullable(),
});

export type ReviewedCart = z.infer<typeof reviewedCartSchema>;

/** Parses the hidden `reviewedLines` field, or null when it is missing or malformed. */
export function parseReviewedCart(value: unknown): ReviewedCart | null {
  if (typeof value !== "string" || value === "") return null;
  let json: unknown;
  try {
    json = JSON.parse(value);
  } catch {
    return null;
  }
  const result = reviewedCartSchema.safeParse(json);
  return result.success ? result.data : null;
}

export type CartChanges = {
  removed: string[];
  added: string[];
  quantityChanged: string[];
  priceChanged: string[];
};

/**
 * Compares the reviewed cart with the live one (FR-018). Null when they match; otherwise the
 * slugs in each group. A different total with matching lines is still a change (FR-015a: the
 * confirmation was for that total). The snapshot is only compared, never charged.
 */
export function diffReviewedCart(
  reviewed: Pick<ReviewedCart, "lines" | "totalMinor">,
  live: Pick<ReviewedCart, "lines" | "totalMinor">,
): CartChanges | null {
  const changes: CartChanges = { removed: [], added: [], quantityChanged: [], priceChanged: [] };
  const liveBySlug = new Map(live.lines.map((line) => [line.slug, line]));
  const reviewedSlugs = new Set(reviewed.lines.map((line) => line.slug));

  for (const line of reviewed.lines) {
    const current = liveBySlug.get(line.slug);
    if (!current) {
      changes.removed.push(line.slug);
      continue;
    }
    if (current.quantity !== line.quantity) changes.quantityChanged.push(line.slug);
    if (current.unitPriceMinor !== line.unitPriceMinor) changes.priceChanged.push(line.slug);
  }
  for (const line of live.lines) {
    if (!reviewedSlugs.has(line.slug)) changes.added.push(line.slug);
  }

  const changed =
    changes.removed.length + changes.added.length + changes.quantityChanged.length + changes.priceChanged.length > 0 ||
    reviewed.totalMinor !== live.totalMinor;
  return changed ? changes : null;
}

/** Why the coupon differs from the one reviewed: its refusal reason, or `changed`. */
export type CouponChange = CouponRefusalReason | "changed";

/**
 * Compares the reviewed coupon with the live one (specs/018-discount-coupons FR-012, research R6).
 * Null when both are absent, or the same coupon gives the same discount; a staff edit that leaves
 * the discount unchanged is not a change. `liveRefusal` is why the draft's coupon doesn't apply
 * now, when it doesn't. Run it before `diffReviewedCart`: a coupon change explains a different
 * total, so the cart diff then compares lines only.
 */
export function diffReviewedCoupon(
  reviewed: ReviewedCoupon | null,
  live: ReviewedCoupon | null,
  liveRefusal: CouponRefusalReason | null = null,
): CouponChange | null {
  if (reviewed === null && live === null) return null;
  if (reviewed && live && reviewed.couponId === live.couponId && reviewed.discountMinor === live.discountMinor) return null;
  if (reviewed && live === null) return liveRefusal ?? "changed";
  return "changed";
}

export type DeliveryChanges = { feeChanged: boolean; slotTimesChanged: boolean };

/**
 * Compares the reviewed delivery fee and slot times with the live ones (012 FR-014, research R7).
 * Null when they match. The slot key itself comes from the draft, so it can't differ here.
 */
export function diffReviewedDelivery(reviewed: ReviewedDelivery, live: ReviewedDelivery): DeliveryChanges | null {
  const feeChanged = reviewed.feeMinor !== live.feeMinor;
  const slotTimesChanged = reviewed.startMinute !== live.startMinute || reviewed.endMinute !== live.endMinute;
  return feeChanged || slotTimesChanged ? { feeChanged, slotTimesChanged } : null;
}

export type OrderLimitError = "pendingLimit" | "dailyLimit";

/**
 * Which limit, if any, stops another order (FR-020a). The open-orders limit (reason `pendingLimit`,
 * kept from 007) is reported first.
 */
export function orderLimitError({
  openCount,
  todayCount,
}: {
  openCount: number;
  todayCount: number;
}): OrderLimitError | null {
  if (openCount >= MAX_OPEN_ORDERS) return "pendingLimit";
  if (todayCount >= MAX_ORDERS_PER_DAY) return "dailyLimit";
  return null;
}

import { z } from "zod";
import { normalizeCouponCode } from "@/lib/coupons/coupon-rules";
import { isRealIsoDate, type IsoDate } from "@/lib/checkout/delivery-date";
import { parseSlotParam, type SlotParam } from "@/lib/checkout/delivery-slots";
import { ORDER_STATUSES, type OrderStatusValue } from "@/lib/checkout/order-status";

/**
 * Order status rules for the admin panel (specs/008-admin-panel FR-018, FR-020, data-model.md
 * "Order status transitions", research R12, R13). Pure. The statuses and their stock rules are shared
 * with the storefront in `@/lib/checkout/order-status` (specs/013-order-tracking-cancel R3).
 */

export const ORDERS_PER_PAGE = 25;
const MAX_ORDER_QUERY_LENGTH = 20;

/** Any status can change to any different one, after a confirmation (spec Edge Cases). */
export function canChangeStatus(from: OrderStatusValue, to: OrderStatusValue): boolean {
  return from !== to;
}

const orderStatus = z.enum(ORDER_STATUSES);

export const orderStatusInputSchema = z
  .object({
    orderId: z.string().min(1).max(100),
    expectedStatus: orderStatus,
    newStatus: orderStatus,
    intent: z.enum(["review", "confirm"]),
    /**
     * "Notify the customer by email" (specs/014-order-emails FR-005a, research R12): a native
     * checkbox, so it is absent when unticked. Read only for `confirm`.
     */
    notifyCustomer: z.literal("1").optional(),
  })
  .refine((input) => canChangeStatus(input.expectedStatus, input.newStatus), {
    path: ["newStatus"],
    message: "statusUnchanged",
  });

export type OrderStatusInput = z.infer<typeof orderStatusInputSchema>;

/** The order list's query string; each invalid value falls back to its default (research R12). */
export const orderListQuerySchema = z.object({
  status: orderStatus.optional().catch(undefined),
  q: z
    .string()
    .trim()
    .min(1)
    .max(MAX_ORDER_QUERY_LENGTH)
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(1).catch(1).default(1),
  /** Delivery date, `YYYY-MM-DD` (specs/012-delivery-slots-fee FR-023). */
  date: z
    .string()
    .refine(isRealIsoDate)
    .transform((value) => value as IsoDate)
    .optional()
    .catch(undefined),
  /** A slot (`morning`…) or `none` for orders placed before slots existed. */
  slot: z
    .string()
    .refine((value) => value === "none" || parseSlotParam(value) !== null)
    .transform((value) => value as SlotParam | "none")
    .optional()
    .catch(undefined),
  /** Payment status (specs/015-card-payments FR-021). */
  payment: z.enum(["paid", "unpaid", "failed"]).optional().catch(undefined),
  /** A coupon code (specs/018-discount-coupons FR-019a); invalid codes are dropped. */
  coupon: z
    .string()
    .transform((value, context) => {
      const code = normalizeCouponCode(value);
      if (!code) {
        context.addIssue({ code: "custom", message: "coupon" });
        return z.NEVER;
      }
      return code;
    })
    .optional()
    .catch(undefined),
});

export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

/**
 * Whether restoring a cancelled order puts its slot over capacity (specs/012-delivery-slots-fee
 * FR-022, data-model §6): the restore is allowed, but the confirm step warns. `booked` counts the
 * slot's other non-cancelled orders on the order's date.
 */
export function slotOverflowOnRestore({
  from,
  to,
  hasSlot,
  booked,
  capacity,
}: {
  from: OrderStatusValue;
  to: OrderStatusValue;
  hasSlot: boolean;
  booked: number;
  capacity: number;
}): boolean {
  return from === "CANCELLED" && to !== "CANCELLED" && hasSlot && booked >= capacity;
}

export type CouponRestoreReason = "disabled" | "expired" | "overTotal" | "overCustomer";

/**
 * Whether restoring a cancelled order would bring back a coupon use the coupon can no longer give
 * (specs/018-discount-coupons research R12): the restore is allowed, the order keeps its copied
 * discount, but the confirm step warns. `totalUses` and `customerUses` count the coupon's other
 * live orders (the cancelled one isn't among them).
 */
export function couponRestoreWarning({
  from,
  to,
  coupon,
  totalUses,
  customerUses,
  today,
}: {
  from: OrderStatusValue;
  to: OrderStatusValue;
  coupon: { enabled: boolean; expiresOn: IsoDate; usageLimit: number; perCustomerLimit: number } | null;
  totalUses: number;
  customerUses: number;
  today: IsoDate;
}): CouponRestoreReason | null {
  if (from !== "CANCELLED" || to === "CANCELLED" || !coupon) return null;
  if (!coupon.enabled) return "disabled";
  if (coupon.expiresOn < today) return "expired";
  if (totalUses + 1 > coupon.usageLimit) return "overTotal";
  if (customerUses + 1 > coupon.perCustomerLimit) return "overCustomer";
  return null;
}

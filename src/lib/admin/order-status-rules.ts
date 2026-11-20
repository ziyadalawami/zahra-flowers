import { z } from "zod";
import { isRealIsoDate, type IsoDate } from "@/lib/checkout/delivery-date";
import { parseSlotParam, type SlotParam } from "@/lib/checkout/delivery-slots";

/**
 * Order status rules for the admin panel (specs/008-admin-panel FR-018, FR-020, data-model.md
 * "Order status transitions", research R12, R13). Pure.
 */

export const ORDER_STATUSES = ["PENDING", "DELIVERED", "CANCELLED"] as const;
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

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
});

export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

/** The message key for a status (`admin.orders.status.pending`). */
export function orderStatusKey(status: OrderStatusValue): Lowercase<OrderStatusValue> {
  return status.toLowerCase() as Lowercase<OrderStatusValue>;
}

/**
 * What a status change does to stock (specs/011-product-inventory FR-016–FR-018, research R7,
 * data-model §4). `stockHeld` says whether the order's units are out of stock now.
 *
 * - Pending → Cancelled returns them (`release`).
 * - Delivered → Cancelled doesn't: the flowers left the shop (clarified Q1).
 * - Cancelled → Pending or Delivered takes them again (`take`) unless they were never returned.
 * - Pending ↔ Delivered changes nothing.
 */
export type StockEffect = "release" | "take" | "none";

type StockTransition = { from: OrderStatusValue; to: OrderStatusValue; stockHeld: boolean };

export function stockEffect({ from, to, stockHeld }: StockTransition): StockEffect {
  if (to === "CANCELLED" && from === "PENDING") return stockHeld ? "release" : "none";
  if (from === "CANCELLED" && to !== "CANCELLED") return stockHeld ? "none" : "take";
  return "none";
}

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

/** Whether the units are out of stock after the change. */
export function stockHeldAfter(transition: StockTransition): boolean {
  const effect = stockEffect(transition);
  if (effect === "release") return false;
  if (effect === "take") return true;
  return transition.stockHeld;
}

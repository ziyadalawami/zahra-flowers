/**
 * Order status rules shared by the storefront and the admin panel
 * (specs/013-order-tracking-cancel research R3, R5, data-model §4–§6). Pure.
 */

/** Every status, in progress order (FR-001). */
export const ORDER_STATUSES = ["PENDING", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"] as const;
export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

/** Orders still on their way to the recipient; the 5-orders limit counts these (FR-002, FR-022). */
export const OPEN_ORDER_STATUSES = ["PENDING", "PREPARING", "OUT_FOR_DELIVERY"] as const satisfies readonly OrderStatusValue[];

/** The customer timeline's steps (FR-006). Pending is shown as "Placed". */
export const TIMELINE_STEPS = ["PENDING", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const satisfies readonly OrderStatusValue[];
export type TimelineStepStatus = (typeof TIMELINE_STEPS)[number];

const STATUS_KEYS = {
  PENDING: "pending",
  PREPARING: "preparing",
  OUT_FOR_DELIVERY: "outForDelivery",
  DELIVERED: "delivered",
  CANCELLED: "cancelled",
} as const satisfies Record<OrderStatusValue, string>;

export type OrderStatusKey = (typeof STATUS_KEYS)[OrderStatusValue];

/** The message key for a status (`orders.status.outForDelivery`). */
export function orderStatusKey(status: OrderStatusValue): OrderStatusKey {
  return STATUS_KEYS[status];
}

/**
 * What a status change does to stock (specs/011-product-inventory FR-016–FR-018, research R7;
 * specs/013-order-tracking-cancel clarification, data-model §4). `stockHeld` says whether the
 * order's units are out of stock now.
 *
 * - Pending → Cancelled returns them (`release`), whether staff or the customer cancels.
 * - Preparing, Out for delivery or Delivered → Cancelled doesn't: the flowers are cut, arranged or
 *   gone, so they can't be resold.
 * - Cancelled → any other status takes them again (`take`) unless they were never returned.
 * - Moves among Pending, Preparing, Out for delivery and Delivered change nothing.
 */
export type StockEffect = "release" | "take" | "none";

export type StockTransition = { from: OrderStatusValue; to: OrderStatusValue; stockHeld: boolean };

export function stockEffect({ from, to, stockHeld }: StockTransition): StockEffect {
  if (to === "CANCELLED" && from === "PENDING") return stockHeld ? "release" : "none";
  if (from === "CANCELLED" && to !== "CANCELLED") return stockHeld ? "none" : "take";
  return "none";
}

/** Whether the units are out of stock after the change. */
export function stockHeldAfter(transition: StockTransition): boolean {
  const effect = stockEffect(transition);
  if (effect === "release") return false;
  if (effect === "take") return true;
  return transition.stockHeld;
}

/** The staff confirmation's stock sentence for a change, or null when none applies (FR-019). */
export type StockNote = "stockRelease" | "stockTake" | "stockNoRestock";

export function cancelStockNote(transition: StockTransition): StockNote | null {
  const effect = stockEffect(transition);
  if (effect === "release") return "stockRelease";
  if (effect === "take") return "stockTake";
  const { from, to, stockHeld } = transition;
  if (to === "CANCELLED" && from !== "PENDING" && from !== "CANCELLED" && stockHeld) return "stockNoRestock";
  return null;
}

/** Customers may cancel their own order only while it is Pending (FR-012). */
export function canCustomerCancel(status: OrderStatusValue): boolean {
  return status === "PENDING";
}

/** SYSTEM: the store cancelling an unpaid card order at its deadline (specs/015-card-payments R9). */
export type StatusChangeActorValue = "STAFF" | "CUSTOMER" | "SYSTEM";

export type RecordedStatusChange = {
  fromStatus: OrderStatusValue;
  toStatus: OrderStatusValue;
  changedAt: Date;
  actor: StatusChangeActorValue;
};

export type TimelineStepState = "done" | "current" | "upcoming";

export type OrderTimeline = {
  steps: { status: TimelineStepStatus; state: TimelineStepState; at: Date | null }[];
  /** `unpaid`: cancelled automatically because the card payment wasn't made in time (015 FR-014). */
  cancelled: null | { at: Date | null; by: "customer" | "store" | "unpaid" | null };
};

function isTimelineStep(status: OrderStatusValue): status is TimelineStepStatus {
  return (TIMELINE_STEPS as readonly OrderStatusValue[]).includes(status);
}

/**
 * The customer timeline, derived from the placement time and the recorded changes
 * (FR-006–FR-009, research R5, data-model §6). Nothing is invented: a step entered without a
 * recorded change has no time, and a cancellation without a record has no time and no "by".
 */
export function buildOrderTimeline({
  placedAt,
  status,
  changes,
}: {
  placedAt: Date;
  status: OrderStatusValue;
  changes: readonly RecordedStatusChange[];
}): OrderTimeline {
  const ordered = [...changes].sort((a, b) => a.changedAt.getTime() - b.changedAt.getTime());
  const latestInto = (target: OrderStatusValue) => ordered.findLast((change) => change.toStatus === target) ?? null;

  const cancelChange = status === "CANCELLED" ? latestInto("CANCELLED") : null;
  let reached: TimelineStepStatus = "PENDING";
  if (status === "CANCELLED") {
    if (cancelChange && isTimelineStep(cancelChange.fromStatus)) reached = cancelChange.fromStatus;
  } else if (isTimelineStep(status)) {
    reached = status;
  }
  const reachedIndex = TIMELINE_STEPS.indexOf(reached);

  const steps: OrderTimeline["steps"] = [];
  TIMELINE_STEPS.forEach((step, index) => {
    if (status === "CANCELLED" && index > reachedIndex) return;
    const state: TimelineStepState =
      index < reachedIndex ? "done" : index === reachedIndex ? (status === "CANCELLED" ? "done" : "current") : "upcoming";
    let at: Date | null = null;
    if (state !== "upcoming") {
      at = latestInto(step)?.changedAt ?? (step === "PENDING" ? placedAt : null);
    }
    steps.push({ status: step, state, at });
  });

  const cancelled: OrderTimeline["cancelled"] =
    status === "CANCELLED"
      ? {
          at: cancelChange?.changedAt ?? null,
          by: cancelChange
            ? cancelChange.actor === "CUSTOMER"
              ? "customer"
              : cancelChange.actor === "SYSTEM"
                ? "unpaid"
                : "store"
            : null,
        }
      : null;

  return { steps, cancelled };
}

/** Which wording a status email uses (specs/014-order-emails research R11, data-model.md). */
export type StatusEmailKind =
  | "preparing"
  | "outForDelivery"
  | "delivered"
  | "cancelledByCustomer"
  | "cancelledByStore"
  | "reopened"
  | "backToPending";

/**
 * Maps every possible status move to one wording, checked in this order:
 *
 * - to Cancelled: who cancelled it ("you" or "the store", never a staff member);
 * - from Cancelled to any status: "active again", with the new status;
 * - to Pending from any other status: a neutral "status updated" that never suggests a cancellation;
 * - otherwise the new status's own wording.
 */
export function statusEmailKind({
  from,
  to,
  actor,
}: {
  from: OrderStatusValue;
  to: OrderStatusValue;
  actor: StatusChangeActorValue;
}): StatusEmailKind {
  // SYSTEM (an unpaid card order at its deadline) uses the store wording (015 FR-014).
  if (to === "CANCELLED") return actor === "CUSTOMER" ? "cancelledByCustomer" : "cancelledByStore";
  if (from === "CANCELLED") return "reopened";
  switch (to) {
    case "PENDING":
      return "backToPending";
    case "PREPARING":
      return "preparing";
    case "OUT_FOR_DELIVERY":
      return "outForDelivery";
    case "DELIVERED":
      return "delivered";
  }
}

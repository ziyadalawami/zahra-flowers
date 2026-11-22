import { describe, expect, it } from "vitest";
import {
  buildOrderTimeline,
  canCustomerCancel,
  cancelStockNote,
  OPEN_ORDER_STATUSES,
  ORDER_STATUSES,
  orderStatusKey,
  stockEffect,
  stockHeldAfter,
  statusEmailKind,
  type OrderStatusValue,
  type RecordedStatusChange,
  type StatusEmailKind,
} from "@/lib/checkout/order-status";

// specs/013-order-tracking-cancel research R3, R5, data-model §4 and §6 (FR-027).

const NON_CANCELLED = ORDER_STATUSES.filter((status) => status !== "CANCELLED");

describe("statuses", () => {
  it("lists the five statuses in progress order", () => {
    expect(ORDER_STATUSES).toEqual(["PENDING", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]);
    expect(OPEN_ORDER_STATUSES).toEqual(["PENDING", "PREPARING", "OUT_FOR_DELIVERY"]);
  });

  it("maps each status to a camelCase message key", () => {
    expect(ORDER_STATUSES.map(orderStatusKey)).toEqual(["pending", "preparing", "outForDelivery", "delivered", "cancelled"]);
  });
});

describe("stockEffect and stockHeldAfter over every pair (data-model §4)", () => {
  function expected(from: OrderStatusValue, to: OrderStatusValue, stockHeld: boolean) {
    if (from === "PENDING" && to === "CANCELLED") return stockHeld ? "release" : "none";
    if (from === "CANCELLED" && to !== "CANCELLED") return stockHeld ? "none" : "take";
    return "none";
  }

  for (const from of ORDER_STATUSES) {
    for (const to of ORDER_STATUSES) {
      if (from === to) continue;
      for (const stockHeld of [true, false]) {
        it(`${from} → ${to} (held: ${stockHeld})`, () => {
          const effect = expected(from, to, stockHeld);
          expect(stockEffect({ from, to, stockHeld })).toBe(effect);
          const heldAfter = effect === "release" ? false : effect === "take" ? true : stockHeld;
          expect(stockHeldAfter({ from, to, stockHeld })).toBe(heldAfter);
        });
      }
    }
  }

  it("only cancelling a Pending order returns stock (clarification)", () => {
    for (const from of NON_CANCELLED) {
      const effect = stockEffect({ from, to: "CANCELLED", stockHeld: true });
      expect(effect, from).toBe(from === "PENDING" ? "release" : "none");
    }
  });
});

describe("canCustomerCancel (FR-012)", () => {
  it("allows only Pending", () => {
    for (const status of ORDER_STATUSES) {
      expect(canCustomerCancel(status), status).toBe(status === "PENDING");
    }
  });
});

describe("cancelStockNote (FR-019)", () => {
  it("warns that items won't go back when cancelling after Pending", () => {
    expect(cancelStockNote({ from: "PENDING", to: "CANCELLED", stockHeld: true })).toBe("stockRelease");
    for (const from of ["PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const) {
      expect(cancelStockNote({ from, to: "CANCELLED", stockHeld: true }), from).toBe("stockNoRestock");
    }
  });

  it("describes restores and stays quiet otherwise", () => {
    expect(cancelStockNote({ from: "CANCELLED", to: "PREPARING", stockHeld: false })).toBe("stockTake");
    expect(cancelStockNote({ from: "CANCELLED", to: "PENDING", stockHeld: true })).toBeNull();
    expect(cancelStockNote({ from: "PENDING", to: "PREPARING", stockHeld: true })).toBeNull();
    expect(cancelStockNote({ from: "OUT_FOR_DELIVERY", to: "DELIVERED", stockHeld: true })).toBeNull();
  });
});

describe("buildOrderTimeline (data-model §6 worked examples)", () => {
  const placedAt = new Date("2026-11-21T08:00:00Z");
  const t1 = new Date("2026-11-21T09:00:00Z");
  const t2 = new Date("2026-11-21T10:00:00Z");
  const t3 = new Date("2026-11-21T11:00:00Z");
  const change = (
    fromStatus: OrderStatusValue,
    toStatus: OrderStatusValue,
    changedAt: Date,
    actor: RecordedStatusChange["actor"] = "STAFF",
  ): RecordedStatusChange => ({ fromStatus, toStatus, changedAt, actor });
  const view = (timeline: ReturnType<typeof buildOrderTimeline>) =>
    timeline.steps.map((step) => [step.status, step.state, step.at]);

  it("a new order: Placed is current with the placement time", () => {
    const timeline = buildOrderTimeline({ placedAt, status: "PENDING", changes: [] });
    expect(view(timeline)).toEqual([
      ["PENDING", "current", placedAt],
      ["PREPARING", "upcoming", null],
      ["OUT_FOR_DELIVERY", "upcoming", null],
      ["DELIVERED", "upcoming", null],
    ]);
    expect(timeline.cancelled).toBeNull();
  });

  it("forward path: each reached step has the time it was entered", () => {
    const timeline = buildOrderTimeline({
      placedAt,
      status: "OUT_FOR_DELIVERY",
      changes: [change("PENDING", "PREPARING", t1), change("PREPARING", "OUT_FOR_DELIVERY", t2)],
    });
    expect(view(timeline)).toEqual([
      ["PENDING", "done", placedAt],
      ["PREPARING", "done", t1],
      ["OUT_FOR_DELIVERY", "current", t2],
      ["DELIVERED", "upcoming", null],
    ]);
  });

  it("a skipped step is done without a time", () => {
    const timeline = buildOrderTimeline({ placedAt, status: "OUT_FOR_DELIVERY", changes: [change("PENDING", "OUT_FOR_DELIVERY", t1)] });
    expect(view(timeline)).toEqual([
      ["PENDING", "done", placedAt],
      ["PREPARING", "done", null],
      ["OUT_FOR_DELIVERY", "current", t1],
      ["DELIVERED", "upcoming", null],
    ]);
  });

  it("a backward move: later steps are upcoming again, and the current step has its latest time", () => {
    const timeline = buildOrderTimeline({
      placedAt,
      status: "PREPARING",
      // Deliberately out of order: the function sorts by time.
      changes: [change("OUT_FOR_DELIVERY", "PREPARING", t3), change("PENDING", "PREPARING", t1), change("PREPARING", "OUT_FOR_DELIVERY", t2)],
    });
    expect(view(timeline)).toEqual([
      ["PENDING", "done", placedAt],
      ["PREPARING", "current", t3],
      ["OUT_FOR_DELIVERY", "upcoming", null],
      ["DELIVERED", "upcoming", null],
    ]);
  });

  it("cancelled by the customer from Pending", () => {
    const timeline = buildOrderTimeline({ placedAt, status: "CANCELLED", changes: [change("PENDING", "CANCELLED", t1, "CUSTOMER")] });
    expect(view(timeline)).toEqual([["PENDING", "done", placedAt]]);
    expect(timeline.cancelled).toEqual({ at: t1, by: "customer" });
  });

  it("cancelled by the store from Preparing", () => {
    const timeline = buildOrderTimeline({
      placedAt,
      status: "CANCELLED",
      changes: [change("PENDING", "PREPARING", t1), change("PREPARING", "CANCELLED", t2)],
    });
    expect(view(timeline)).toEqual([
      ["PENDING", "done", placedAt],
      ["PREPARING", "done", t1],
    ]);
    expect(timeline.cancelled).toEqual({ at: t2, by: "store" });
  });

  it("cancelled from Delivered keeps all four steps done", () => {
    const timeline = buildOrderTimeline({
      placedAt,
      status: "CANCELLED",
      changes: [change("PENDING", "DELIVERED", t1), change("DELIVERED", "CANCELLED", t2)],
    });
    expect(timeline.steps.map((step) => step.state)).toEqual(["done", "done", "done", "done"]);
    expect(timeline.cancelled).toEqual({ at: t2, by: "store" });
  });

  it("an order changed outside the panel before 008: nothing is invented", () => {
    const delivered = buildOrderTimeline({ placedAt, status: "DELIVERED", changes: [] });
    expect(view(delivered)).toEqual([
      ["PENDING", "done", placedAt],
      ["PREPARING", "done", null],
      ["OUT_FOR_DELIVERY", "done", null],
      ["DELIVERED", "current", null],
    ]);
    const cancelled = buildOrderTimeline({ placedAt, status: "CANCELLED", changes: [] });
    expect(view(cancelled)).toEqual([["PENDING", "done", placedAt]]);
    expect(cancelled.cancelled).toEqual({ at: null, by: null });
  });

  it("uses the latest cancellation after a restore and a second cancel", () => {
    const timeline = buildOrderTimeline({
      placedAt,
      status: "CANCELLED",
      changes: [
        change("PENDING", "CANCELLED", t1, "CUSTOMER"),
        change("CANCELLED", "PREPARING", t2),
        change("PREPARING", "CANCELLED", t3),
      ],
    });
    expect(timeline.steps.map((step) => step.status)).toEqual(["PENDING", "PREPARING"]);
    expect(timeline.cancelled).toEqual({ at: t3, by: "store" });
  });
});

describe("statusEmailKind over every pair and actor (specs/014-order-emails data-model)", () => {
  const expected = (from: OrderStatusValue, to: OrderStatusValue, actor: "STAFF" | "CUSTOMER"): StatusEmailKind => {
    if (to === "CANCELLED") return actor === "CUSTOMER" ? "cancelledByCustomer" : "cancelledByStore";
    if (from === "CANCELLED") return "reopened";
    return ({ PENDING: "backToPending", PREPARING: "preparing", OUT_FOR_DELIVERY: "outForDelivery", DELIVERED: "delivered" } as const)[to];
  };

  for (const from of ORDER_STATUSES) {
    for (const to of ORDER_STATUSES.filter((value) => value !== from)) {
      for (const actor of ["STAFF", "CUSTOMER"] as const) {
        it(`${from} → ${to} by ${actor}`, () => {
          expect(statusEmailKind({ from, to, actor })).toBe(expected(from, to, actor));
        });
      }
    }
  }

  it("never words a move back to Pending as a reopening unless the order was cancelled", () => {
    expect(statusEmailKind({ from: "PREPARING", to: "PENDING", actor: "STAFF" })).toBe("backToPending");
    expect(statusEmailKind({ from: "DELIVERED", to: "PENDING", actor: "STAFF" })).toBe("backToPending");
    expect(statusEmailKind({ from: "CANCELLED", to: "PENDING", actor: "STAFF" })).toBe("reopened");
  });
});

describe("SYSTEM cancellations (specs/015-card-payments FR-014)", () => {
  it("use the store's email wording", () => {
    expect(statusEmailKind({ from: "PENDING", to: "CANCELLED", actor: "SYSTEM" })).toBe("cancelledByStore");
  });

  it("show the customer that the payment wasn't made in time", () => {
    const placedAt = new Date("2026-11-22T10:00:00Z");
    const timeline = buildOrderTimeline({
      placedAt,
      status: "CANCELLED",
      changes: [{ fromStatus: "PENDING", toStatus: "CANCELLED", changedAt: new Date("2026-11-22T10:31:00Z"), actor: "SYSTEM" }],
    });
    expect(timeline.cancelled).toEqual({ at: new Date("2026-11-22T10:31:00Z"), by: "unpaid" });
  });
});

import { describe, expect, it } from "vitest";
import {
  canChangeStatus,
  ORDER_STATUSES,
  orderListQuerySchema,
  orderStatusInputSchema,
  stockEffect,
  stockHeldAfter,
} from "@/lib/admin/order-status-rules";

// specs/008-admin-panel FR-018, FR-020, research R12, R13 (FR-028: status changes are tested).

describe("canChangeStatus", () => {
  it("allows every change between two different statuses", () => {
    for (const from of ORDER_STATUSES) {
      for (const to of ORDER_STATUSES) {
        expect(canChangeStatus(from, to), `${from} → ${to}`).toBe(from !== to);
      }
    }
  });
});

describe("orderStatusInputSchema", () => {
  const valid = { orderId: "order-1", expectedStatus: "PENDING", newStatus: "DELIVERED", intent: "review" };

  it("accepts a real change for review or confirmation", () => {
    expect(orderStatusInputSchema.safeParse(valid).success).toBe(true);
    expect(orderStatusInputSchema.safeParse({ ...valid, intent: "confirm" }).success).toBe(true);
  });

  it("refuses the same status, unknown statuses and unknown intents", () => {
    expect(orderStatusInputSchema.safeParse({ ...valid, newStatus: "PENDING" }).success).toBe(false);
    expect(orderStatusInputSchema.safeParse({ ...valid, newStatus: "SHIPPED" }).success).toBe(false);
    expect(orderStatusInputSchema.safeParse({ ...valid, expectedStatus: "" }).success).toBe(false);
    expect(orderStatusInputSchema.safeParse({ ...valid, intent: "save" }).success).toBe(false);
    expect(orderStatusInputSchema.safeParse({ ...valid, orderId: "" }).success).toBe(false);
  });
});

describe("orderListQuerySchema", () => {
  it("reads a valid query", () => {
    expect(orderListQuerySchema.parse({ status: "DELIVERED", q: "k7mq-4t9d", page: "3" })).toEqual({
      status: "DELIVERED",
      q: "k7mq-4t9d",
      page: 3,
    });
  });

  it("falls back to the defaults for missing or invalid values", () => {
    expect(orderListQuerySchema.parse({})).toEqual({ page: 1 });
    for (const page of ["0", "-1", "abc", "1.5", ["2", "3"]]) {
      expect(orderListQuerySchema.parse({ page }).page, String(page)).toBe(1);
    }
    expect(orderListQuerySchema.parse({ status: "SHIPPED" }).status).toBeUndefined();
    expect(orderListQuerySchema.parse({ q: "x".repeat(21) }).q).toBeUndefined();
    expect(orderListQuerySchema.parse({ q: "   " }).q).toBeUndefined();
  });
});

// specs/011-product-inventory FR-016–FR-018, research R7, data-model §4.
describe("stockEffect and stockHeldAfter", () => {
  const rows = [
    { from: "PENDING", to: "CANCELLED", stockHeld: true, effect: "release", heldAfter: false },
    { from: "DELIVERED", to: "CANCELLED", stockHeld: true, effect: "none", heldAfter: true },
    { from: "CANCELLED", to: "PENDING", stockHeld: false, effect: "take", heldAfter: true },
    { from: "CANCELLED", to: "DELIVERED", stockHeld: false, effect: "take", heldAfter: true },
    { from: "CANCELLED", to: "PENDING", stockHeld: true, effect: "none", heldAfter: true },
    { from: "CANCELLED", to: "DELIVERED", stockHeld: true, effect: "none", heldAfter: true },
    { from: "PENDING", to: "DELIVERED", stockHeld: true, effect: "none", heldAfter: true },
    { from: "DELIVERED", to: "PENDING", stockHeld: true, effect: "none", heldAfter: true },
  ] as const;

  for (const row of rows) {
    it(`${row.from} → ${row.to} (held: ${row.stockHeld}) is ${row.effect}`, () => {
      expect(stockEffect(row)).toBe(row.effect);
      expect(stockHeldAfter(row)).toBe(row.heldAfter);
    });
  }

  it("never releases units that are not held", () => {
    expect(stockEffect({ from: "PENDING", to: "CANCELLED", stockHeld: false })).toBe("none");
  });
});

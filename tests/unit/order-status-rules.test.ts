import { describe, expect, it } from "vitest";
import {
  canChangeStatus,
  ORDER_STATUSES,
  orderListQuerySchema,
  slotOverflowOnRestore,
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

describe("slotOverflowOnRestore (specs/012-delivery-slots-fee FR-022)", () => {
  const full = { hasSlot: true, booked: 3, capacity: 3 };

  it("warns when a cancelled order is restored into a full slot", () => {
    expect(slotOverflowOnRestore({ from: "CANCELLED", to: "PENDING", ...full })).toBe(true);
    expect(slotOverflowOnRestore({ from: "CANCELLED", to: "DELIVERED", ...full })).toBe(true);
    expect(slotOverflowOnRestore({ from: "CANCELLED", to: "PENDING", hasSlot: true, booked: 5, capacity: 3 })).toBe(true);
  });

  it("stays quiet below capacity, without a slot, and for other transitions", () => {
    expect(slotOverflowOnRestore({ from: "CANCELLED", to: "PENDING", hasSlot: true, booked: 2, capacity: 3 })).toBe(false);
    expect(slotOverflowOnRestore({ from: "CANCELLED", to: "PENDING", ...full, hasSlot: false })).toBe(false);
    expect(slotOverflowOnRestore({ from: "PENDING", to: "DELIVERED", ...full })).toBe(false);
    expect(slotOverflowOnRestore({ from: "PENDING", to: "CANCELLED", ...full })).toBe(false);
    expect(slotOverflowOnRestore({ from: "DELIVERED", to: "PENDING", ...full })).toBe(false);
  });
});

describe("orderListQuerySchema date and slot (specs/012-delivery-slots-fee FR-023)", () => {
  it("accepts a real date and a slot or none", () => {
    expect(orderListQuerySchema.parse({ date: "2026-12-01", slot: "morning" })).toMatchObject({
      date: "2026-12-01",
      slot: "morning",
    });
    for (const slot of ["afternoon", "evening", "none"]) {
      expect(orderListQuerySchema.parse({ slot }).slot).toBe(slot);
    }
  });

  it("ignores impossible dates and unknown slots", () => {
    for (const date of ["2026-02-30", "abc", "2026-1-5"]) {
      expect(orderListQuerySchema.parse({ date }).date).toBeUndefined();
    }
    expect(orderListQuerySchema.parse({ slot: "night" }).slot).toBeUndefined();
    expect(orderListQuerySchema.parse({ slot: "MORNING" }).slot).toBeUndefined();
  });
});

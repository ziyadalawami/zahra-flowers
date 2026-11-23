import { describe, expect, it } from "vitest";
import {
  couponRestoreWarning,
  canChangeStatus,
  orderListQuerySchema,
  slotOverflowOnRestore,
  orderStatusInputSchema,
} from "@/lib/admin/order-status-rules";
import { ORDER_STATUSES } from "@/lib/checkout/order-status";

// specs/008-admin-panel FR-018, FR-020, research R12, R13 (FR-028: status changes are tested).
// The shared stock rules are tested in order-status.test.ts (specs/013-order-tracking-cancel).

describe("canChangeStatus", () => {
  it("allows every change between two different statuses, all five included (specs/013 FR-003)", () => {
    expect(ORDER_STATUSES).toHaveLength(5);
    expect(canChangeStatus("DELIVERED", "PREPARING")).toBe(true);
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

  it("accepts the new statuses (specs/013 FR-001)", () => {
    for (const status of ["PREPARING", "OUT_FOR_DELIVERY"]) {
      expect(orderStatusInputSchema.safeParse({ ...valid, newStatus: status }).success, status).toBe(true);
      expect(orderStatusInputSchema.safeParse({ ...valid, expectedStatus: status }).success, status).toBe(true);
    }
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
  it("reads every status, including the new ones (specs/013 FR-004)", () => {
    for (const status of ORDER_STATUSES) {
      expect(orderListQuerySchema.parse({ status }).status).toBe(status);
    }
  });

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
    expect(orderListQuerySchema.parse({ status: "preparing" }).status).toBeUndefined();
    expect(orderListQuerySchema.parse({ q: "x".repeat(21) }).q).toBeUndefined();
    expect(orderListQuerySchema.parse({ q: "   " }).q).toBeUndefined();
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

describe("couponRestoreWarning (specs/018-discount-coupons research R12)", () => {
  const coupon = { enabled: true, expiresOn: "2026-12-31", usageLimit: 1, perCustomerLimit: 1 };
  const base = { from: "CANCELLED" as const, to: "PENDING" as const, coupon, totalUses: 0, customerUses: 0, today: "2026-11-23" };

  it("says nothing outside a restore or without a coupon", () => {
    expect(couponRestoreWarning({ ...base, from: "PENDING", to: "PREPARING", totalUses: 5 })).toBeNull();
    expect(couponRestoreWarning({ ...base, to: "CANCELLED", totalUses: 5 })).toBeNull();
    expect(couponRestoreWarning({ ...base, coupon: null, totalUses: 5 })).toBeNull();
    expect(couponRestoreWarning(base)).toBeNull();
  });

  it("names the first reason: disabled, expired, over the total, over the customer's limit", () => {
    expect(couponRestoreWarning({ ...base, coupon: { ...coupon, enabled: false, expiresOn: "2026-01-01" }, totalUses: 1 })).toBe("disabled");
    expect(couponRestoreWarning({ ...base, coupon: { ...coupon, expiresOn: "2026-11-22" }, totalUses: 1 })).toBe("expired");
    expect(couponRestoreWarning({ ...base, totalUses: 1, customerUses: 1 })).toBe("overTotal");
    expect(couponRestoreWarning({ ...base, coupon: { ...coupon, usageLimit: 5 }, totalUses: 1, customerUses: 1 })).toBe("overCustomer");
  });

  it("allows the coupon's last day", () => {
    expect(couponRestoreWarning({ ...base, coupon: { ...coupon, expiresOn: "2026-11-23" } })).toBeNull();
  });
});

describe("orderListQuerySchema coupon (specs/018-discount-coupons FR-019a)", () => {
  it("normalizes a code and drops an invalid one", () => {
    expect(orderListQuerySchema.parse({ coupon: " spring15 " }).coupon).toBe("SPRING15");
    expect(orderListQuerySchema.parse({ coupon: "no spaces" }).coupon).toBeUndefined();
    expect(orderListQuerySchema.parse({}).coupon).toBeUndefined();
  });
});

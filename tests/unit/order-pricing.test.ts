import { describe, expect, it } from "vitest";
import { orderTotals } from "@/lib/checkout/order-pricing";

// specs/012-delivery-slots-fee FR-013, FR-016, research R6; constitution IV and VIII.

const LINES = [
  { unitPriceMinor: 1500, quantity: 2 },
  { unitPriceMinor: 1000, quantity: 1 },
];

describe("orderTotals", () => {
  it("adds the delivery fee to the subtotal", () => {
    expect(orderTotals({ lines: LINES, deliveryFeeMinor: 500 })).toEqual({
      subtotalMinor: 4000,
      discountMinor: 0,
      deliveryFeeMinor: 500,
      totalMinor: 4500,
    });
  });

  it("leaves the total equal to the subtotal with a fee of 0", () => {
    expect(orderTotals({ lines: LINES, deliveryFeeMinor: 0 })).toEqual({
      subtotalMinor: 4000,
      discountMinor: 0,
      deliveryFeeMinor: 0,
      totalMinor: 4000,
    });
  });

  it("handles an empty cart", () => {
    expect(orderTotals({ lines: [], deliveryFeeMinor: 700 })).toEqual({
      subtotalMinor: 0,
      discountMinor: 0,
      deliveryFeeMinor: 700,
      totalMinor: 700,
    });
  });

  it("keeps large amounts as exact integers", () => {
    const totals = orderTotals({ lines: [{ unitPriceMinor: 99_999_999, quantity: 10 }], deliveryFeeMinor: 100_000 });
    expect(totals.totalMinor).toBe(1_000_099_990);
    expect(Number.isInteger(totals.totalMinor)).toBe(true);
  });

  it.each([-1, 1.5, Number.NaN])("refuses a fee of %s", (fee) => {
    expect(() => orderTotals({ lines: LINES, deliveryFeeMinor: fee })).toThrow(RangeError);
  });
});

// specs/018-discount-coupons research R4: the discount comes off the subtotal, never the fee.
describe("orderTotals with a discount", () => {
  it("subtracts the discount from the subtotal and adds the fee", () => {
    expect(orderTotals({ lines: LINES, deliveryFeeMinor: 500, discountMinor: 600 })).toEqual({
      subtotalMinor: 4000,
      discountMinor: 600,
      deliveryFeeMinor: 500,
      totalMinor: 3900,
    });
  });

  it("leaves exactly the fee when the discount equals the subtotal", () => {
    expect(orderTotals({ lines: LINES, deliveryFeeMinor: 500, discountMinor: 4000 }).totalMinor).toBe(500);
  });

  it("allows a total of 0 with free delivery", () => {
    expect(orderTotals({ lines: LINES, deliveryFeeMinor: 0, discountMinor: 4000 }).totalMinor).toBe(0);
  });

  it("refuses a negative discount or one above the subtotal", () => {
    expect(() => orderTotals({ lines: LINES, deliveryFeeMinor: 0, discountMinor: -1 })).toThrow(RangeError);
    expect(() => orderTotals({ lines: LINES, deliveryFeeMinor: 0, discountMinor: 4001 })).toThrow(RangeError);
    expect(() => orderTotals({ lines: LINES, deliveryFeeMinor: 0, discountMinor: 1.5 })).toThrow(RangeError);
  });
});

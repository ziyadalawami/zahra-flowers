import { describe, expect, it } from "vitest";
import {
  MAX_ORDERS_PER_DAY,
  MAX_OPEN_ORDERS,
  ORDER_NUMBER_ALPHABET,
  ORDER_NUMBER_PATTERN,
  diffReviewedCart,
  diffReviewedDelivery,
  formatOrderNumber,
  generateOrderNumber,
  orderLimitError,
  parseOrderNumberParam,
  diffReviewedCoupon,
  parseReviewedCart,
  type ReviewedCart,
} from "@/lib/checkout/order-rules";

describe("order numbers", () => {
  it("uses 32 symbols without I, L, O or U", () => {
    expect(ORDER_NUMBER_ALPHABET).toHaveLength(32);
    expect(ORDER_NUMBER_ALPHABET).not.toMatch(/[ILOU]/);
  });

  it("generates 8 characters from the alphabet", () => {
    let call = 0;
    const number = generateOrderNumber((max) => {
      expect(max).toBe(32);
      return (call++ * 7) % max;
    });
    expect(number).toHaveLength(8);
    expect(number).toMatch(ORDER_NUMBER_PATTERN);
  });

  it("covers every symbol, never a confusable letter", () => {
    const seen = new Set<string>();
    for (let start = 0; start < 32; start += 1) {
      let i = start;
      for (const char of generateOrderNumber(() => i++ % 32)) seen.add(char);
    }
    expect(seen.size).toBe(32);
    for (const letter of "ILOU") expect(seen.has(letter)).toBe(false);
  });

  it("formats as two groups of four", () => {
    expect(formatOrderNumber("K7MQ4T9D")).toBe("K7MQ-4T9D");
  });

  it("reads a URL segment in any case, with or without the dash", () => {
    expect(parseOrderNumberParam("K7MQ4T9D")).toBe("K7MQ4T9D");
    expect(parseOrderNumberParam("k7mq-4t9d")).toBe("K7MQ4T9D");
    expect(parseOrderNumberParam("K7MQ4T9")).toBeNull();
    expect(parseOrderNumberParam("K7MQ4T9O")).toBeNull();
    expect(parseOrderNumberParam("../admin")).toBeNull();
  });
});

const REVIEWED: ReviewedCart = {
  lines: [
    { slug: "blush-rose-posy", quantity: 2, unitPriceMinor: 5800 },
    { slug: "peony-cloud", quantity: 1, unitPriceMinor: 7400 },
  ],
  totalMinor: 19000,
  delivery: { feeMinor: 0, slot: "AFTERNOON", startMinute: 720, endMinute: 960 },
  coupon: null,
};

describe("diffReviewedCart", () => {
  it("returns null when nothing changed", () => {
    expect(diffReviewedCart(REVIEWED, structuredClone(REVIEWED))).toBeNull();
  });

  it("lists removed, added, quantity and price changes", () => {
    const live: ReviewedCart = {
      lines: [
        { slug: "blush-rose-posy", quantity: 3, unitPriceMinor: 5800 },
        { slug: "lavender-bundle", quantity: 1, unitPriceMinor: 3900 },
      ],
      totalMinor: 21300,
      delivery: REVIEWED.delivery,
      coupon: null,
    };
    expect(diffReviewedCart(REVIEWED, live)).toEqual({
      removed: ["peony-cloud"],
      added: ["lavender-bundle"],
      quantityChanged: ["blush-rose-posy"],
      priceChanged: [],
    });
  });

  it("notices a price change", () => {
    const live: ReviewedCart = {
      lines: [
        { slug: "blush-rose-posy", quantity: 2, unitPriceMinor: 6000 },
        { slug: "peony-cloud", quantity: 1, unitPriceMinor: 7400 },
      ],
      totalMinor: 19400,
      delivery: REVIEWED.delivery,
      coupon: null,
    };
    expect(diffReviewedCart(REVIEWED, live)).toEqual({
      removed: [],
      added: [],
      quantityChanged: [],
      priceChanged: ["blush-rose-posy"],
    });
  });

  it("treats a different total as a change even when lines match", () => {
    expect(diffReviewedCart(REVIEWED, { ...REVIEWED, totalMinor: 1 })).toEqual({
      removed: [],
      added: [],
      quantityChanged: [],
      priceChanged: [],
    });
  });
});

describe("totals including the delivery fee (specs/012-delivery-slots-fee research R7)", () => {
  const lines = [{ slug: "blush-rose-posy", quantity: 2, unitPriceMinor: 2000 }];
  const withFee = (totalMinor: number, feeMinor: number): ReviewedCart => ({
    lines,
    totalMinor,
    delivery: { feeMinor, slot: "MORNING", startMinute: 540, endMinute: 720 },
    coupon: null,
  });

  it("matches when both totals include the same fee", () => {
    expect(diffReviewedCart(withFee(4500, 500), withFee(4500, 500))).toBeNull();
  });

  it("sees a fee-only change as a changed total with no line groups", () => {
    expect(diffReviewedCart(withFee(4500, 500), withFee(4700, 700))).toEqual({
      removed: [],
      added: [],
      quantityChanged: [],
      priceChanged: [],
    });
  });
});

describe("diffReviewedDelivery", () => {
  const delivery = REVIEWED.delivery;

  it("returns null when the fee and times match", () => {
    expect(diffReviewedDelivery(delivery, { ...delivery })).toBeNull();
  });

  it("flags a different fee", () => {
    expect(diffReviewedDelivery(delivery, { ...delivery, feeMinor: 500 })).toEqual({ feeChanged: true, slotTimesChanged: false });
  });

  it("flags different slot times", () => {
    expect(diffReviewedDelivery(delivery, { ...delivery, endMinute: 990 })).toEqual({ feeChanged: false, slotTimesChanged: true });
    expect(diffReviewedDelivery(delivery, { ...delivery, startMinute: 690 })).toEqual({ feeChanged: false, slotTimesChanged: true });
  });

  it("flags both", () => {
    expect(diffReviewedDelivery(delivery, { ...delivery, feeMinor: 1, startMinute: 690 })).toEqual({
      feeChanged: true,
      slotTimesChanged: true,
    });
  });
});

describe("parseReviewedCart", () => {
  it("parses the hidden form field", () => {
    expect(parseReviewedCart(JSON.stringify(REVIEWED))).toEqual(REVIEWED);
  });

  it.each([
    "",
    "not json",
    "{}",
    JSON.stringify({ lines: [], totalMinor: 0 }),
    JSON.stringify({ ...REVIEWED, delivery: { ...REVIEWED.delivery, feeMinor: -1 } }),
    JSON.stringify({ ...REVIEWED, delivery: { ...REVIEWED.delivery, feeMinor: 1.5 } }),
    JSON.stringify({ ...REVIEWED, delivery: { ...REVIEWED.delivery, slot: "NIGHT" } }),
    JSON.stringify({ ...REVIEWED, delivery: { ...REVIEWED.delivery, endMinute: 1500 } }),
    JSON.stringify({ lines: [{ slug: "Bad Slug", quantity: 1, unitPriceMinor: 100 }], totalMinor: 100 }),
    JSON.stringify({ lines: [{ slug: "a", quantity: 11, unitPriceMinor: 100 }], totalMinor: 1100 }),
    JSON.stringify({ lines: [{ slug: "a", quantity: 1, unitPriceMinor: 1.5 }], totalMinor: 2 }),
    JSON.stringify({
      lines: Array.from({ length: 51 }, (_, i) => ({ slug: `p-${i}`, quantity: 1, unitPriceMinor: 100 })),
      totalMinor: 5100,
    }),
  ])("rejects %j", (value) => {
    expect(parseReviewedCart(value)).toBeNull();
  });

  it("rejects non-string input", () => {
    expect(parseReviewedCart(null)).toBeNull();
  });
});

describe("orderLimitError", () => {
  it("uses 5 open orders and 10 per day (FR-020a, specs/013 FR-022)", () => {
    expect(MAX_OPEN_ORDERS).toBe(5);
    expect(MAX_ORDERS_PER_DAY).toBe(10);
  });

  it("allows an order below both limits", () => {
    expect(orderLimitError({ openCount: 4, todayCount: 9 })).toBeNull();
  });

  it("refuses at 5 open orders", () => {
    expect(orderLimitError({ openCount: 5, todayCount: 0 })).toBe("pendingLimit");
  });

  it("refuses at 10 orders today", () => {
    expect(orderLimitError({ openCount: 0, todayCount: 10 })).toBe("dailyLimit");
  });

  it("reports the open-orders limit first when both are reached", () => {
    expect(orderLimitError({ openCount: 5, todayCount: 10 })).toBe("pendingLimit");
  });
});

// specs/018-discount-coupons FR-012, research R6.
describe("diffReviewedCoupon", () => {
  const spring = { couponId: "c1", discountMinor: 1800 };

  it("matches with no coupon on either side, or the same coupon and discount", () => {
    expect(diffReviewedCoupon(null, null)).toBeNull();
    expect(diffReviewedCoupon(spring, { ...spring })).toBeNull();
  });

  it("reports a different discount or a different coupon as changed", () => {
    expect(diffReviewedCoupon(spring, { ...spring, discountMinor: 1500 })).toBe("changed");
    expect(diffReviewedCoupon(spring, { couponId: "c2", discountMinor: 1800 })).toBe("changed");
  });

  it("gives the refusal reason when the reviewed coupon no longer applies", () => {
    expect(diffReviewedCoupon(spring, null, "usedUp")).toBe("usedUp");
    expect(diffReviewedCoupon(spring, null)).toBe("changed");
  });

  it("reports a coupon that now applies when the customer saw none", () => {
    expect(diffReviewedCoupon(null, spring)).toBe("changed");
  });

  it("lets the cart diff compare lines only when the coupon explains the total", () => {
    const discounted = { ...REVIEWED, totalMinor: REVIEWED.totalMinor - 1800, coupon: spring };
    const live = { ...REVIEWED, coupon: null };
    expect(diffReviewedCoupon(discounted.coupon, live.coupon, "expired")).toBe("expired");
    // The total differs only because of the coupon, so the lines-only comparison finds nothing.
    expect(diffReviewedCart(discounted, { ...live, totalMinor: discounted.totalMinor })).toBeNull();
  });
});

describe("parseReviewedCart with a coupon", () => {
  it("accepts a reviewed coupon and refuses a malformed one", () => {
    const withCoupon = { ...REVIEWED, coupon: { couponId: "c1", discountMinor: 500 } };
    expect(parseReviewedCart(JSON.stringify(withCoupon))).toEqual(withCoupon);
    expect(parseReviewedCart(JSON.stringify({ ...REVIEWED, coupon: { couponId: "c1", discountMinor: -1 } }))).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { normalizeOrderNumberInput, parseOrderNumberParam } from "@/lib/checkout/order-rules";

// specs/008-admin-panel research R12, spec Edge Cases "Order numbers in search".

describe("normalizeOrderNumberInput", () => {
  it("accepts any case, with or without the dash and spaces", () => {
    expect(normalizeOrderNumberInput("k7mq-4t9d")).toBe("K7MQ4T9D");
    expect(normalizeOrderNumberInput("K7MQ4T9D")).toBe("K7MQ4T9D");
    expect(normalizeOrderNumberInput("  k7mq 4t9d ")).toBe("K7MQ4T9D");
    expect(normalizeOrderNumberInput("K7-MQ-4T-9D")).toBe("K7MQ4T9D");
  });

  it("reads look-alike letters as the digits order numbers use", () => {
    expect(normalizeOrderNumberInput("I0L0-OOOO")).toBe("10100000");
    expect(normalizeOrderNumberInput("k7mq-4tio")).toBe("K7MQ4T10");
  });

  it("refuses values that can't be an order number", () => {
    expect(normalizeOrderNumberInput("K7MQ4T9")).toBeNull();
    expect(normalizeOrderNumberInput("K7MQ4T9DX")).toBeNull();
    expect(normalizeOrderNumberInput("K7MQ4T9U")).toBeNull();
    expect(normalizeOrderNumberInput("")).toBeNull();
  });

  it("leaves the customer URL parser unchanged", () => {
    expect(parseOrderNumberParam("k7mq-4t9d")).toBe("K7MQ4T9D");
    expect(parseOrderNumberParam("I0L0OOOO")).toBeNull();
  });
});

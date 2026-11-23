import { describe, expect, it } from "vitest";
import { countsAsSpent, customerListQuerySchema, escapeLike, MAX_CUSTOMER_QUERY_LENGTH } from "@/lib/admin/customer-rules";

// specs/019-admin-customers-formatting FR-006, FR-008–FR-010, research R2, R3, data-model.md.

describe("countsAsSpent", () => {
  it.each([
    ["PAID", "NONE", true],
    ["PAID", "NEEDED", true],
    ["PAID", "REFUNDED", false],
    ["UNPAID", "NONE", false],
    ["FAILED", "NONE", false],
  ])("payment %s with refund %s → %s", (paymentStatus, refundState, expected) => {
    expect(countsAsSpent({ paymentStatus, refundState })).toBe(expected);
  });
});

describe("escapeLike", () => {
  it("escapes the escape character, percent and underscore", () => {
    expect(escapeLike("50%_off!x")).toBe("50!%!_off!!x");
  });

  it("leaves backslashes alone (they are not special with ESCAPE '!')", () => {
    expect(escapeLike("a\\b")).toBe("a\\b");
  });

  it("leaves other text, including Arabic, as it is", () => {
    expect(escapeLike("سارة a.b@example.com")).toBe("سارة a.b@example.com");
  });
});

describe("customerListQuerySchema", () => {
  const parse = (input: Record<string, unknown>) => customerListQuerySchema.parse(input);

  it("defaults to newest joined, page 1, no search", () => {
    expect(parse({})).toEqual({ sort: "joined", page: 1 });
  });

  it("trims the search", () => {
    expect(parse({ q: "  sara  " })).toMatchObject({ q: "sara", rawQ: "sara" });
  });

  it("treats a blank search as none", () => {
    expect(parse({ q: "   " })).toEqual({ sort: "joined", page: 1 });
  });

  it("accepts 100 characters and refuses 101", () => {
    expect(parse({ q: "a".repeat(MAX_CUSTOMER_QUERY_LENGTH) }).q).toHaveLength(100);
    const refused = parse({ q: "a".repeat(MAX_CUSTOMER_QUERY_LENGTH + 1) });
    expect(refused.q).toBeUndefined();
    expect(refused.queryError).toBe("queryTooLong");
    expect(refused.rawQ).toHaveLength(101);
  });

  it("falls back for invalid sort and page", () => {
    expect(parse({ sort: "bogus", page: "abc" })).toEqual({ sort: "joined", page: 1 });
    expect(parse({ page: "0" }).page).toBe(1);
    expect(parse({ page: "-1" }).page).toBe(1);
    expect(parse({ page: "3" }).page).toBe(3);
  });

  it("takes the first of repeated values", () => {
    expect(parse({ sort: ["orders", "spent"], q: ["omar", "x"] })).toMatchObject({ sort: "orders", q: "omar" });
  });
});

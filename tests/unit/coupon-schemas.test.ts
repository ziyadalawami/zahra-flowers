import { describe, expect, it } from "vitest";
import {
  parseCouponInput,
  parseCouponListQuery,
  type CouponInputField,
} from "@/lib/coupons/coupon-schemas";

// specs/018-discount-coupons contracts/routes.md "saveCouponAction" (T035).

const TODAY = "2026-11-23";
const OPTIONS = { today: TODAY, fractionDigits: 2 };

function values(overrides: Partial<Record<CouponInputField, string>> = {}): Record<CouponInputField, string> {
  return {
    code: "spring15",
    kind: "PERCENTAGE",
    percent: "15",
    amount: "",
    maxDiscount: "",
    minOrder: "",
    expiresOn: "2026-12-31",
    usageLimit: "100",
    perCustomerLimit: "1",
    ...overrides,
  };
}

describe("parseCouponInput", () => {
  it("accepts a percentage coupon and normalizes the code", () => {
    expect(parseCouponInput(values({ code: "  spring15 ", maxDiscount: "100" }), OPTIONS)).toEqual({
      ok: true,
      data: {
        code: "SPRING15",
        kind: "PERCENTAGE",
        percent: 15,
        amountMinor: null,
        maxDiscountMinor: 10000,
        minOrderMinor: null,
        expiresOn: "2026-12-31",
        usageLimit: 100,
        perCustomerLimit: 1,
      },
    });
  });

  it("accepts a fixed amount with a minimum, ignoring the percentage fields", () => {
    const result = parseCouponInput(
      values({ kind: "FIXED_AMOUNT", percent: "abc", maxDiscount: "x", amount: "20.50", minOrder: "٥٠" }),
      OPTIONS,
    );
    expect(result).toMatchObject({
      ok: true,
      data: { kind: "FIXED_AMOUNT", percent: null, amountMinor: 2050, maxDiscountMinor: null, minOrderMinor: 5000 },
    });
  });

  it("treats a blank or zero minimum as none", () => {
    expect(parseCouponInput(values({ minOrder: "0" }), OPTIONS)).toMatchObject({ ok: true, data: { minOrderMinor: null } });
    expect(parseCouponInput(values({ minOrder: " " }), OPTIONS)).toMatchObject({ ok: true, data: { minOrderMinor: null } });
  });

  it.each([
    [{ code: "AB" }, "code", "codeFormat"],
    [{ code: "SPRING 15" }, "code", "codeFormat"],
    [{ percent: "0" }, "percent", "percentRange"],
    [{ percent: "101" }, "percent", "percentRange"],
    [{ percent: "12.5" }, "percent", "percentRange"],
    [{ kind: "FIXED_AMOUNT", amount: "" }, "amount", "amountRequired"],
    [{ kind: "FIXED_AMOUNT", amount: "0" }, "amount", "amountRequired"],
    [{ kind: "FIXED_AMOUNT", amount: "-5" }, "amount", "amountFormat"],
    [{ kind: "FIXED_AMOUNT", amount: "1.234" }, "amount", "amountDecimals"],
    [{ kind: "FIXED_AMOUNT", amount: "999999999" }, "amount", "amountTooLarge"],
    [{ maxDiscount: "0" }, "maxDiscount", "maxDiscountFormat"],
    [{ minOrder: "ten" }, "minOrder", "minOrderFormat"],
    [{ expiresOn: "2026-02-30" }, "expiresOn", "expiryFormat"],
    [{ expiresOn: "2026-11-22" }, "expiresOn", "expiryPast"],
    [{ usageLimit: "0" }, "usageLimit", "usageLimitRange"],
    [{ usageLimit: "1000001" }, "usageLimit", "usageLimitRange"],
    [{ perCustomerLimit: "0" }, "perCustomerLimit", "perCustomerRange"],
    [{ usageLimit: "3", perCustomerLimit: "4" }, "perCustomerLimit", "perCustomerAboveTotal"],
  ] as const)("refuses %j", (overrides, field, error) => {
    const result = parseCouponInput(values(overrides), OPTIONS);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors[field]).toBe(error);
  });

  it("compares the per-customer limit only with a valid total", () => {
    const result = parseCouponInput(values({ usageLimit: "0", perCustomerLimit: "1" }), OPTIONS);
    expect(result).toEqual({ ok: false, fieldErrors: { usageLimit: "usageLimitRange" } });
  });

  it("accepts today, and keeps an unchanged past expiry date on edit", () => {
    expect(parseCouponInput(values({ expiresOn: TODAY }), OPTIONS).ok).toBe(true);
    expect(parseCouponInput(values({ expiresOn: "2026-01-01" }), { ...OPTIONS, storedExpiresOn: "2026-01-01" }).ok).toBe(true);
    expect(parseCouponInput(values({ expiresOn: "2026-01-02" }), { ...OPTIONS, storedExpiresOn: "2026-01-01" }).ok).toBe(false);
  });

  it("uses no decimals for a zero-decimal currency", () => {
    expect(parseCouponInput(values({ kind: "FIXED_AMOUNT", amount: "500" }), { today: TODAY, fractionDigits: 0 })).toMatchObject({
      ok: true,
      data: { amountMinor: 500 },
    });
  });
});

describe("parseCouponListQuery", () => {
  it("keeps valid values and drops the rest", () => {
    expect(parseCouponListQuery({ status: "usedUp", q: " spr ", page: "3" })).toEqual({ status: "usedUp", q: "SPR", page: 3 });
    expect(parseCouponListQuery({ status: "gone", q: "<b>", page: "-1" })).toEqual({ status: null, q: null, page: 1 });
    expect(parseCouponListQuery({})).toEqual({ status: null, q: null, page: 1 });
  });
});

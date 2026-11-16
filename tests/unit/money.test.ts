import { describe, expect, it } from "vitest";
import { minorToMajor, minorUnitDigits } from "@/lib/money";

// Constitution Principles IV and VIII; specs/004-product-catalog research R4.

describe("minorUnitDigits", () => {
  it.each([
    ["USD", 2],
    ["EUR", 2],
    ["JPY", 0],
    ["KWD", 3],
  ])("%s has %i decimal places", (currency, digits) => {
    expect(minorUnitDigits(currency)).toBe(digits);
  });
});

describe("minorToMajor", () => {
  it.each([
    [6500, "USD", 65],
    [1999, "USD", 19.99],
    [5, "USD", 0.05],
    [0, "USD", 0],
    [500, "JPY", 500],
    [20500, "KWD", 20.5],
  ])("%i minor units of %s is %d", (minor, currency, major) => {
    expect(minorToMajor(minor, currency)).toBe(major);
  });

  it.each([19.99, -1, Number.NaN, Number.POSITIVE_INFINITY])("rejects %d", (value) => {
    expect(() => minorToMajor(value, "USD")).toThrow(RangeError);
  });

  it("gives a value that formats without rounding error", () => {
    const format = new Intl.NumberFormat("en", { style: "currency", currency: "USD" });
    expect(format.format(minorToMajor(1999, "USD"))).toBe("$19.99");
    expect(format.format(minorToMajor(6500, "USD"))).toBe("$65.00");
  });
});

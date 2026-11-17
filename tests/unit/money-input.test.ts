import { describe, expect, it } from "vitest";
import { currencyFractionDigits, formatMinorForInput, parseMoneyInput } from "@/lib/money";

// specs/008-admin-panel data-model.md "parseMoneyInput", spec Edge Cases "Price", SC-005,
// constitution Principle VIII (FR-028: price conversion is tested).

describe("parseMoneyInput", () => {
  it("converts the data-model examples for USD exactly", () => {
    const cases: [string, ReturnType<typeof parseMoneyInput>][] = [
      ["45", { minor: 4500 }],
      ["45.5", { minor: 4550 }],
      ["٤٥٫٥٠", { minor: 4550 }],
      ["45.505", { error: "tooManyDecimals" }],
      ["0", { error: "zero" }],
      ["-3", { error: "format" }],
      ["1,000", { error: "format" }],
      ["100000", { minor: 10_000_000 }],
      ["100000.01", { error: "tooLarge" }],
    ];
    for (const [input, expected] of cases) {
      expect(parseMoneyInput(input, 2), input).toEqual(expected);
    }
  });

  it("accepts Eastern Arabic-Indic digits and both decimal separators", () => {
    expect(parseMoneyInput("۴۵", 2)).toEqual({ minor: 4500 });
    expect(parseMoneyInput("۴۵٫۵", 2)).toEqual({ minor: 4550 });
    expect(parseMoneyInput("45٫25", 2)).toEqual({ minor: 4525 });
    expect(parseMoneyInput(" 12.30 ", 2)).toEqual({ minor: 1230 });
  });

  it("reports an empty value as required", () => {
    expect(parseMoneyInput("", 2)).toEqual({ error: "required" });
    expect(parseMoneyInput("   ", 2)).toEqual({ error: "required" });
  });

  it("refuses signs, grouping, letters, exponents and stray separators", () => {
    for (const input of ["+5", "5e2", "abc", "1 000", "4.5.6", ".", "5.", ".5", "0x10", "45$"]) {
      expect(parseMoneyInput(input, 2), input).toEqual({ error: "format" });
    }
  });

  it("treats a value that is zero in every digit as zero", () => {
    expect(parseMoneyInput("0.00", 2)).toEqual({ error: "zero" });
    expect(parseMoneyInput("000", 2)).toEqual({ error: "zero" });
  });

  it("follows the currency's fraction digits", () => {
    // JPY has none.
    expect(parseMoneyInput("45", 0)).toEqual({ minor: 45 });
    expect(parseMoneyInput("45.5", 0)).toEqual({ error: "tooManyDecimals" });
    // KWD has three.
    expect(parseMoneyInput("1.234", 3)).toEqual({ minor: 1234 });
    expect(parseMoneyInput("1.2345", 3)).toEqual({ error: "tooManyDecimals" });
    expect(parseMoneyInput("100000.000", 3)).toEqual({ minor: 100_000_000 });
  });

  it("knows the fraction digits of common currencies", () => {
    expect(currencyFractionDigits("USD")).toBe(2);
    expect(currencyFractionDigits("JPY")).toBe(0);
    expect(currencyFractionDigits("KWD")).toBe(3);
  });
});

describe("formatMinorForInput", () => {
  it("writes a stored amount back as plain digits", () => {
    expect(formatMinorForInput(4500, 2)).toBe("45.00");
    expect(formatMinorForInput(5, 2)).toBe("0.05");
    expect(formatMinorForInput(10_000_000, 2)).toBe("100000.00");
    expect(formatMinorForInput(45, 0)).toBe("45");
    expect(formatMinorForInput(1234, 3)).toBe("1.234");
  });

  it("round-trips through parseMoneyInput", () => {
    for (const [minor, digits] of [
      [1, 2],
      [4550, 2],
      [123_456, 2],
      [10_000_000, 2],
      [7, 0],
      [99_999, 3],
    ] as const) {
      expect(parseMoneyInput(formatMinorForInput(minor, digits), digits)).toEqual({ minor });
    }
  });
});

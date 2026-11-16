import { describe, expect, it } from "vitest";
import { parseWholeAmount } from "@/lib/catalog/price-input";

// specs/005-shop-discovery FR-022, FR-023, research R5.

describe("parseWholeAmount", () => {
  it.each([
    ["100", 100],
    ["١٠٠", 100],
    ["۱۰۰", 100],
    [" 40 ", 40],
    ["0", 0],
    ["007", 7],
    ["9999999", 9_999_999],
  ])("reads %s as %i", (raw, value) => {
    expect(parseWholeAmount(raw)).toEqual({ value });
  });

  it.each([[""], ["   "], [null], [undefined]])("treats %j as an open end", (raw) => {
    expect(parseWholeAmount(raw)).toBeNull();
  });

  it.each([["abc"], ["-5"], ["9.99"], ["12345678"], ["1e3"], ["10 20"], ["٫٥"]])(
    "flags %s as invalid",
    (raw) => {
      expect(parseWholeAmount(raw)).toEqual({ invalid: true });
    },
  );
});

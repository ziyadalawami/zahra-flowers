import { describe, expect, it } from "vitest";
import {
  MAX_CART_LINES,
  MAX_QUANTITY_PER_PRODUCT,
  addQuantity,
  cartTotalMinor,
  formatBadgeCount,
  lineTotalMinor,
  maxCartQuantity,
  mergeCartLines,
  quantitySchema,
  totalQuantity,
  type MergeLine,
} from "@/lib/cart/cart-rules";

// specs/006-shopping-cart FR-011, FR-015, FR-016, FR-017, FR-021, FR-025, research R5, R6.

describe("quantitySchema", () => {
  it.each([
    ["1", 1],
    ["10", 10],
    [" 3 ", 3],
    ["٣", 3],
    ["۷", 7],
    ["١٠", 10],
    ["05", 5],
    [4, 4],
  ])("accepts %j as %d", (input, expected) => {
    expect(quantitySchema.parse(input)).toBe(expected);
  });

  it.each(["0", "11", "-1", "2.5", "abc", "", "  ", "1e1", "100", "3a", 0, 11, 2.5, Number.NaN, null, undefined])(
    "rejects %j",
    (input) => {
      expect(quantitySchema.safeParse(input).success).toBe(false);
    },
  );
});

describe("addQuantity", () => {
  it("adds below the limit", () => {
    expect(addQuantity(2, 1)).toEqual({ quantity: 3, capped: false });
  });

  it("reaching the limit exactly is not capping", () => {
    expect(addQuantity(7, 3)).toEqual({ quantity: 10, capped: false });
  });

  it("caps at the per-product limit", () => {
    expect(addQuantity(8, 5)).toEqual({ quantity: MAX_QUANTITY_PER_PRODUCT, capped: true });
    expect(addQuantity(10, 1)).toEqual({ quantity: 10, capped: true });
  });
});

describe("totals", () => {
  it("multiplies unit price by quantity", () => {
    expect(lineTotalMinor(5800, 3)).toBe(17400);
  });

  it("sums line totals exactly, with no rounding", () => {
    const lines = [
      { unitPriceMinor: 4999, quantity: 3 },
      { unitPriceMinor: 1, quantity: 7 },
      { unitPriceMinor: 12345, quantity: 10 },
    ];
    expect(cartTotalMinor(lines)).toBe(4999 * 3 + 7 + 123450);
    expect(totalQuantity(lines)).toBe(20);
  });

  it("handles a full cart of expensive products", () => {
    const lines = Array.from({ length: MAX_CART_LINES }, () => ({ unitPriceMinor: 99_999_999, quantity: 10 }));
    expect(cartTotalMinor(lines)).toBe(99_999_999 * 10 * 50);
  });

  it("an empty cart totals zero", () => {
    expect(cartTotalMinor([])).toBe(0);
    expect(totalQuantity([])).toBe(0);
  });

  it("rejects amounts that are not safe integers", () => {
    expect(() => lineTotalMinor(1.5, 2)).toThrow(RangeError);
    expect(() => lineTotalMinor(Number.MAX_SAFE_INTEGER, 2)).toThrow(RangeError);
    expect(() => cartTotalMinor([{ unitPriceMinor: Number.MAX_SAFE_INTEGER, quantity: 1 }, { unitPriceMinor: 1, quantity: 1 }])).toThrow(
      RangeError,
    );
  });
});

describe("formatBadgeCount", () => {
  const latin = (value: number) => new Intl.NumberFormat("en").format(value);
  const arabic = (value: number) => new Intl.NumberFormat("ar-EG").format(value);

  it("shows nothing for an empty cart", () => {
    expect(formatBadgeCount(0, latin)).toBeNull();
  });

  it("shows the count up to 99", () => {
    expect(formatBadgeCount(4, latin)).toBe("4");
    expect(formatBadgeCount(99, latin)).toBe("99");
  });

  it("shows 99+ above 99", () => {
    expect(formatBadgeCount(100, latin)).toBe("99+");
    expect(formatBadgeCount(500, latin)).toBe("99+");
  });

  it("uses the formatter it is given", () => {
    expect(formatBadgeCount(4, arabic)).toBe("٤");
    expect(formatBadgeCount(120, arabic)).toBe("٩٩+");
  });
});

function line(productId: string, quantity: number, minute: number): MergeLine {
  return { productId, quantity, addedAt: new Date(Date.UTC(2026, 10, 16, 12, minute)) };
}

describe("mergeCartLines", () => {
  it("keeps a guest cart when the account has none", () => {
    const guest = [line("a", 2, 1), line("b", 1, 2)];
    expect(mergeCartLines([], guest)).toEqual({ lines: guest, quantityCapped: false, linesDropped: false });
  });

  it("keeps the account cart when the guest has nothing", () => {
    const account = [line("c", 4, 1)];
    expect(mergeCartLines(account, [])).toEqual({ lines: account, quantityCapped: false, linesDropped: false });
  });

  it("adds quantities of products in both carts (spec US4 scenario 3)", () => {
    const account = [line("b", 3, 1), line("c", 1, 2)];
    const guest = [line("a", 2, 5), line("b", 1, 6)];
    const result = mergeCartLines(account, guest);
    expect(result.lines.map((l) => [l.productId, l.quantity])).toEqual([
      ["b", 4],
      ["c", 1],
      ["a", 2],
    ]);
    expect(totalQuantity(result.lines)).toBe(7);
    expect(result.quantityCapped).toBe(false);
    expect(result.linesDropped).toBe(false);
  });

  it("keeps the account line's first-added time for shared products", () => {
    const account = [line("b", 3, 10)];
    const guest = [line("b", 1, 1)];
    expect(mergeCartLines(account, guest).lines[0].addedAt).toEqual(account[0].addedAt);
  });

  it("caps merged quantities at the per-product limit (spec US4 scenario 4)", () => {
    const result = mergeCartLines([line("b", 8, 1)], [line("b", 5, 2)]);
    expect(result.lines).toEqual([line("b", 10, 1)]);
    expect(result.quantityCapped).toBe(true);
  });

  it("keeps account lines first, then guest lines in the order added, up to 50", () => {
    const account = Array.from({ length: 45 }, (_, i) => line(`acc-${i}`, 1, i));
    // Deliberately out of order: the merge sorts guest lines by when they were added.
    const guest = Array.from({ length: 10 }, (_, i) => line(`guest-${i}`, 1, 100 + i)).reverse();
    const result = mergeCartLines(account, guest);
    expect(result.lines).toHaveLength(MAX_CART_LINES);
    expect(result.lines.slice(0, 45).map((l) => l.productId)).toEqual(account.map((l) => l.productId));
    expect(result.lines.slice(45).map((l) => l.productId)).toEqual(["guest-0", "guest-1", "guest-2", "guest-3", "guest-4"]);
    expect(result.linesDropped).toBe(true);
  });

  it("guest lines for products already in the account never count towards the limit", () => {
    const account = Array.from({ length: 50 }, (_, i) => line(`p-${i}`, 1, i));
    const guest = [line("p-3", 2, 100), line("new", 1, 101)];
    const result = mergeCartLines(account, guest);
    expect(result.lines).toHaveLength(50);
    expect(result.lines.find((l) => l.productId === "p-3")?.quantity).toBe(3);
    expect(result.lines.some((l) => l.productId === "new")).toBe(false);
    expect(result.linesDropped).toBe(true);
  });

  it("does not change its inputs", () => {
    const account = [line("b", 3, 1)];
    const guest = [line("b", 1, 2)];
    mergeCartLines(account, guest);
    expect(account).toEqual([line("b", 3, 1)]);
    expect(guest).toEqual([line("b", 1, 2)]);
  });
});

// specs/011-product-inventory FR-010, FR-013, research R5.
describe("maxCartQuantity", () => {
  it("is the smaller of the stock and the per-product limit", () => {
    expect(maxCartQuantity(0)).toBe(0);
    expect(maxCartQuantity(3)).toBe(3);
    expect(maxCartQuantity(10)).toBe(10);
    expect(maxCartQuantity(50)).toBe(MAX_QUANTITY_PER_PRODUCT);
  });
});

describe("mergeCartLines with stock limits", () => {
  const limits = (map: Record<string, number>) => (productId: string) => map[productId] ?? MAX_QUANTITY_PER_PRODUCT;

  it("adds guest quantities only up to the product's limit", () => {
    const result = mergeCartLines([line("a", 2, 1)], [line("a", 4, 2)], limits({ a: 3 }));
    expect(result.lines).toEqual([line("a", 3, 1)]);
    expect(result.quantityCapped).toBe(true);
  });

  it("never lowers an account line that is already above the limit", () => {
    const result = mergeCartLines([line("a", 5, 1)], [line("a", 1, 2)], limits({ a: 2 }));
    expect(result.lines).toEqual([line("a", 5, 1)]);
    expect(result.quantityCapped).toBe(true);
  });

  it("caps a guest-only line at the limit", () => {
    const result = mergeCartLines([], [line("a", 4, 1)], limits({ a: 2 }));
    expect(result.lines).toEqual([line("a", 2, 1)]);
    expect(result.quantityCapped).toBe(true);
  });

  it("leaves out a guest-only product that is out of stock", () => {
    const result = mergeCartLines([line("b", 1, 1)], [line("a", 1, 2)], limits({ a: 0 }));
    expect(result.lines).toEqual([line("b", 1, 1)]);
    expect(result.quantityCapped).toBe(true);
    expect(result.linesDropped).toBe(false);
  });

  it("keeps the account line of an out-of-stock product as it is", () => {
    const result = mergeCartLines([line("a", 2, 1)], [line("a", 1, 2)], limits({ a: 0 }));
    expect(result.lines).toEqual([line("a", 2, 1)]);
    expect(result.quantityCapped).toBe(true);
  });

  it("reports nothing when every line fits", () => {
    const result = mergeCartLines([line("a", 1, 1)], [line("a", 1, 2), line("b", 2, 3)], limits({ a: 5, b: 5 }));
    expect(result.lines).toEqual([line("a", 2, 1), line("b", 2, 3)]);
    expect(result.quantityCapped).toBe(false);
  });
});

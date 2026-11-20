import { describe, expect, it } from "vitest";
import { EMPTY_CART_VIEW, localizeCart, type CartRowsInput } from "@/lib/cart/localize-cart";

// specs/011-product-inventory FR-009, FR-011, FR-012, research R6: each line's availability and
// whether the cart needs attention, derived without changing the cart.

type Line = CartRowsInput["lines"][number];

function line(slug: string, quantity: number, stock: number, priceMinor = 1000): Line {
  return {
    quantity,
    product: {
      slug,
      nameEn: `Name ${slug}`,
      nameAr: `اسم ${slug}`,
      priceMinor,
      stock,
      images: [{ path: `/images/${slug}.jpg`, altEn: "Photo", altAr: "صورة" }],
    },
  };
}

function rows(lines: Line[]): CartRowsInput {
  return { lines, productsRemoved: 0, pendingNotices: [] };
}

describe("localizeCart availability", () => {
  it("marks a line ok when its quantity is within the stock", () => {
    const cart = localizeCart(rows([line("a", 3, 3), line("b", 1, 50)]), "en");
    expect(cart.lines.map((l) => l.availability)).toEqual([{ kind: "ok" }, { kind: "ok" }]);
    expect(cart.needsAttention).toBe(false);
  });

  it("marks a line short when its quantity is above a stock above 0", () => {
    const cart = localizeCart(rows([line("a", 3, 1)]), "ar");
    expect(cart.lines[0].availability).toEqual({ kind: "short", available: 1 });
    expect(cart.needsAttention).toBe(true);
  });

  it("marks a line out of stock at 0", () => {
    const cart = localizeCart(rows([line("a", 1, 0), line("b", 1, 5)]), "en");
    expect(cart.lines[0].availability).toEqual({ kind: "outOfStock" });
    expect(cart.lines[1].availability).toEqual({ kind: "ok" });
    expect(cart.needsAttention).toBe(true);
  });

  it("never carries the stock of a line that fits (FR-009)", () => {
    const cart = localizeCart(rows([line("a", 1, 7)]), "en");
    expect(cart.lines[0]).not.toHaveProperty("stock");
    expect(cart.lines[0].availability).not.toHaveProperty("available");
  });

  it("keeps totals for the cart as it is", () => {
    const cart = localizeCart(rows([line("a", 3, 1, 1000), line("b", 2, 0, 500)]), "en");
    expect(cart.totalQuantity).toBe(5);
    expect(cart.totalMinor).toBe(4000);
    expect(cart.lines.map((l) => l.quantity)).toEqual([3, 2]);
  });

  it("an empty cart needs no attention", () => {
    expect(EMPTY_CART_VIEW.needsAttention).toBe(false);
    expect(localizeCart(null, "en").needsAttention).toBe(false);
  });
});

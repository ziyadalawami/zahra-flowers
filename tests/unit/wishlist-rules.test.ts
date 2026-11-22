import { describe, expect, it } from "vitest";
import {
  MAX_WISHLIST_ITEMS,
  classifyMove,
  decideSave,
  wishlistReturnUrl,
} from "@/lib/wishlist/wishlist-rules";

describe("decideSave (specs/016-wishlist FR-019)", () => {
  it("inserts while there is room", () => {
    expect(decideSave({ alreadySaved: false, count: 0 })).toBe("insert");
    expect(decideSave({ alreadySaved: false, count: MAX_WISHLIST_ITEMS - 1 })).toBe("insert");
  });

  it("refuses a new product at the limit", () => {
    expect(MAX_WISHLIST_ITEMS).toBe(100);
    expect(decideSave({ alreadySaved: false, count: 100 })).toBe("full");
    expect(decideSave({ alreadySaved: false, count: 150 })).toBe("full");
  });

  it("never refuses a product that is already saved, even when full", () => {
    expect(decideSave({ alreadySaved: true, count: 100 })).toBe("alreadySaved");
    expect(decideSave({ alreadySaved: true, count: 1 })).toBe("alreadySaved");
  });
});

describe("classifyMove (FR-012, FR-013)", () => {
  it("moves when one unit was added", () => {
    expect(classifyMove({ ok: true, previousQuantity: 0, quantity: 1 })).toBe("ok");
    expect(classifyMove({ ok: true, previousQuantity: 4, quantity: 5 })).toBe("ok");
  });

  it("refuses when the line was already at its limit", () => {
    expect(classifyMove({ ok: true, previousQuantity: 10, quantity: 10 })).toBe("limitReached");
    expect(classifyMove({ ok: true, previousQuantity: 3, quantity: 3 })).toBe("limitReached");
  });

  it("passes the cart's refusals through", () => {
    expect(classifyMove({ ok: false, error: "outOfStock" })).toBe("outOfStock");
    expect(classifyMove({ ok: false, error: "cartFull" })).toBe("cartFull");
    expect(classifyMove({ ok: false, error: "productNotFound" })).toBe("productNotFound");
  });

  it("treats a guest-cart creation limit as a full cart", () => {
    expect(classifyMove({ ok: false, error: "tooManyCarts" })).toBe("cartFull");
  });
});

describe("wishlistReturnUrl (research R5)", () => {
  it("leaves the path alone unless the wishlist was full", () => {
    expect(wishlistReturnUrl("/en/shop?color=pink", null)).toBe("/en/shop?color=pink");
  });

  it("adds the notice to a path without a query", () => {
    expect(wishlistReturnUrl("/en/shop", "full")).toBe("/en/shop?wishlist=full");
  });

  it("keeps an existing query", () => {
    expect(wishlistReturnUrl("/ar/shop?color=pink&sort=price-asc", "full")).toBe(
      "/ar/shop?color=pink&sort=price-asc&wishlist=full",
    );
  });

  it("keeps the hash at the end", () => {
    expect(wishlistReturnUrl("/en/products/rose#photo-2", "full")).toBe("/en/products/rose?wishlist=full#photo-2");
    expect(wishlistReturnUrl("/en/shop?page=2#top", "full")).toBe("/en/shop?page=2&wishlist=full#top");
  });
});

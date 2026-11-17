import { describe, expect, it } from "vitest";
import { safeReturnPath, splitLocalePath } from "@/lib/auth/safe-return-path";

describe("splitLocalePath", () => {
  it("splits the locale from the rest of the path", () => {
    expect(splitLocalePath("/en", "en")).toEqual({ locale: "en", href: "/" });
    expect(splitLocalePath("/ar/shop", "en")).toEqual({ locale: "ar", href: "/shop" });
    expect(splitLocalePath("/en/shop?x=1#top", "ar")).toEqual({ locale: "en", href: "/shop?x=1#top" });
    expect(splitLocalePath("/en?x=1", "ar")).toEqual({ locale: "en", href: "/?x=1" });
  });

  it("falls back to the home page of the given locale", () => {
    expect(splitLocalePath("/fr/shop", "ar")).toEqual({ locale: "ar", href: "/" });
  });
});

describe("safeReturnPath (research R12, FR-016)", () => {
  const unsafe: unknown[] = [
    "//evil.com",
    "/\\evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "/en//evil.com",
    "/en/shop//evil.com",
    "/en:80/shop",
    "/fr/shop",
    "/english",
    "shop",
    "",
    undefined,
    null,
    42,
    ["/en/shop"],
    "/en/\u0000shop",
    "/en/shop\n",
    "/en/login",
    "/en/login?next=/en/shop",
    "/en/signup",
    "/en/forgot-password",
    "/ar/reset-password/x",
    "/ar/verify-email/x",
    `/en/${"a".repeat(2050)}`,
  ];

  for (const value of unsafe) {
    it(`rejects ${JSON.stringify(value)?.slice(0, 40)}`, () => {
      expect(safeReturnPath(value, "en")).toBe("/en");
      expect(safeReturnPath(value, "ar")).toBe("/ar");
    });
  }

  // 007-checkout research R7: the login page returns customers to checkout and their orders.
  const safe = [
    "/en",
    "/ar",
    "/ar/shop",
    "/en/shop?x=1",
    "/en/shop#top",
    "/en/loginhelp",
    "/en/checkout",
    "/ar/checkout",
    "/en/checkout/review",
    "/en/orders",
  ];

  for (const value of safe) {
    it(`keeps ${value}`, () => {
      expect(safeReturnPath(value, "en")).toBe(value);
    });
  }
});

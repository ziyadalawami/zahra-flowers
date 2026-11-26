import { describe, expect, it } from "vitest";
import { DEFAULT_BODY_LIMIT, UPLOAD_BODY_LIMIT, maxBodyBytes } from "@/lib/request-size";

// specs/020-roles-security-hardening FR-026, research R6, contracts/http-security.md.

describe("maxBodyBytes", () => {
  it.each(["/en/admin/products", "/ar/admin/products/abc123", "/en/admin/products/new", "/en/reviews/rose-bouquet", "/ar/reviews"])(
    "allows photo uploads on %s",
    (path) => {
      expect(maxBodyBytes(path)).toBe(UPLOAD_BODY_LIMIT);
    },
  );

  it.each(["/en/cart", "/ar/checkout", "/en/admin/orders", "/en/login", "/en/admin/productsx", "/en/reviewsx", "/admin/products", "/"])(
    "keeps the default on %s",
    (path) => {
      expect(maxBodyBytes(path)).toBe(DEFAULT_BODY_LIMIT);
    },
  );

  it("uses 11 MB for uploads and 1 MB otherwise", () => {
    expect(UPLOAD_BODY_LIMIT).toBe(11 * 1024 * 1024);
    expect(DEFAULT_BODY_LIMIT).toBe(1024 * 1024);
  });
});

import { describe, expect, it } from "vitest";
import {
  googleAccountName,
  googleErrorKey,
  googleErrorParamSchema,
  googleErrorTarget,
  parseGoogleLoginCookie,
} from "@/lib/auth/google-rules";

/** specs/021-google-login research R4, R5, R8 (FR-008, FR-020). */

describe("googleAccountName (FR-008)", () => {
  it("keeps Google's name, trimmed", () => {
    expect(googleAccountName("  Sara Ahmed  ", "sara@example.com")).toBe("Sara Ahmed");
  });

  it("keeps Arabic and mixed script as they are", () => {
    expect(googleAccountName("سارة Ahmed", "s@example.com")).toBe("سارة Ahmed");
  });

  it.each([undefined, null, "", "   "])("uses the part before the @ when the name is %j", (name) => {
    expect(googleAccountName(name, "rose.garden@example.com")).toBe("rose.garden");
  });

  it("shortens to 100 characters", () => {
    expect(googleAccountName("a".repeat(101), "a@example.com")).toBe("a".repeat(100));
    expect(googleAccountName("a".repeat(100), "a@example.com")).toBe("a".repeat(100));
  });

  it("never cuts a character outside the BMP in half", () => {
    const name = `${"a".repeat(99)}🌸🌸`;
    const result = googleAccountName(name, "a@example.com");
    expect(Array.from(result)).toHaveLength(100);
    expect(result.endsWith("🌸")).toBe(true);
  });

  it("shortens a long email local part too", () => {
    expect(Array.from(googleAccountName(undefined, `${"b".repeat(150)}@example.com`))).toHaveLength(100);
  });

  it("trims spaces left at the cut", () => {
    expect(googleAccountName(`${"a".repeat(99)} b`, "a@example.com")).toBe("a".repeat(99));
  });
});

describe("googleErrorKey (research R8)", () => {
  it.each([
    ["access_denied", "cancelled"],
    ["google_email_not_verified", "emailNotVerified"],
    ["account_not_linked", "emailNotVerified"],
    ["google_account_mismatch", "accountMismatch"],
    ["account_already_linked_to_different_user", "accountMismatch"],
    ["state_mismatch", "failed"],
    ["invalid_code", "failed"],
    ["please_restart_the_process", "failed"],
    ["toString", "failed"],
    ["__proto__", "failed"],
    ["", "failed"],
  ])("maps %j to %s", (code, key) => {
    expect(googleErrorKey(code)).toBe(key);
  });

  it("treats a missing code as a general failure", () => {
    expect(googleErrorKey(null)).toBe("failed");
    expect(googleErrorKey(undefined)).toBe("failed");
  });
});

describe("googleErrorTarget", () => {
  it("sends a cancellation back to the starting page", () => {
    expect(googleErrorTarget("cancelled", "signup")).toBe("signup");
    expect(googleErrorTarget("cancelled", "login")).toBe("login");
  });

  it.each(["emailNotVerified", "accountMismatch", "failed"] as const)("sends %s to the login page", (key) => {
    expect(googleErrorTarget(key, "signup")).toBe("login");
  });
});

describe("googleErrorParamSchema", () => {
  it("accepts the four keys and ignores anything else", () => {
    expect(googleErrorParamSchema.parse("cancelled")).toBe("cancelled");
    expect(googleErrorParamSchema.parse("access_denied")).toBeUndefined();
    expect(googleErrorParamSchema.parse(["failed"])).toBeUndefined();
    expect(googleErrorParamSchema.parse(undefined)).toBeUndefined();
  });
});

describe("parseGoogleLoginCookie", () => {
  it("reads a valid value", () => {
    const value = JSON.stringify({ from: "signup", next: "/en/shop", wishlist: "red-roses" });
    expect(parseGoogleLoginCookie(value)).toEqual({ from: "signup", next: "/en/shop", wishlist: "red-roses" });
  });

  it.each([
    undefined,
    "",
    "not json",
    JSON.stringify({ from: "admin", next: "/en", wishlist: null }),
    JSON.stringify({ from: "login", next: 5, wishlist: null }),
    JSON.stringify({ from: "login", next: "/en" }),
    JSON.stringify({ from: "login", next: "x".repeat(2049), wishlist: null }),
  ])("refuses %j", (value) => {
    expect(parseGoogleLoginCookie(value)).toBeNull();
  });
});

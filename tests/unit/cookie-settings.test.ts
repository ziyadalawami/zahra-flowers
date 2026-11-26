import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { identityCookieOptions, isSecureOrigin, productionUrlIssues } from "@/lib/auth/cookie-policy";

// specs/020-roles-security-hardening FR-003, FR-029, FR-033, research R8,
// contracts/http-security.md "Cookies".

const SRC = join(import.meta.dirname, "..", "..", "src");
const read = (path: string) => readFileSync(join(SRC, path), "utf8");

describe("cookie policy", () => {
  it("treats only https origins as secure", () => {
    expect(isSecureOrigin("https://zahra.example")).toBe(true);
    expect(isSecureOrigin("http://localhost:3000")).toBe(false);
    expect(isSecureOrigin("httpsfoo://x")).toBe(false);
  });

  it("refuses an http origin in production only", () => {
    expect(productionUrlIssues({ url: "http://zahra.example", vercelEnv: "production" })).toEqual([
      "must start with https:// in production",
    ]);
    expect(productionUrlIssues({ url: "https://zahra.example", vercelEnv: "production" })).toEqual([]);
    expect(productionUrlIssues({ url: "http://localhost:3000", vercelEnv: "preview" })).toEqual([]);
    expect(productionUrlIssues({ url: "http://localhost:3000", vercelEnv: undefined })).toEqual([]);
  });

  it("hides identity cookies from scripts and other sites", () => {
    expect(identityCookieOptions(true)).toEqual({ httpOnly: true, sameSite: "lax", secure: true, path: "/" });
    expect(identityCookieOptions(false)).toEqual({ httpOnly: true, sameSite: "lax", secure: false, path: "/" });
  });
});

describe("the policy is applied (source checks)", () => {
  it("the guest cart cookie is built from the shared options", () => {
    const source = read("lib/cart/guest-token.ts");
    expect(source).toMatch(/\.\.\.identityCookieOptions\(secure\)/);
    expect(read("app/[locale]/cart/actions.ts")).toContain("guestCookieOptions(SECURE_COOKIES)");
  });

  it("Better Auth uses the same Secure rule and has no session cookie cache", () => {
    const source = read("lib/auth/auth.ts");
    expect(source).toContain("useSecureCookies: SECURE_COOKIES");
    // A cookie cache would let a removed admin role live on until the cache expires (FR-003).
    expect(source).not.toMatch(/cookieCache\s*:/);
  });
});

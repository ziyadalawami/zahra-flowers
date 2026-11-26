import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { identityCookieOptions } from "@/lib/auth/cookie-policy";
import { GUEST_CART_MAX_AGE_DAYS } from "./cart-rules";

/**
 * The guest cart cookie (specs/006-shopping-cart research R4, contracts/routes.md "Cookies"). The
 * browser holds a random token; the database holds only its SHA-256 hash, so a database leak does
 * not let anyone take over a guest's cart.
 */

export const CART_TOKEN_COOKIE = "cart_token";

const DAY_SECONDS = 24 * 60 * 60;
/** 32 random bytes in base64url, without padding. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function createGuestToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashGuestToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** The session cookie's rules plus the guest cart's lifetime (specs/020 FR-033, research R8). */
export function guestCookieOptions(secure: boolean) {
  return { ...identityCookieOptions(secure), maxAge: GUEST_CART_MAX_AGE_DAYS * DAY_SECONDS };
}

/** The guest token from the request's cookies, or null when missing or malformed. */
export function readGuestToken(cookieStore: { get(name: string): { value: string } | undefined }): string | null {
  const value = cookieStore.get(CART_TOKEN_COOKIE)?.value;
  return value && TOKEN_PATTERN.test(value) ? value : null;
}

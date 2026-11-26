import { z } from "zod";

/**
 * Pure rules for Google login (specs/021-google-login research R4, R5, R8), unit-tested in
 * `tests/unit/google-rules.test.ts`.
 */

/** Longest account name, the same rule as sign-up (002 FR-002). */
const NAME_MAX_CODE_POINTS = 100;

/**
 * The name of an account created through Google (FR-008): Google's name, trimmed and shortened
 * to 100 characters, or the part of the email before the "@" when Google gives none. Counted in
 * code points, so an emoji or other character outside the BMP is never cut in half.
 */
export function googleAccountName(name: string | null | undefined, email: string): string {
  const trimmed = (name ?? "").trim();
  const base = trimmed !== "" ? trimmed : (email.split("@", 1)[0] ?? "").trim();
  return Array.from(base).slice(0, NAME_MAX_CODE_POINTS).join("").trim();
}

/** The four Google login failures the pages can show (FR-020). */
export const GOOGLE_ERROR_KEYS = ["cancelled", "emailNotVerified", "accountMismatch", "failed"] as const;
export type GoogleErrorKey = (typeof GOOGLE_ERROR_KEYS)[number];

/** Our own codes, thrown from the Better Auth hooks (research R6) and returned as `?error=`. */
export const GOOGLE_EMAIL_NOT_VERIFIED_CODE = "google_email_not_verified";
export const GOOGLE_ACCOUNT_MISMATCH_CODE = "google_account_mismatch";

const ERROR_KEYS_BY_CODE: Record<string, GoogleErrorKey> = {
  access_denied: "cancelled",
  [GOOGLE_EMAIL_NOT_VERIFIED_CODE]: "emailNotVerified",
  // Better Auth refuses to link an existing account when Google says the email is not verified.
  account_not_linked: "emailNotVerified",
  [GOOGLE_ACCOUNT_MISMATCH_CODE]: "accountMismatch",
  account_already_linked_to_different_user: "accountMismatch",
};

/**
 * Turns the `error` code from Google or Better Auth into a message key (research R8). Anything
 * unknown is the general "Google login didn't work", so a raw code never reaches the page.
 */
export function googleErrorKey(code: string | null | undefined): GoogleErrorKey {
  if (!code) return "failed";
  return Object.hasOwn(ERROR_KEYS_BY_CODE, code) ? ERROR_KEYS_BY_CODE[code] : "failed";
}

export type GoogleLoginFrom = "login" | "signup";

/**
 * Where a failed Google login lands: a cancellation goes back to the page the visitor started
 * from (US1-4); every other failure goes to the login page (spec edge case "Something fails").
 */
export function googleErrorTarget(key: GoogleErrorKey, from: GoogleLoginFrom): GoogleLoginFrom {
  return key === "cancelled" ? from : "login";
}

/** `?google=` on the login and sign-up pages; anything else is ignored. */
export const googleErrorParamSchema = z.enum(GOOGLE_ERROR_KEYS).optional().catch(undefined);

/** Which page started the login, sent by the Google button. */
export const googleLoginFromSchema = z.enum(["login", "signup"]);

/** The pending Google login cookie (data-model.md): set by the start action, read once. */
export const GOOGLE_LOGIN_COOKIE = "google_login";
export const GOOGLE_LOGIN_COOKIE_MAX_AGE_SECONDS = 600;

export const googleLoginCookieSchema = z.object({
  from: googleLoginFromSchema,
  next: z.string().max(2048),
  wishlist: z.string().max(200).nullable(),
});
export type GoogleLoginCookie = z.infer<typeof googleLoginCookieSchema>;

/** Reads the cookie's JSON value; `null` for anything missing or malformed. */
export function parseGoogleLoginCookie(value: string | undefined): GoogleLoginCookie | null {
  if (!value) return null;
  try {
    const parsed = googleLoginCookieSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

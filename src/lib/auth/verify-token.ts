import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Pure checks for email-verification links (research R7, contracts/routes.md).
 *
 * Better Auth 1.7 signs verification tokens as HS256 JWTs with the auth secret. The signature is
 * checked here BEFORE any payload field is trusted, so a forged token can never reveal whether an
 * address has an account (FR-035).
 */

export type TokenCheck =
  | { kind: "invalid" }
  | { kind: "expired"; email: string }
  | { kind: "valid"; email: string; iat: number };

const INVALID: TokenCheck = { kind: "invalid" };

/** A link is "newest" if issued no more than this long before the recorded send time. */
export const NEWEST_TOKEN_TOLERANCE_MS = 5_000;

function decodeJson(part: string): unknown {
  try {
    return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return undefined;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function hasValidSignature(signingInput: string, signature: string, secret: string): boolean {
  const expected = createHmac("sha256", secret).update(signingInput).digest();
  const actual = Buffer.from(signature, "base64url");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function checkTokenSignature(token: string, secret: string, now: Date): TokenCheck {
  const parts = token.split(".");
  if (parts.length !== 3) return INVALID;
  const [encodedHeader, encodedPayload, signature] = parts;

  const header = asRecord(decodeJson(encodedHeader));
  if (header?.alg !== "HS256") return INVALID;
  if (!hasValidSignature(`${encodedHeader}.${encodedPayload}`, signature, secret)) return INVALID;

  // From here on the payload is known to come from us.
  const payload = asRecord(decodeJson(encodedPayload));
  if (!payload) return INVALID;
  const { email, iat, exp, updateTo } = payload;
  if (typeof email !== "string" || typeof iat !== "number" || typeof exp !== "number") {
    return INVALID;
  }
  // Change-email tokens are a Better Auth feature we don't use.
  if (updateTo !== undefined) return INVALID;

  if (exp * 1000 <= now.getTime()) return { kind: "expired", email };
  return { kind: "valid", email, iat };
}

/** Only the newest verification link works (FR-008, data-model.md "Newest only"). */
export function isNewestToken(iatSeconds: number, emailVerificationSentAt: Date | null): boolean {
  if (emailVerificationSentAt === null) return true;
  return iatSeconds * 1000 >= emailVerificationSentAt.getTime() - NEWEST_TOKEN_TOLERANCE_MS;
}

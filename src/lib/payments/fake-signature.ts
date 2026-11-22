import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signatures for the fake gateway's events (specs/015-card-payments research R2): the same idea as
 * Stripe's — HMAC-SHA256 over `${timestamp}.${body}`, sent as `t=…,v1=…`, with a 5-minute tolerance.
 * Pure apart from `node:crypto`, so it is unit-tested directly.
 */

export const FAKE_SIGNATURE_HEADER = "x-fake-signature";
export const SIGNATURE_TOLERANCE_SECONDS = 300;

function digest(secret: string, timestamp: number, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export function signFakeEvent(body: string, secret: string, timestamp: number): string {
  return `t=${timestamp},v1=${digest(secret, timestamp, body)}`;
}

/** True when the header was made with `secret` for this exact body, at most 5 minutes ago. */
export function verifyFakeSignature(
  body: string,
  header: string | null,
  secret: string,
  nowSeconds: number,
): boolean {
  if (!header) return false;
  const parts = new Map(
    header.split(",").map((part) => {
      const [key, ...rest] = part.split("=");
      return [key?.trim() ?? "", rest.join("=")] as const;
    }),
  );
  const timestamp = Number(parts.get("t"));
  const given = parts.get("v1") ?? "";
  if (!Number.isInteger(timestamp) || !/^[0-9a-f]{64}$/.test(given)) return false;
  if (Math.abs(nowSeconds - timestamp) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const expected = Buffer.from(digest(secret, timestamp, body), "hex");
  return timingSafeEqual(expected, Buffer.from(given, "hex"));
}

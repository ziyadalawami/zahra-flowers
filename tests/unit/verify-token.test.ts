import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { checkTokenSignature, isNewestToken } from "@/lib/auth/verify-token";

const SECRET = "unit-test-secret-0123456789abcdefghijklmnop";
const NOW = new Date("2026-11-14T12:00:00Z");
const NOW_S = Math.floor(NOW.getTime() / 1000);

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function sign(payload: unknown, { secret = SECRET, header = { alg: "HS256" } } = {}): string {
  const head = encode(header);
  const body = encode(payload);
  const signature = createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${signature}`;
}

const PAYLOAD = { email: "sara@example.com", userId: "u1", iat: NOW_S - 60, exp: NOW_S + 3600 };

describe("checkTokenSignature (research R7, FR-035)", () => {
  it("accepts a correctly signed, unexpired token", () => {
    expect(checkTokenSignature(sign(PAYLOAD), SECRET, NOW)).toEqual({
      kind: "valid",
      email: "sara@example.com",
      iat: PAYLOAD.iat,
    });
  });

  it("rejects a token signed with another secret", () => {
    expect(checkTokenSignature(sign(PAYLOAD, { secret: "other" }), SECRET, NOW)).toEqual({
      kind: "invalid",
    });
  });

  it("rejects a token whose payload was edited after signing", () => {
    const [head, , signature] = sign(PAYLOAD).split(".");
    const forged = `${head}.${encode({ ...PAYLOAD, email: "victim@example.com" })}.${signature}`;
    expect(checkTokenSignature(forged, SECRET, NOW)).toEqual({ kind: "invalid" });
  });

  it("rejects an unsigned token", () => {
    const [head, body] = sign(PAYLOAD).split(".");
    expect(checkTokenSignature(`${head}.${body}.`, SECRET, NOW)).toEqual({ kind: "invalid" });
    const none = `${encode({ alg: "none" })}.${body}.`;
    expect(checkTokenSignature(none, SECRET, NOW)).toEqual({ kind: "invalid" });
  });

  it("rejects another algorithm even when the HMAC matches", () => {
    expect(checkTokenSignature(sign(PAYLOAD, { header: { alg: "HS512" } }), SECRET, NOW)).toEqual({
      kind: "invalid",
    });
  });

  it("rejects garbled tokens", () => {
    for (const token of ["", "abc", "a.b", "a.b.c.d", "!!!.###.$$$", `${encode("x")}.${encode(1)}.x`]) {
      expect(checkTokenSignature(token, SECRET, NOW)).toEqual({ kind: "invalid" });
    }
  });

  it("rejects payloads without an email or iat, and change-email tokens", () => {
    expect(checkTokenSignature(sign({ ...PAYLOAD, email: undefined }), SECRET, NOW).kind).toBe("invalid");
    expect(checkTokenSignature(sign({ ...PAYLOAD, iat: undefined }), SECRET, NOW).kind).toBe("invalid");
    expect(checkTokenSignature(sign({ ...PAYLOAD, exp: undefined }), SECRET, NOW).kind).toBe("invalid");
    expect(checkTokenSignature(sign({ ...PAYLOAD, updateTo: "x@example.com" }), SECRET, NOW).kind).toBe(
      "invalid",
    );
  });

  it("reports an expired but correctly signed token with its email", () => {
    expect(checkTokenSignature(sign({ ...PAYLOAD, exp: NOW_S - 1 }), SECRET, NOW)).toEqual({
      kind: "expired",
      email: "sara@example.com",
    });
    expect(checkTokenSignature(sign({ ...PAYLOAD, exp: NOW_S }), SECRET, NOW).kind).toBe("expired");
  });

  it("never reports expired for a forged token", () => {
    const [head, , signature] = sign({ ...PAYLOAD, exp: NOW_S - 1 }).split(".");
    const forged = `${head}.${encode({ ...PAYLOAD, exp: NOW_S - 1, email: "x@example.com" })}.${signature}`;
    expect(checkTokenSignature(forged, SECRET, NOW)).toEqual({ kind: "invalid" });
  });
});

describe("isNewestToken (FR-008)", () => {
  const sentAt = new Date(NOW.getTime());

  it("accepts a token issued at the recorded send time", () => {
    expect(isNewestToken(NOW_S, sentAt)).toBe(true);
  });

  it("accepts a token issued up to 5 seconds before the send time", () => {
    expect(isNewestToken(NOW_S - 5, sentAt)).toBe(true);
  });

  it("rejects a token issued more than 5 seconds before the send time", () => {
    expect(isNewestToken(NOW_S - 6, sentAt)).toBe(false);
  });

  it("accepts any token when no send time is recorded", () => {
    expect(isNewestToken(NOW_S - 1000, null)).toBe(true);
  });
});

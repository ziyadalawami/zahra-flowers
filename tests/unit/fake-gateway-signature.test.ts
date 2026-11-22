import { describe, expect, it } from "vitest";
import { signFakeEvent, verifyFakeSignature } from "@/lib/payments/fake-signature";

/** specs/015-card-payments research R2. */

const SECRET = "s".repeat(32);
const BODY = JSON.stringify({ id: "fake_evt_1", type: "checkout.session.completed" });
const NOW = 1_800_000_000;

describe("fake gateway signatures", () => {
  it("verifies a fresh signature for the same body and secret", () => {
    expect(verifyFakeSignature(BODY, signFakeEvent(BODY, SECRET, NOW), SECRET, NOW + 10)).toBe(true);
  });

  it("refuses a tampered body or a different secret", () => {
    const header = signFakeEvent(BODY, SECRET, NOW);
    expect(verifyFakeSignature(`${BODY} `, header, SECRET, NOW)).toBe(false);
    expect(verifyFakeSignature(BODY, header, "t".repeat(32), NOW)).toBe(false);
  });

  it("refuses signatures older or newer than 5 minutes", () => {
    const header = signFakeEvent(BODY, SECRET, NOW);
    expect(verifyFakeSignature(BODY, header, SECRET, NOW + 300)).toBe(true);
    expect(verifyFakeSignature(BODY, header, SECRET, NOW + 301)).toBe(false);
    expect(verifyFakeSignature(BODY, header, SECRET, NOW - 301)).toBe(false);
  });

  it.each([null, "", "t=abc,v1=00", "v1=" + "a".repeat(64), `t=${NOW},v1=xyz`])("refuses the malformed header %j", (header) => {
    expect(verifyFakeSignature(BODY, header, SECRET, NOW)).toBe(false);
  });
});

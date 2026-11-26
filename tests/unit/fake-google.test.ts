import { describe, expect, it } from "vitest";
import { readFakeGoogleCode, signFakeGoogleCode, type FakeGoogleIdentity } from "@/lib/auth/fake-google";

/** specs/021-google-login research R13: the stand-in Google's codes can't be forged. */

const SECRET = "test-secret-0123456789-0123456789-abc";
const IDENTITY: FakeGoogleIdentity = { sub: "1234567890", email: "sara@example.com", name: "سارة", emailVerified: true };

describe("fake Google codes", () => {
  it("round-trips an identity", () => {
    expect(readFakeGoogleCode(signFakeGoogleCode(IDENTITY, SECRET), SECRET)).toEqual(IDENTITY);
  });

  it("refuses a changed identity", () => {
    const [, sig] = signFakeGoogleCode(IDENTITY, SECRET).split(".");
    const other = Buffer.from(JSON.stringify({ ...IDENTITY, email: "admin@example.com" })).toString("base64url");
    expect(readFakeGoogleCode(`${other}.${sig}`, SECRET)).toBeNull();
  });

  it("refuses a changed signature", () => {
    const [payload, sig] = signFakeGoogleCode(IDENTITY, SECRET).split(".");
    const flipped = `${sig.slice(0, -1)}${sig.endsWith("A") ? "B" : "A"}`;
    expect(readFakeGoogleCode(`${payload}.${flipped}`, SECRET)).toBeNull();
  });

  it("refuses a code signed with another secret", () => {
    expect(readFakeGoogleCode(signFakeGoogleCode(IDENTITY, `${SECRET}x`), SECRET)).toBeNull();
  });

  it.each(["", "abc", "a.b.c", ".", "e30.", "not-base64.sig"])("refuses the malformed code %j", (code) => {
    expect(readFakeGoogleCode(code, SECRET)).toBeNull();
  });

  it("refuses a correctly signed identity that breaks the schema", () => {
    expect(readFakeGoogleCode(signFakeGoogleCode({ ...IDENTITY, sub: "" }, SECRET), SECRET)).toBeNull();
    expect(readFakeGoogleCode(signFakeGoogleCode({ ...IDENTITY, email: "" }, SECRET), SECRET)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { isConnectionError, shouldHoldSubmit } from "@/lib/connection/connection-rules";

// specs/023-offline-forms data-model.md "Pure rules", research R2 and R3.

function withDigest<T extends Error>(error: T): T {
  return Object.assign(error, { digest: "123" });
}

describe("shouldHoldSubmit", () => {
  it("holds a submit only while offline", () => {
    expect(shouldHoldSubmit(false)).toBe(true);
    expect(shouldHoldSubmit(true)).toBe(false);
  });
});

describe("isConnectionError", () => {
  it("treats a failed fetch (TypeError without a digest) as a connection error", () => {
    expect(isConnectionError(new TypeError("Failed to fetch"), true)).toBe(true);
  });

  it("does not depend on the browser's wording", () => {
    expect(isConnectionError(new TypeError("Load failed"), true)).toBe(true);
    expect(isConnectionError(new TypeError("NetworkError when attempting to fetch resource."), true)).toBe(true);
  });

  it("keeps server errors, which carry a digest, on the general page", () => {
    expect(isConnectionError(withDigest(new TypeError("x")), true)).toBe(false);
    expect(isConnectionError(withDigest(new Error("x")), true)).toBe(false);
  });

  it("treats any error while offline as a connection error", () => {
    expect(isConnectionError(withDigest(new Error("x")), false)).toBe(true);
    expect(isConnectionError("anything", false)).toBe(true);
  });

  it("ignores other values while online", () => {
    expect(isConnectionError(null, true)).toBe(false);
    expect(isConnectionError("Failed to fetch", true)).toBe(false);
    expect(isConnectionError(new Error("Failed to fetch"), true)).toBe(false);
  });
});

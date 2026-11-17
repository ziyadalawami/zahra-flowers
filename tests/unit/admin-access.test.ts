import { describe, expect, it } from "vitest";
import { ADMIN_SESSION_MAX_AGE_MS, adminAccess, type AdminSessionInput } from "@/lib/admin/access-rules";

// specs/008-admin-panel FR-002, FR-003, FR-003a, research R2.

const NOW = new Date("2026-11-17T12:00:00.000Z");

function session(isAdmin: boolean, ageMs: number): AdminSessionInput {
  return { user: { isAdmin }, session: { createdAt: new Date(NOW.getTime() - ageMs) } };
}

describe("adminAccess", () => {
  it("sends a visitor without a session to log in", () => {
    expect(adminAccess({ session: null, now: NOW })).toBe("login");
  });

  it("sends a customer who isn't an admin home, whatever the session's age", () => {
    expect(adminAccess({ session: session(false, 0), now: NOW })).toBe("home");
    expect(adminAccess({ session: session(false, ADMIN_SESSION_MAX_AGE_MS + 1), now: NOW })).toBe("home");
  });

  it("lets in an admin who logged in recently", () => {
    expect(adminAccess({ session: session(true, 0), now: NOW })).toBe("ok");
    expect(adminAccess({ session: session(true, 60_000), now: NOW })).toBe("ok");
  });

  it("still lets in an admin whose login is exactly 12 hours old", () => {
    expect(ADMIN_SESSION_MAX_AGE_MS).toBe(12 * 60 * 60 * 1000);
    expect(adminAccess({ session: session(true, ADMIN_SESSION_MAX_AGE_MS), now: NOW })).toBe("ok");
  });

  it("asks an admin to log in again once the login is older than 12 hours", () => {
    expect(adminAccess({ session: session(true, ADMIN_SESSION_MAX_AGE_MS + 1), now: NOW })).toBe("reauth");
    expect(adminAccess({ session: session(true, 13 * 60 * 60 * 1000), now: NOW })).toBe("reauth");
  });
});

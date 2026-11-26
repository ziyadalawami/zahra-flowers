import { describe, expect, it } from "vitest";
import { googleEnvIssues, googleLoginMode, type GoogleEnvValues } from "@/lib/auth/google-env";

/** specs/021-google-login contracts/environment.md (FR-006, research R12). */

const paths = (values: GoogleEnvValues) => googleEnvIssues(values).map((issue) => issue.path);
const GOOGLE_OK: GoogleEnvValues = { GOOGLE_LOGIN: "google", GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" };

describe("googleEnvIssues", () => {
  it("accepts Google login turned off", () => {
    expect(paths({})).toEqual([]);
    expect(paths({ GOOGLE_LOGIN: "" })).toEqual([]);
    expect(paths({ GOOGLE_LOGIN: "  " })).toEqual([]);
  });

  it("accepts Google with both credentials", () => {
    expect(paths(GOOGLE_OK)).toEqual([]);
    expect(paths({ ...GOOGLE_OK, VERCEL_ENV: "production" })).toEqual([]);
  });

  it("needs each Google credential", () => {
    expect(paths({ ...GOOGLE_OK, GOOGLE_CLIENT_ID: undefined })).toEqual(["GOOGLE_CLIENT_ID"]);
    expect(paths({ ...GOOGLE_OK, GOOGLE_CLIENT_SECRET: " " })).toEqual(["GOOGLE_CLIENT_SECRET"]);
    expect(paths({ GOOGLE_LOGIN: "google" })).toEqual(["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]);
  });

  it("allows the fake locally and on previews, never in production", () => {
    expect(paths({ GOOGLE_LOGIN: "fake" })).toEqual([]);
    expect(paths({ GOOGLE_LOGIN: "fake", VERCEL_ENV: "preview" })).toEqual([]);
    expect(paths({ GOOGLE_LOGIN: "fake", VERCEL_ENV: "production" })).toEqual(["GOOGLE_LOGIN"]);
  });

  it.each(["Google", "true", "on", "apple"])("refuses the unknown value %j", (value) => {
    expect(paths({ GOOGLE_LOGIN: value })).toEqual(["GOOGLE_LOGIN"]);
  });
});

describe("googleLoginMode", () => {
  it("returns the mode, or null when off or invalid", () => {
    expect(googleLoginMode(GOOGLE_OK)).toBe("google");
    expect(googleLoginMode({ GOOGLE_LOGIN: "fake" })).toBe("fake");
    expect(googleLoginMode({})).toBeNull();
    expect(googleLoginMode({ GOOGLE_LOGIN: "other" })).toBeNull();
  });
});

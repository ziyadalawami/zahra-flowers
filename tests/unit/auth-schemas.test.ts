import { describe, expect, it } from "vitest";
import {
  localeSchema,
  loginSchema,
  resetPasswordSchema,
  returnPathSchema,
  signUpSchema,
  toFieldErrors,
  tokenSchema,
} from "@/lib/auth/schemas";

const VALID = { name: "Sara", email: "sara@example.com", password: "password1" };

function signUpErrors(input: Record<string, unknown>) {
  const result = signUpSchema.safeParse(input);
  return result.success ? {} : toFieldErrors(result.error);
}

describe("sign-up schema (FR-002–FR-004)", () => {
  it("accepts valid input", () => {
    expect(signUpSchema.safeParse(VALID).success).toBe(true);
  });

  it("trims the name and accepts 1 and 100 characters", () => {
    const one = signUpSchema.parse({ ...VALID, name: "  S  " });
    expect(one.name).toBe("S");
    expect(signUpSchema.safeParse({ ...VALID, name: "a".repeat(100) }).success).toBe(true);
  });

  it("rejects empty and 101-character names", () => {
    expect(signUpErrors({ ...VALID, name: "   " })).toEqual({ name: "nameRequired" });
    expect(signUpErrors({ ...VALID, name: "a".repeat(101) })).toEqual({ name: "nameTooLong" });
  });

  it("accepts Arabic, Latin and mixed names", () => {
    for (const name of ["سارة أحمد", "Sara Ahmed", "Sara سارة"]) {
      expect(signUpSchema.safeParse({ ...VALID, name }).success).toBe(true);
    }
  });

  it("counts Arabic names in characters", () => {
    expect(signUpSchema.safeParse({ ...VALID, name: "س".repeat(100) }).success).toBe(true);
    expect(signUpErrors({ ...VALID, name: "س".repeat(101) })).toEqual({ name: "nameTooLong" });
  });

  it("normalizes email case and surrounding spaces (FR-003)", () => {
    const parsed = signUpSchema.parse({ ...VALID, email: " Sara@Example.com " });
    expect(parsed.email).toBe("sara@example.com");
  });

  it("rejects missing and invalid emails", () => {
    expect(signUpErrors({ ...VALID, email: "" })).toEqual({ email: "emailRequired" });
    expect(signUpErrors({ ...VALID, email: null })).toEqual({ email: "emailRequired" });
    expect(signUpErrors({ ...VALID, email: "not-an-email" })).toEqual({ email: "emailInvalid" });
  });

  it("enforces 8–128 password characters", () => {
    expect(signUpErrors({ ...VALID, password: "" })).toEqual({ password: "passwordRequired" });
    expect(signUpErrors({ ...VALID, password: "a".repeat(7) })).toEqual({
      password: "passwordTooShort",
    });
    expect(signUpSchema.safeParse({ ...VALID, password: "a".repeat(8) }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...VALID, password: "a".repeat(128) }).success).toBe(true);
    expect(signUpErrors({ ...VALID, password: "a".repeat(129) })).toEqual({
      password: "passwordTooLong",
    });
  });

  it("does not trim passwords", () => {
    expect(signUpSchema.parse({ ...VALID, password: "  pass  word  " }).password).toBe(
      "  pass  word  ",
    );
    expect(signUpErrors({ ...VALID, password: "   short" })).toEqual({});
  });

  it("reports every problem field at once", () => {
    expect(signUpErrors({ name: "", email: "x", password: "1" })).toEqual({
      name: "nameRequired",
      email: "emailInvalid",
      password: "passwordTooShort",
    });
  });
});

describe("login schema", () => {
  it("does not apply the password rules at login", () => {
    expect(loginSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
  });

  it("requires a password", () => {
    const result = loginSchema.safeParse({ email: "a@b.co", password: "" });
    expect(result.success ? {} : toFieldErrors(result.error)).toEqual({
      password: "passwordRequired",
    });
  });
});

describe("reset password schema (FR-025)", () => {
  it("accepts matching passwords", () => {
    expect(
      resetPasswordSchema.safeParse({ password: "password1", confirmPassword: "password1" })
        .success,
    ).toBe(true);
  });

  it("rejects mismatched passwords on the confirm field", () => {
    const result = resetPasswordSchema.safeParse({
      password: "password1",
      confirmPassword: "password2",
    });
    expect(result.success ? {} : toFieldErrors(result.error)).toEqual({
      confirmPassword: "passwordsDoNotMatch",
    });
  });
});

describe("token schema", () => {
  it("accepts tokens up to 2,048 characters", () => {
    expect(tokenSchema.safeParse("a".repeat(2048)).success).toBe(true);
  });

  it("rejects empty and 2,049-character tokens", () => {
    expect(tokenSchema.safeParse("").success).toBe(false);
    expect(tokenSchema.safeParse("a".repeat(2049)).success).toBe(false);
  });
});

describe("locale schema", () => {
  it("accepts only en and ar", () => {
    expect(localeSchema.safeParse("en").success).toBe(true);
    expect(localeSchema.safeParse("ar").success).toBe(true);
    expect(localeSchema.safeParse("fr").success).toBe(false);
  });
});

describe("return path schema (R12)", () => {
  it("turns unsafe values into the locale home", () => {
    expect(returnPathSchema("ar").parse("//evil.com")).toBe("/ar");
    expect(returnPathSchema("ar").parse(undefined)).toBe("/ar");
  });

  it("keeps safe paths", () => {
    expect(returnPathSchema("en").parse("/en/shop")).toBe("/en/shop");
  });
});

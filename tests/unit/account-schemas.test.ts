import { describe, expect, it } from "vitest";
import { passwordChangeSchema, toPasswordFieldErrors } from "@/lib/account/password-schema";
import { addressIdSchema, savedAddressSchema, toAddressFieldErrors } from "@/lib/account/address-schema";
import { profileSchema, toProfileFieldErrors } from "@/lib/account/profile-schema";

function profileErrors(input: Record<string, unknown>) {
  const result = profileSchema.safeParse(input);
  return result.success ? {} : toProfileFieldErrors(result.error);
}

describe("profile schema (specs/009-user-profile FR-004, FR-005)", () => {
  it("trims the name and accepts any script, counting code points", () => {
    expect(profileSchema.parse({ name: "  سارة  ", phone: "" }).name).toBe("سارة");
    expect(profileSchema.safeParse({ name: "ن".repeat(100), phone: "" }).success).toBe(true);
    expect(profileSchema.safeParse({ name: "🌷".repeat(100), phone: "" }).success).toBe(true);
  });

  it("rejects an empty name and a 101-character name", () => {
    expect(profileErrors({ name: "   ", phone: "" })).toEqual({ name: "nameRequired" });
    expect(profileErrors({ name: "a".repeat(101), phone: "" })).toEqual({ name: "nameTooLong" });
    expect(profileErrors({ phone: "" })).toEqual({ name: "nameRequired" });
  });

  it("treats an empty phone as no phone", () => {
    expect(profileSchema.parse({ name: "Sara", phone: "  " }).phone).toBeNull();
    // An absent form field arrives as null from FormData.get.
    expect(profileSchema.parse({ name: "Sara", phone: null }).phone).toBeNull();
  });

  it("normalizes Arabic-Indic digits, spaces and dashes, and keeps a leading +", () => {
    expect(profileSchema.parse({ name: "Sara", phone: "٠٥٠ ١٢٣-٤٥٦٧" }).phone).toBe("0501234567");
    expect(profileSchema.parse({ name: "Sara", phone: "+966 50 123 4567" }).phone).toBe("+966501234567");
  });

  it("rejects phones with fewer than 7 or more than 15 digits", () => {
    expect(profileErrors({ name: "Sara", phone: "123456" })).toEqual({ phone: "invalidPhone" });
    expect(profileErrors({ name: "Sara", phone: "1".repeat(16) })).toEqual({ phone: "invalidPhone" });
    expect(profileErrors({ name: "Sara", phone: "12" })).toEqual({ phone: "invalidPhone" });
  });
});

const ADDRESS = {
  label: "",
  recipientName: "Sara",
  recipientPhone: "050 123 4567",
  addressStreet: "12 Rose Street",
  addressArea: "Al Olaya",
  addressCity: "Riyadh",
  addressNotes: "",
};

function addressErrors(input: Record<string, unknown>) {
  const result = savedAddressSchema.safeParse(input);
  return result.success ? {} : toAddressFieldErrors(result.error);
}

describe("saved address schema (FR-009, research R4)", () => {
  it("accepts a valid address, with a blank label and notes stored as null", () => {
    const parsed = savedAddressSchema.parse(ADDRESS);
    expect(parsed.label).toBeNull();
    expect(parsed.addressNotes).toBeNull();
    expect(parsed.recipientPhone).toBe("0501234567");
  });

  it("keeps the checkout rules for every recipient and address field", () => {
    expect(addressErrors({ ...ADDRESS, recipientName: " " })).toEqual({ recipientName: "required" });
    expect(addressErrors({ ...ADDRESS, recipientName: "a".repeat(101) })).toEqual({ recipientName: "tooLong" });
    expect(addressErrors({ ...ADDRESS, addressStreet: "a\nb" })).toEqual({ addressStreet: "singleLine" });
    expect(addressErrors({ ...ADDRESS, addressStreet: "a".repeat(201) })).toEqual({ addressStreet: "tooLong" });
    expect(addressErrors({ ...ADDRESS, addressArea: "a".repeat(101) })).toEqual({ addressArea: "tooLong" });
    expect(addressErrors({ ...ADDRESS, addressCity: "" })).toEqual({ addressCity: "required" });
    expect(addressErrors({ ...ADDRESS, addressNotes: "a".repeat(301) })).toEqual({ addressNotes: "tooLong" });
    expect(savedAddressSchema.safeParse({ ...ADDRESS, addressNotes: "Floor 3\nGate B" }).success).toBe(true);
    expect(addressErrors({ ...ADDRESS, recipientPhone: "" })).toEqual({ recipientPhone: "required" });
    expect(addressErrors({ ...ADDRESS, recipientPhone: "12" })).toEqual({ recipientPhone: "invalidPhone" });
  });

  it("allows a one-line label of at most 40 code points", () => {
    expect(savedAddressSchema.parse({ ...ADDRESS, label: "  أمي  " }).label).toBe("أمي");
    expect(savedAddressSchema.safeParse({ ...ADDRESS, label: "🌷".repeat(40) }).success).toBe(true);
    expect(addressErrors({ ...ADDRESS, label: "a".repeat(41) })).toEqual({ label: "tooLong" });
    expect(addressErrors({ ...ADDRESS, label: "Home\nOffice" })).toEqual({ label: "singleLine" });
  });
});

describe("address id (contracts/routes.md)", () => {
  it("accepts a cuid and rejects anything else", () => {
    expect(addressIdSchema.safeParse("cmhx1y2z30000abcd1234efgh").success).toBe(true);
    expect(addressIdSchema.safeParse("").success).toBe(false);
    expect(addressIdSchema.safeParse("a".repeat(65)).success).toBe(false);
    expect(addressIdSchema.safeParse("../etc").success).toBe(false);
    expect(addressIdSchema.safeParse("ABC-1").success).toBe(false);
  });
});

describe("passwordChangeSchema (FR-020, FR-021)", () => {
  function errors(currentPassword: unknown, newPassword: unknown) {
    const result = passwordChangeSchema.safeParse({ currentPassword, newPassword });
    return result.success ? {} : toPasswordFieldErrors(result.error);
  }

  it("accepts a valid change and never trims", () => {
    const result = passwordChangeSchema.safeParse({ currentPassword: " old pass ", newPassword: " new pass 1 " });
    expect(result.success && result.data).toEqual({ currentPassword: " old pass ", newPassword: " new pass 1 " });
  });

  it("requires the current password and caps it at 128", () => {
    expect(errors("", "new password").currentPassword).toBe("passwordRequired");
    expect(errors(null, "new password").currentPassword).toBe("passwordRequired");
    expect(errors("x".repeat(129), "new password").currentPassword).toBe("passwordTooLong");
  });

  it("applies the sign-up rules to the new password", () => {
    expect(errors("old password", "short").newPassword).toBe("passwordTooShort");
    expect(errors("old password", "x".repeat(129)).newPassword).toBe("passwordTooLong");
    expect(errors("old password", "").newPassword).toBe("passwordRequired");
  });

  it("refuses a new password equal to the current one", () => {
    expect(errors("same password", "same password")).toEqual({ newPassword: "passwordUnchanged" });
  });
});

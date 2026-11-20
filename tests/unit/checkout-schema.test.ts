import { describe, expect, it } from "vitest";
import {
  ADDRESS_AREA_MAX,
  ADDRESS_CITY_MAX,
  ADDRESS_NOTES_MAX,
  ADDRESS_STREET_MAX,
  CHECKOUT_ERROR_KEYS,
  CHECKOUT_FIELDS,
  GIFT_MESSAGE_MAX,
  RECIPIENT_NAME_MAX,
  checkoutDetailsSchema,
  countCodePoints,
  normalizePhone,
  parseCheckoutAddressNotice,
  parseCheckoutAddressParam,
  toCheckoutFieldErrors,
  type CheckoutField,
} from "@/lib/checkout/checkout-schema";

const VALID = {
  recipientName: "Layla Hassan",
  recipientPhone: "+966 50 123 4567",
  recipientIsBuyer: null,
  addressStreet: "12 Garden Street, Building 4",
  addressArea: "Al Olaya",
  addressCity: "Riyadh",
  addressNotes: "",
  deliveryDate: "2026-11-20",
  deliverySlot: "afternoon",
  giftMessage: "",
};

function parse(overrides: Partial<Record<keyof typeof VALID, string | null>>) {
  return checkoutDetailsSchema.safeParse({ ...VALID, ...overrides });
}

function errorFor(field: CheckoutField, value: string | null) {
  const result = parse({ [field]: value });
  if (result.success) return null;
  return toCheckoutFieldErrors(result.error)[field] ?? null;
}

describe("constants", () => {
  it("match the spec's limits (FR-008)", () => {
    expect([RECIPIENT_NAME_MAX, ADDRESS_STREET_MAX, ADDRESS_AREA_MAX, ADDRESS_CITY_MAX, ADDRESS_NOTES_MAX, GIFT_MESSAGE_MAX]).toEqual([
      100, 200, 100, 100, 300, 250,
    ]);
  });
});

describe("countCodePoints", () => {
  it("counts emoji and Arabic letters once each", () => {
    expect(countCodePoints("abc")).toBe(3);
    expect(countCodePoints("🌷")).toBe(1);
    expect(countCodePoints("وردة")).toBe(4);
  });
});

describe("normalizePhone", () => {
  it("removes spaces, dashes and direction marks", () => {
    expect(normalizePhone("+966 50-123 4567")).toBe("+966501234567");
    expect(normalizePhone("‎+966 50 123 4567‏")).toBe("+966501234567");
    expect(normalizePhone("050؜1234567")).toBe("0501234567");
  });

  it("converts Arabic-Indic and Eastern Arabic-Indic digits", () => {
    expect(normalizePhone("٠٥٠١٢٣٤٥٦٧")).toBe("0501234567");
    expect(normalizePhone("۰۵۰۱۲۳۴۵۶۷")).toBe("0501234567");
  });

  it("accepts 7 to 15 digits with an optional leading +", () => {
    expect(normalizePhone("1234567")).toBe("1234567");
    expect(normalizePhone("+123456789012345")).toBe("+123456789012345");
  });

  it.each(["123456", "1234567890123456", "05012abc67", "++1234567", "12+34567", "", "   "])("rejects %j", (value) => {
    expect(normalizePhone(value)).toBeNull();
  });
});

describe("checkoutDetailsSchema", () => {
  it("accepts valid details and normalizes them", () => {
    const result = parse({ recipientName: "  Layla Hassan  ", addressNotes: "  ", giftMessage: "" });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data).toEqual({
      recipientName: "Layla Hassan",
      recipientPhone: "+966501234567",
      recipientIsBuyer: false,
      addressStreet: "12 Garden Street, Building 4",
      addressArea: "Al Olaya",
      addressCity: "Riyadh",
      addressNotes: null,
      deliveryDate: "2026-11-20",
      deliverySlot: "AFTERNOON",
      giftMessage: null,
    });
  });

  it("reads the recipient checkbox", () => {
    const result = parse({ recipientIsBuyer: "on" });
    expect(result.success && result.data.recipientIsBuyer).toBe(true);
  });

  it.each<[CheckoutField]>([["recipientName"], ["recipientPhone"], ["addressStreet"], ["addressArea"], ["addressCity"], ["deliveryDate"]])(
    "requires %s",
    (field) => {
      expect(errorFor(field, "")).toBe("required");
      expect(errorFor(field, "   \n ")).toBe("required");
      expect(errorFor(field, null)).toBe("required");
    },
  );

  it.each<[CheckoutField, number]>([
    ["recipientName", RECIPIENT_NAME_MAX],
    ["addressStreet", ADDRESS_STREET_MAX],
    ["addressArea", ADDRESS_AREA_MAX],
    ["addressCity", ADDRESS_CITY_MAX],
    ["addressNotes", ADDRESS_NOTES_MAX],
    ["giftMessage", GIFT_MESSAGE_MAX],
  ])("limits %s to %i code points", (field, max) => {
    expect(errorFor(field, "و".repeat(max))).toBeNull();
    expect(errorFor(field, "و".repeat(max + 1))).toBe("tooLong");
  });

  it("counts an emoji once in the gift message", () => {
    expect(errorFor("giftMessage", "🌷".repeat(GIFT_MESSAGE_MAX))).toBeNull();
    expect(errorFor("giftMessage", "🌷".repeat(GIFT_MESSAGE_MAX + 1))).toBe("tooLong");
  });

  it("rejects line breaks in single-line fields", () => {
    expect(errorFor("recipientName", "Layla\nHassan")).toBe("singleLine");
    expect(errorFor("addressStreet", "12 Garden\r\nStreet")).toBe("singleLine");
    expect(errorFor("addressCity", "Riyadh\n")).toBeNull();
  });

  it("keeps line breaks in notes and the gift message, normalized to LF", () => {
    const result = parse({ addressNotes: "Floor 3\r\nRing twice", giftMessage: "  Happy day!\r\n\r\nWith love  " });
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.addressNotes).toBe("Floor 3\nRing twice");
    expect(result.data.giftMessage).toBe("Happy day!\n\nWith love");
  });

  it("treats a blank gift message as no message", () => {
    const result = parse({ giftMessage: " \n\r\n  " });
    expect(result.success && result.data.giftMessage).toBeNull();
  });

  it("checks the phone", () => {
    expect(errorFor("recipientPhone", "12345")).toBe("invalidPhone");
    expect(errorFor("recipientPhone", "٠٥٠١٢٣٤٥٦٧")).toBeNull();
  });

  it("checks the date's format and that it exists", () => {
    expect(errorFor("deliveryDate", "2026-02-30")).toBe("invalidDate");
    expect(errorFor("deliveryDate", "20/11/2026")).toBe("invalidDate");
    expect(errorFor("deliveryDate", " 2026-11-20 ")).toBeNull();
  });
});

describe("deliverySlot (specs/012-delivery-slots-fee FR-005)", () => {
  it("is a field of the form, after the date", () => {
    expect(CHECKOUT_FIELDS.indexOf("deliverySlot")).toBe(CHECKOUT_FIELDS.indexOf("deliveryDate") + 1);
  });

  it.each([
    ["morning", "MORNING"],
    ["afternoon", "AFTERNOON"],
    ["evening", "EVENING"],
  ])("reads %s as %s", (value, key) => {
    const result = parse({ deliverySlot: value });
    expect(result.success && result.data.deliverySlot).toBe(key);
  });

  it.each(["", null, "night", "MORNING", " morning "])("requires a known slot, not %j", (value) => {
    expect(errorFor("deliverySlot", value)).toBe("required");
  });

  it("has error keys for slots that can't be booked", () => {
    expect(CHECKOUT_ERROR_KEYS).toEqual(expect.arrayContaining(["slotFull", "slotOff", "slotTooLate", "dateFull"]));
  });
});

describe("saved address choice in the URL (specs/009-user-profile research R6)", () => {
  it("accepts new and an id-shaped value, and ignores anything else", () => {
    expect(parseCheckoutAddressParam("new")).toBe("new");
    expect(parseCheckoutAddressParam("cmhx1y2z30000abcd1234efgh")).toBe("cmhx1y2z30000abcd1234efgh");
    expect(parseCheckoutAddressParam("")).toBeUndefined();
    expect(parseCheckoutAddressParam(["new"])).toBeUndefined();
    expect(parseCheckoutAddressParam("../x")).toBeUndefined();
    expect(parseCheckoutAddressParam("a".repeat(65))).toBeUndefined();
  });

  it("reads only the known review notices", () => {
    expect(parseCheckoutAddressNotice("saved")).toBe("saved");
    expect(parseCheckoutAddressNotice("notSaved")).toBe("notSaved");
    expect(parseCheckoutAddressNotice("saveFailed")).toBe("saveFailed");
    expect(parseCheckoutAddressNotice("other")).toBeUndefined();
    expect(parseCheckoutAddressNotice(undefined)).toBeUndefined();
  });
});

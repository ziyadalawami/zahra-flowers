import { z } from "zod";
import { toLatinDigits } from "@/lib/catalog/price-input";
import { isRealIsoDate } from "./delivery-date";
import { parseSlotParam } from "./delivery-slots";

/**
 * The checkout details form's rules (specs/007-checkout FR-005–FR-009, research R8). Plain Zod
 * with no Next or Prisma imports, shared by the Server Action, the client counter and the unit
 * tests. Error messages are translation keys under `checkout.errors`.
 *
 * Every text value has CRLF turned into LF and is trimmed, then measured in Unicode code points,
 * so an emoji or an Arabic letter counts once on the server and in the browser.
 */

export const RECIPIENT_NAME_MAX = 100;
export const ADDRESS_STREET_MAX = 200;
export const ADDRESS_AREA_MAX = 100;
export const ADDRESS_CITY_MAX = 100;
export const ADDRESS_NOTES_MAX = 300;
export const GIFT_MESSAGE_MAX = 250;

export const CHECKOUT_FIELDS = [
  "recipientName",
  "recipientPhone",
  "recipientIsBuyer",
  "addressStreet",
  "addressArea",
  "addressCity",
  "addressNotes",
  "deliveryDate",
  "deliverySlot",
  "giftMessage",
] as const;

export type CheckoutField = (typeof CHECKOUT_FIELDS)[number];

export const CHECKOUT_ERROR_KEYS = [
  "required",
  "tooLong",
  "singleLine",
  "invalidPhone",
  "invalidDate",
  "dateOutOfRange",
  // specs/012-delivery-slots-fee FR-005, FR-006: set by the action, which knows the bookings.
  "dateFull",
  "slotFull",
  "slotOff",
  "slotTooLate",
] as const;

export type CheckoutErrorKey = (typeof CHECKOUT_ERROR_KEYS)[number];

const PHONE = /^\+?\d{7,15}$/;
// Spaces, dashes (ASCII and Unicode) and the invisible direction marks copy-paste can add.
const PHONE_SEPARATORS = /[\s\-‐-―‎‏؜‪-‮⁦-⁩]/g;

/** The number of Unicode code points: what the gift-message counter shows. */
export function countCodePoints(text: string): number {
  return [...text].length;
}

/** The stored form of a phone number, or null when it is not 7–15 digits with an optional "+". */
export function normalizePhone(raw: string): string | null {
  const phone = toLatinDigits(raw).replace(PHONE_SEPARATORS, "");
  return PHONE.test(phone) ? phone : null;
}

function normalizeText(value: unknown): string {
  return typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
}

export function requiredText(max: number, { singleLine }: { singleLine: boolean }) {
  return z
    .unknown()
    .transform(normalizeText)
    .superRefine((value, ctx) => {
      if (value === "") ctx.addIssue({ code: "custom", message: "required" });
      else if (singleLine && value.includes("\n")) ctx.addIssue({ code: "custom", message: "singleLine" });
      else if (countCodePoints(value) > max) ctx.addIssue({ code: "custom", message: "tooLong" });
    });
}

export function optionalText(max: number) {
  return z
    .unknown()
    .transform(normalizeText)
    .superRefine((value, ctx) => {
      if (countCodePoints(value) > max) ctx.addIssue({ code: "custom", message: "tooLong" });
    })
    .transform((value) => (value === "" ? null : value));
}

export const requiredPhoneSchema = z
  .unknown()
  .transform(normalizeText)
  .transform((value, ctx) => {
    if (value === "") {
      ctx.addIssue({ code: "custom", message: "required" });
      return z.NEVER;
    }
    const phone = normalizePhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "invalidPhone" });
      return z.NEVER;
    }
    return phone;
  });

/** A phone that may be left empty (the profile phone, specs/009-user-profile FR-005): empty → null. */
export const optionalPhoneSchema = z
  .unknown()
  .transform(normalizeText)
  .transform((value, ctx) => {
    if (value === "") return null;
    const phone = normalizePhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "invalidPhone" });
      return z.NEVER;
    }
    return phone;
  });

const deliveryDateSchema = z
  .unknown()
  .transform(normalizeText)
  .superRefine((value, ctx) => {
    if (value === "") ctx.addIssue({ code: "custom", message: "required" });
    else if (!isRealIsoDate(value)) ctx.addIssue({ code: "custom", message: "invalidDate" });
  });

/**
 * The recipient and address fields (FR-005, FR-007, FR-008), shared with saved addresses
 * (specs/009-user-profile research R4) so a saved address is always valid at checkout.
 */
export const deliveryAddressShape = {
  recipientName: requiredText(RECIPIENT_NAME_MAX, { singleLine: true }),
  recipientPhone: requiredPhoneSchema,
  addressStreet: requiredText(ADDRESS_STREET_MAX, { singleLine: true }),
  addressArea: requiredText(ADDRESS_AREA_MAX, { singleLine: true }),
  addressCity: requiredText(ADDRESS_CITY_MAX, { singleLine: true }),
  addressNotes: optionalText(ADDRESS_NOTES_MAX),
};

/** The six recipient and address fields, in form order. */
export const DELIVERY_ADDRESS_FIELDS = [
  "recipientName",
  "recipientPhone",
  "addressStreet",
  "addressArea",
  "addressCity",
  "addressNotes",
] as const;

export type DeliveryAddressField = (typeof DELIVERY_ADDRESS_FIELDS)[number];

/** A slot radio's value (`morning`) → its key; anything else is "required" (012 FR-005). */
const deliverySlotSchema = z.unknown().transform((value, ctx) => {
  const key = parseSlotParam(value);
  if (!key) {
    ctx.addIssue({ code: "custom", message: "required" });
    return z.NEVER;
  }
  return key;
});

/**
 * The details form (FR-005). The delivery date and slot are only checked for shape here; whether
 * they can be booked depends on the current time and the bookings, and is checked by the action
 * (FR-012, 012 FR-007).
 */
export const checkoutDetailsSchema = z.object({
  ...deliveryAddressShape,
  recipientIsBuyer: z.unknown().transform((value) => value === "on"),
  deliveryDate: deliveryDateSchema,
  deliverySlot: deliverySlotSchema,
  giftMessage: optionalText(GIFT_MESSAGE_MAX),
});

export type CheckoutDetails = z.infer<typeof checkoutDetailsSchema>;

function isErrorKey(value: string): value is CheckoutErrorKey {
  return (CHECKOUT_ERROR_KEYS as readonly string[]).includes(value);
}

function isField(value: unknown): value is CheckoutField {
  return typeof value === "string" && (CHECKOUT_FIELDS as readonly string[]).includes(value);
}

/** The first error key for each field. */
export function toCheckoutFieldErrors(error: z.ZodError): Partial<Record<CheckoutField, CheckoutErrorKey>> {
  const result: Partial<Record<CheckoutField, CheckoutErrorKey>> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (isField(field) && !result[field]) {
      result[field] = isErrorKey(issue.message) ? issue.message : "required";
    }
  }
  return result;
}

/**
 * `/checkout?address=`: a saved address id chosen without JavaScript, or `new`
 * (specs/009-user-profile research R6). Anything else is ignored. The page still checks that the
 * id belongs to the customer.
 */
export function parseCheckoutAddressParam(value: unknown): string | "new" | undefined {
  if (value === "new") return "new";
  if (typeof value === "string" && value.length > 0 && value.length <= 64 && /^[a-z0-9]+$/.test(value)) return value;
  return undefined;
}

/** `/checkout/review?address=`: what happened to "Save to my addresses" (research R6). */
export const CHECKOUT_ADDRESS_NOTICES = ["saved", "notSaved", "saveFailed"] as const;

export type CheckoutAddressNotice = (typeof CHECKOUT_ADDRESS_NOTICES)[number];

export function parseCheckoutAddressNotice(value: unknown): CheckoutAddressNotice | undefined {
  return typeof value === "string" && (CHECKOUT_ADDRESS_NOTICES as readonly string[]).includes(value)
    ? (value as CheckoutAddressNotice)
    : undefined;
}

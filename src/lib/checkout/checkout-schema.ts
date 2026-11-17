import { z } from "zod";
import { toLatinDigits } from "@/lib/catalog/price-input";
import { isRealIsoDate } from "./delivery-date";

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

function requiredText(max: number, { singleLine }: { singleLine: boolean }) {
  return z
    .unknown()
    .transform(normalizeText)
    .superRefine((value, ctx) => {
      if (value === "") ctx.addIssue({ code: "custom", message: "required" });
      else if (singleLine && value.includes("\n")) ctx.addIssue({ code: "custom", message: "singleLine" });
      else if (countCodePoints(value) > max) ctx.addIssue({ code: "custom", message: "tooLong" });
    });
}

function optionalText(max: number) {
  return z
    .unknown()
    .transform(normalizeText)
    .superRefine((value, ctx) => {
      if (countCodePoints(value) > max) ctx.addIssue({ code: "custom", message: "tooLong" });
    })
    .transform((value) => (value === "" ? null : value));
}

const phoneSchema = z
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

const deliveryDateSchema = z
  .unknown()
  .transform(normalizeText)
  .superRefine((value, ctx) => {
    if (value === "") ctx.addIssue({ code: "custom", message: "required" });
    else if (!isRealIsoDate(value)) ctx.addIssue({ code: "custom", message: "invalidDate" });
  });

/**
 * The details form (FR-005). The delivery date is only checked for shape here; whether it is
 * inside the allowed window depends on the current time and is checked by the action (FR-012).
 */
export const checkoutDetailsSchema = z.object({
  recipientName: requiredText(RECIPIENT_NAME_MAX, { singleLine: true }),
  recipientPhone: phoneSchema,
  recipientIsBuyer: z.unknown().transform((value) => value === "on"),
  addressStreet: requiredText(ADDRESS_STREET_MAX, { singleLine: true }),
  addressArea: requiredText(ADDRESS_AREA_MAX, { singleLine: true }),
  addressCity: requiredText(ADDRESS_CITY_MAX, { singleLine: true }),
  addressNotes: optionalText(ADDRESS_NOTES_MAX),
  deliveryDate: deliveryDateSchema,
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

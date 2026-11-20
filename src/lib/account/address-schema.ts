import { z } from "zod";
import {
  CHECKOUT_ERROR_KEYS,
  deliveryAddressShape,
  optionalText,
  type CheckoutErrorKey,
} from "@/lib/checkout/checkout-schema";

/**
 * A saved address (specs/009-user-profile FR-009, research R4): checkout's recipient and address
 * rules plus an optional one-line label. Errors are `checkout.errors.*` keys, so the account and
 * checkout forms say the same thing.
 */

export const ADDRESS_LABEL_MAX = 40;

const labelSchema = optionalText(ADDRESS_LABEL_MAX).superRefine((value, ctx) => {
  if (value !== null && value.includes("\n")) ctx.addIssue({ code: "custom", message: "singleLine" });
});

export const savedAddressSchema = z.object({
  label: labelSchema,
  ...deliveryAddressShape,
});

export type SavedAddressInput = z.infer<typeof savedAddressSchema>;

export const SAVED_ADDRESS_FIELDS = [
  "label",
  "recipientName",
  "recipientPhone",
  "addressStreet",
  "addressArea",
  "addressCity",
  "addressNotes",
] as const;

export type SavedAddressField = (typeof SAVED_ADDRESS_FIELDS)[number];

/** A cuid from a URL or a hidden field; anything else is treated as an address that is gone. */
export const addressIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+$/);

function isErrorKey(value: string): value is CheckoutErrorKey {
  return (CHECKOUT_ERROR_KEYS as readonly string[]).includes(value);
}

function isField(value: unknown): value is SavedAddressField {
  return typeof value === "string" && (SAVED_ADDRESS_FIELDS as readonly string[]).includes(value);
}

/** The first error key for each field. */
export function toAddressFieldErrors(error: z.ZodError): Partial<Record<SavedAddressField, CheckoutErrorKey>> {
  const result: Partial<Record<SavedAddressField, CheckoutErrorKey>> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (isField(field) && !result[field]) {
      result[field] = isErrorKey(issue.message) ? issue.message : "required";
    }
  }
  return result;
}

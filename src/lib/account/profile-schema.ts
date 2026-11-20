import { z } from "zod";
import { nameSchema } from "@/lib/auth/schemas";
import { optionalPhoneSchema } from "@/lib/checkout/checkout-schema";

/**
 * The personal details form (specs/009-user-profile FR-004, FR-005, data-model.md). The name
 * follows sign-up's rule (002 FR-002); the phone is optional and follows checkout's rule, so a
 * profile phone is always a valid recipient phone (research R4).
 */
export const profileSchema = z.object({
  name: nameSchema,
  phone: optionalPhoneSchema,
});

export type ProfileInput = z.infer<typeof profileSchema>;

export type ProfileFieldErrors = {
  name?: "nameRequired" | "nameTooLong";
  phone?: "invalidPhone";
};

/** The first error key per field. */
export function toProfileFieldErrors(error: z.ZodError): ProfileFieldErrors {
  const result: ProfileFieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (field === "name" && !result.name) {
      result.name = issue.message === "nameTooLong" ? "nameTooLong" : "nameRequired";
    } else if (field === "phone" && !result.phone) {
      result.phone = "invalidPhone";
    }
  }
  return result;
}

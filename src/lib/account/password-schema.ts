import { z } from "zod";
import { loginPasswordSchema, newPasswordSchema } from "@/lib/auth/schemas";

/**
 * Change password (specs/009-user-profile FR-020, FR-021). The current password is only checked
 * for presence and length here (Better Auth compares it); the new one follows the sign-up rules.
 * Neither is ever trimmed. Errors are keys under `auth.errors` or `account.errors`.
 */
export const passwordChangeSchema = z
  .object({ currentPassword: loginPasswordSchema, newPassword: newPasswordSchema })
  .superRefine((value, ctx) => {
    if (value.currentPassword.length > 0 && value.newPassword === value.currentPassword) {
      ctx.addIssue({ code: "custom", path: ["newPassword"], message: "passwordUnchanged" });
    }
  });

export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;

export type PasswordField = "currentPassword" | "newPassword";

/** One key per field, the first problem winning. */
export function toPasswordFieldErrors(error: z.ZodError): Partial<Record<PasswordField, string>> {
  const fieldErrors: Partial<Record<PasswordField, string>> = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if ((field === "currentPassword" || field === "newPassword") && fieldErrors[field] === undefined) {
      fieldErrors[field] = issue.message;
    }
  }
  return fieldErrors;
}

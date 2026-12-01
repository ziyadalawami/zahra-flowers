import { z } from "zod";
import { routing, type AppLocale } from "@/i18n/routing";
import { safeReturnPath } from "./safe-return-path";

/** Validation and normalization rules (research R10, data-model.md "Validation rules"). */
export { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./field-limits";
import { NAME_MAX_LENGTH, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./field-limits";
export const TOKEN_MAX_LENGTH = 2048;

/** Every key under `auth.errors` in the message files. Actions return these, never text. */
export const AUTH_ERROR_KEYS = [
  "invalidCredentials",
  "emailTaken",
  "emailNotVerified",
  "linkInvalid",
  "linkExpired",
  "passwordsDoNotMatch",
  "passwordTooShort",
  "passwordTooLong",
  "passwordRequired",
  "emailInvalid",
  "emailRequired",
  "nameRequired",
  "nameTooLong",
  "tooManyAttempts",
  "resendTooSoon",
  "emailSendFailed",
  "unexpected",
] as const;

export type AuthErrorKey = (typeof AUTH_ERROR_KEYS)[number];

export type AuthField = "name" | "email" | "password" | "confirmPassword";

/** Length in characters (code points), so Arabic and emoji count as users expect. */
function characterCount(value: string): number {
  return Array.from(value).length;
}

/** Form values are strings; anything else (missing field, file) is treated as empty. */
function formText<T extends z.ZodType>(schema: T) {
  return z.preprocess((value) => (typeof value === "string" ? value : ""), schema);
}

function issue(ctx: z.RefinementCtx, message: AuthErrorKey) {
  ctx.addIssue({ code: "custom", message });
}

export const nameSchema = formText(
  z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      if (value.length === 0) issue(ctx, "nameRequired");
      else if (characterCount(value) > NAME_MAX_LENGTH) issue(ctx, "nameTooLong");
    }),
);

const EMAIL_FORMAT = z.email();

export const emailSchema = formText(
  z
    .string()
    .trim()
    .toLowerCase()
    .superRefine((value, ctx) => {
      if (value.length === 0) issue(ctx, "emailRequired");
      else if (value.length > 254 || !EMAIL_FORMAT.safeParse(value).success) {
        issue(ctx, "emailInvalid");
      }
    }),
);

/** Sign-up and reset passwords: 8–128 characters, never trimmed (FR-004). */
export const newPasswordSchema = formText(
  z.string().superRefine((value, ctx) => {
    if (value.length === 0) issue(ctx, "passwordRequired");
    else if (value.length < PASSWORD_MIN_LENGTH) issue(ctx, "passwordTooShort");
    else if (value.length > PASSWORD_MAX_LENGTH) issue(ctx, "passwordTooLong");
  }),
);

/** Login passwords: the rules aren't checked at login, only presence and the upper bound. */
export const loginPasswordSchema = formText(
  z.string().superRefine((value, ctx) => {
    if (value.length === 0) issue(ctx, "passwordRequired");
    else if (value.length > PASSWORD_MAX_LENGTH) issue(ctx, "passwordTooLong");
  }),
);

export const localeSchema = z.enum(routing.locales);

/** A link token taken from the URL path. Problems all show as "link not valid". */
export const tokenSchema = z
  .string({ error: "linkInvalid" })
  .min(1, { error: "linkInvalid" })
  .max(TOKEN_MAX_LENGTH, { error: "linkInvalid" });

/** The `next` search param: never fails; anything unsafe becomes `/{locale}` (research R12). */
export function returnPathSchema(locale: AppLocale) {
  return z.unknown().transform((value) => safeReturnPath(value, locale));
}

export const signUpSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: loginPasswordSchema,
});

export const emailOnlySchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: formText(z.string()),
  })
  .superRefine((value, ctx) => {
    if (value.password !== value.confirmPassword) {
      ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: "passwordsDoNotMatch" });
    }
  });

export type SignUpInput = z.infer<typeof signUpSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type EmailOnlyInput = z.infer<typeof emailOnlySchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

function isAuthErrorKey(value: string): value is AuthErrorKey {
  return (AUTH_ERROR_KEYS as readonly string[]).includes(value);
}

/** Turns a Zod error into one translation key per field (the first problem wins). */
export function toFieldErrors(error: z.ZodError): Partial<Record<AuthField, AuthErrorKey>> {
  const fieldErrors: Partial<Record<AuthField, AuthErrorKey>> = {};
  for (const zodIssue of error.issues) {
    const field = zodIssue.path[0];
    if (
      (field === "name" || field === "email" || field === "password" || field === "confirmPassword") &&
      fieldErrors[field] === undefined
    ) {
      fieldErrors[field] = isAuthErrorKey(zodIssue.message) ? zodIssue.message : "unexpected";
    }
  }
  return fieldErrors;
}

/** Reads the listed fields from FormData as an object for `schema.safeParse`. */
export function formDataToObject(
  formData: FormData,
  fields: readonly string[],
): Record<string, FormDataEntryValue | null> {
  return Object.fromEntries(fields.map((field) => [field, formData.get(field)]));
}

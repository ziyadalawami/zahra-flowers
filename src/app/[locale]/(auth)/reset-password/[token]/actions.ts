"use server";

import { auth } from "@/lib/auth/auth";
import { parseActionLocale, unexpectedErrorState, withNonce } from "@/lib/auth/action-helpers";
import type { ActionState } from "@/lib/auth/action-state";
import { runWithEmailLocale } from "@/lib/auth/email-context";
import { getAuthErrorCode } from "@/lib/auth/error-mapping";
import { formDataToObject, resetPasswordSchema, toFieldErrors, tokenSchema } from "@/lib/auth/schemas";

/** Better Auth errors that mean the link can't be used (missing, used, replaced or expired). */
const INVALID_LINK_CODES = new Set(["INVALID_TOKEN", "USER_NOT_FOUND"]);

/**
 * Sets a new password from a reset link (US4, FR-024–FR-026). Better Auth checks the token again,
 * consumes it, logs the account out everywhere, and calls `onPasswordReset`, which verifies the
 * email and sends the "password changed" email in this page's language.
 *
 * Passwords are never sent back, so a rejected form always clears them (FR-028).
 * The locale comes in the hidden `locale` field, never through `.bind()` (specs/020 FR-036).
 */
export async function resetPasswordAction(previous: ActionState, formData: FormData): Promise<ActionState> {
  return withNonce(await resetPassword(formData.get("locale"), previous, formData));
}

async function resetPassword(
  localeInput: unknown,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const locale = parseActionLocale(localeInput);
  if (!locale) return { status: "error", formError: "unexpected" };

  const token = tokenSchema.safeParse(formData.get("token"));
  if (!token.success) return { status: "error", formError: "linkInvalid" };

  const parsed = resetPasswordSchema.safeParse(
    formDataToObject(formData, ["password", "confirmPassword"]),
  );
  if (!parsed.success) return { status: "error", fieldErrors: toFieldErrors(parsed.error) };

  try {
    await runWithEmailLocale(locale, () =>
      auth.api.resetPassword({ body: { token: token.data, newPassword: parsed.data.password } }),
    );
    return { status: "success" };
  } catch (error) {
    const code = getAuthErrorCode(error);
    if (code && INVALID_LINK_CODES.has(code)) return { status: "error", formError: "linkInvalid" };
    return unexpectedErrorState("resetPassword", error);
  }
}

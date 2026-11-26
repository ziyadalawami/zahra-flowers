"use server";

import { headers } from "next/headers";
import { formText, parseActionLocale, unexpectedErrorState, withNonce } from "@/lib/auth/action-helpers";
import type { ActionState } from "@/lib/auth/action-state";
import { requestPasswordResetLink } from "@/lib/auth/password-reset-request";
import { emailOnlySchema, formDataToObject, toFieldErrors } from "@/lib/auth/schemas";
import { getClientIp } from "@/lib/auth/throttle-store";

/**
 * Requests a password reset link (US4, FR-023, FR-024). The answer is the same neutral
 * confirmation whether or not the address has an account, and the 60-second limit applies to
 * every address, so neither can reveal which emails are registered (FR-035).
 * The locale comes in the hidden `locale` field, never through `.bind()` (specs/020 FR-036).
 */
export async function requestPasswordResetAction(previous: ActionState, formData: FormData): Promise<ActionState> {
  return withNonce(await requestPasswordReset(formData.get("locale"), previous, formData));
}

async function requestPasswordReset(
  localeInput: unknown,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const values = { email: formText(formData, "email") };
  const locale = parseActionLocale(localeInput);
  if (!locale) return { status: "error", formError: "unexpected", values };

  const parsed = emailOnlySchema.safeParse(formDataToObject(formData, ["email"]));
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  }
  const { email } = parsed.data;

  try {
    const result = await requestPasswordResetLink(email, locale, getClientIp(await headers()));
    if (result.ok) return { status: "success", email };
    if (result.error === "emailSendFailed") return { status: "error", formError: "emailSendFailed", values };
    return { status: "error", formError: result.error, retryAfterSeconds: result.retryAfterSeconds, values };
  } catch (error) {
    return unexpectedErrorState("requestPasswordReset", error, values);
  }
}

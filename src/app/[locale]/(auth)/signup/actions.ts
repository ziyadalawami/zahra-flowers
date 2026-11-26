"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth/auth";
import { formText, parseActionLocale, unexpectedErrorState, withNonce } from "@/lib/auth/action-helpers";
import type { ActionState } from "@/lib/auth/action-state";
import { didEmailSendFail, runWithEmailLocale } from "@/lib/auth/email-context";
import { logAuthEvent } from "@/lib/auth/log";
import { formDataToObject, signUpSchema, toFieldErrors } from "@/lib/auth/schemas";
import { checkDeviceRequests, deviceKey, getClientIp, recordDeviceRequest } from "@/lib/auth/throttle-store";
import { prisma } from "@/lib/db";

async function emailTakenState(
  email: string,
  values: { name: string; email: string },
): Promise<ActionState | null> {
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { emailVerified: true },
  });
  if (!existing) return null;
  return {
    status: "error",
    formError: "emailTaken",
    unverified: !existing.emailVerified,
    values,
  };
}

/**
 * Creates an unverified account and sends the verification email in the page's language
 * (US1, FR-001–FR-007, research R9).
 * The locale comes in the hidden `locale` field, never through `.bind()` (specs/020 FR-036).
 */
export async function signUpAction(previous: ActionState, formData: FormData): Promise<ActionState> {
  return withNonce(await signUp(formData.get("locale"), previous, formData));
}

async function signUp(
  localeInput: unknown,
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const values = { name: formText(formData, "name"), email: formText(formData, "email") };
  const locale = parseActionLocale(localeInput);
  if (!locale) return { status: "error", formError: "unexpected", values };

  const parsed = signUpSchema.safeParse(formDataToObject(formData, ["name", "email", "password"]));
  if (!parsed.success) {
    return { status: "error", fieldErrors: toFieldErrors(parsed.error), values };
  }
  const { name, email, password } = parsed.data;
  const normalizedValues = { name, email };

  try {
    // At most 5 sign-ups per device an hour (specs/020 FR-015). Counted before the lookup below,
    // so the count never depends on whether the address has an account (FR-019).
    const ip = getClientIp(await headers());
    const decision = await checkDeviceRequests("SIGN_UP_REQUEST", ip);
    if (!decision.allowed) {
      logAuthEvent("throttled", "failure", { deviceKey: deviceKey(ip), reason: "throttle.signUp" });
      return {
        status: "error",
        formError: "tooManyAttempts",
        retryAfterSeconds: decision.retryAfterSeconds,
        values: normalizedValues,
      };
    }
    await recordDeviceRequest("SIGN_UP_REQUEST", email, ip);

    // Our own lookup runs first, so "email already used" (FR-007) doesn't depend on Better
    // Auth's duplicate handling, which answers with a fake success.
    const taken = await emailTakenState(email, normalizedValues);
    if (taken) return taken;

    const outcome = await runWithEmailLocale(locale, async () => {
      const result = await auth.api.signUpEmail({ body: { name, email, password, locale } });
      // A parallel submission (double tap) may have created the account first; Better Auth
      // then returns a synthetic user that isn't in the database.
      const created = await prisma.user.findUnique({
        where: { id: result.user.id },
        select: { id: true },
      });
      if (!created) return { kind: "duplicate" as const };

      logAuthEvent("sign-up", "success", { userId: created.id });
      await auth.api.sendVerificationEmail({ body: { email } });
      return { kind: "created" as const, sendFailed: didEmailSendFail() };
    });

    if (outcome.kind === "duplicate") {
      return (await emailTakenState(email, normalizedValues)) ?? {
        status: "error",
        formError: "unexpected",
        values: normalizedValues,
      };
    }
    if (outcome.sendFailed) {
      // The account exists; the panel offers a resend (contracts/emails.md).
      return { status: "error", formError: "emailSendFailed", values: normalizedValues };
    }
    return { status: "success", email };
  } catch (error) {
    // A unique-constraint race surfaces as a Better Auth "failed to create user" error.
    const taken = await emailTakenState(email, normalizedValues).catch(() => null);
    if (taken) return taken;
    return unexpectedErrorState("signUp", error, normalizedValues);
  }
}

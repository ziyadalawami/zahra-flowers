"use server";

import { headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { type AccountActionState, withAccountNonce } from "@/lib/account/action-state";
import {
  SAVED_ADDRESS_FIELDS,
  addressIdSchema,
  savedAddressSchema,
  toAddressFieldErrors,
} from "@/lib/account/address-schema";
import {
  createSavedAddress,
  deleteSavedAddress,
  setDefaultAddress,
  updateSavedAddress,
} from "@/lib/account/address-store";
import { describeError, logAccountEvent } from "@/lib/account/log";
import type { AccountNotice } from "@/lib/account/notices";
import { profileSchema, toProfileFieldErrors } from "@/lib/account/profile-schema";
import { hasPassword, updateProfile } from "@/lib/account/profile-store";
import { passwordChangeSchema, toPasswordFieldErrors } from "@/lib/account/password-schema";
import { formText, parseActionLocale } from "@/lib/auth/action-helpers";
import { auth } from "@/lib/auth/auth";
import { runWithEmailLocale } from "@/lib/auth/email-context";
import { getAuthErrorCode } from "@/lib/auth/error-mapping";
import { requestPasswordResetLink } from "@/lib/auth/password-reset-request";
import { getSession } from "@/lib/auth/session";
import { checkPasswordChange, getClientIp, recordPasswordChangeFailure } from "@/lib/auth/throttle-store";
import { loginHref } from "@/lib/checkout/access";
import { buildEmailLink } from "@/lib/email/render";
import { sendEmail } from "@/lib/email/send-email";
import { buildPasswordChangedEmail } from "@/lib/email/templates/password-changed";
import { env } from "@/lib/env";

/**
 * Account page actions (specs/009-user-profile contracts/routes.md "Server Actions"). Each one is
 * passed straight to `useActionState`, so it works without JavaScript; the locale comes in a
 * hidden field (never `.bind()`), the user only from the session. Logs carry ids only (FR-028).
 */

function unexpected(values?: Record<string, string>): AccountActionState {
  return { status: "error", formError: "unexpected", values };
}

function answer(state: AccountActionState): AccountActionState {
  return withAccountNonce(state);
}

/** The session, or a redirect to log in and come back to `returnPath` (spec Edge Cases). */
async function requireAccountSession(locale: AppLocale, returnPath: string) {
  const session = await getSession();
  if (!session) {
    redirect({ href: loginHref(locale, returnPath, "account"), locale });
  }
  return session;
}

/** `redirect()` works by throwing; let it through catch blocks. */
function isRedirect(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

/** Personal details: name and optional phone (FR-004–FR-007). */
export async function updateProfileAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return answer(unexpected());
  const session = await requireAccountSession(locale, "/account");
  if (!session) return answer(unexpected());
  const userId = session.user.id;

  const values = { name: formText(formData, "name"), phone: formText(formData, "phone") };
  const parsed = profileSchema.safeParse({ name: formData.get("name"), phone: formData.get("phone") });
  if (!parsed.success) {
    return answer({ status: "error", fieldErrors: toProfileFieldErrors(parsed.error), values });
  }

  try {
    await updateProfile(userId, parsed.data);
  } catch (error) {
    logAccountEvent("unexpected error", "failure", { userId, reason: `updateProfile:${describeError(error)}` });
    return answer(unexpected(values));
  }
  logAccountEvent("profile updated", "success", { userId });
  return answer({ status: "success", values: { name: parsed.data.name, phone: parsed.data.phone ?? "" } });
}

// --- Saved addresses (FR-009–FR-014, contracts/routes.md) ---

function addressValues(formData: FormData): Record<string, string> {
  return Object.fromEntries(SAVED_ADDRESS_FIELDS.map((field) => [field, formText(formData, field)]));
}

function parseAddressInput(formData: FormData) {
  return savedAddressSchema.safeParse(Object.fromEntries(SAVED_ADDRESS_FIELDS.map((field) => [field, formData.get(field)])));
}

/** Back to the address list with a notice; the fragment scrolls to it. */
function toAddresses(locale: AppLocale, notice?: AccountNotice): never {
  return redirect({ href: notice ? `/account?notice=${notice}#addresses` : "/account#addresses", locale });
}

/**
 * The address is gone: deleted elsewhere, never existed, or another customer's. All three look
 * the same (SC-004), and the redirect shows the refreshed list (spec Edge Cases "Two tabs").
 */
function addressGone(locale: AppLocale, userId: string, step: string): never {
  logAccountEvent("owner not found", "failure", { userId, kind: "address", reason: `owner.notFound:${step}` });
  return toAddresses(locale, "missing");
}

export async function createAddressAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return answer(unexpected());
  const session = await requireAccountSession(locale, "/account/addresses/new");
  if (!session) return answer(unexpected());
  const userId = session.user.id;

  const values = addressValues(formData);
  const parsed = parseAddressInput(formData);
  if (!parsed.success) {
    return answer({ status: "error", fieldErrors: toAddressFieldErrors(parsed.error), values });
  }

  let addressId: string;
  try {
    const result = await createSavedAddress(userId, parsed.data);
    if (!result.ok) {
      logAccountEvent("address limit", "failure", { userId });
      return answer({ status: "error", formError: "limit", values });
    }
    addressId = result.id;
  } catch (error) {
    logAccountEvent("unexpected error", "failure", { userId, reason: `createAddress:${describeError(error)}` });
    return answer(unexpected(values));
  }
  logAccountEvent("address created", "success", { userId, addressId });
  return toAddresses(locale, "addressAdded");
}

export async function updateAddressAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return answer(unexpected());
  const id = addressIdSchema.safeParse(formData.get("addressId"));
  const session = await requireAccountSession(locale, id.success ? `/account/addresses/${id.data}` : "/account");
  if (!session) return answer(unexpected());
  const userId = session.user.id;
  if (!id.success) return addressGone(locale, userId, "updateAddress");

  const values = addressValues(formData);
  const parsed = parseAddressInput(formData);
  if (!parsed.success) {
    return answer({ status: "error", fieldErrors: toAddressFieldErrors(parsed.error), values });
  }

  try {
    const result = await updateSavedAddress(userId, id.data, parsed.data);
    if (!result.ok) return addressGone(locale, userId, "updateAddress");
  } catch (error) {
    if (isRedirect(error)) throw error;
    logAccountEvent("unexpected error", "failure", { userId, addressId: id.data, reason: `updateAddress:${describeError(error)}` });
    return answer(unexpected(values));
  }
  logAccountEvent("address updated", "success", { userId, addressId: id.data });
  return toAddresses(locale, "addressUpdated");
}

export async function setDefaultAddressAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return answer(unexpected());
  const session = await requireAccountSession(locale, "/account");
  if (!session) return answer(unexpected());
  const userId = session.user.id;
  const id = addressIdSchema.safeParse(formData.get("addressId"));
  if (!id.success) return addressGone(locale, userId, "setDefault");

  try {
    const result = await setDefaultAddress(userId, id.data);
    if (!result.ok) return addressGone(locale, userId, "setDefault");
  } catch (error) {
    if (isRedirect(error)) throw error;
    logAccountEvent("unexpected error", "failure", { userId, addressId: id.data, reason: `setDefault:${describeError(error)}` });
    return answer(unexpected());
  }
  logAccountEvent("default changed", "success", { userId, addressId: id.data });
  return toAddresses(locale);
}

/**
 * Two steps (US2-4): `intent=review` asks for confirmation, `intent=confirm` deletes, and
 * `intent=keep` goes back to the first step without deleting.
 */
export async function deleteAddressAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return answer(unexpected());
  const session = await requireAccountSession(locale, "/account");
  if (!session) return answer(unexpected());
  const userId = session.user.id;
  const id = addressIdSchema.safeParse(formData.get("addressId"));
  if (!id.success) return addressGone(locale, userId, "deleteAddress");

  const intent = formData.get("intent");
  if (intent === "keep") return answer({ status: "idle" });
  if (intent !== "confirm") return answer({ status: "confirm" });

  let notice: AccountNotice;
  try {
    const result = await deleteSavedAddress(userId, id.data);
    if (!result.ok) return addressGone(locale, userId, "deleteAddress");
    notice = result.newDefault ? "addressDeletedNewDefault" : "addressDeleted";
  } catch (error) {
    if (isRedirect(error)) throw error;
    logAccountEvent("unexpected error", "failure", { userId, addressId: id.data, reason: `deleteAddress:${describeError(error)}` });
    return answer(unexpected());
  }
  logAccountEvent("address deleted", "success", { userId, addressId: id.data });
  return toAddresses(locale, notice);
}

// --- Change password (FR-020–FR-024, research R8–R10) ---

/**
 * Changes the password through Better Auth, which checks the current one, deletes every session
 * of the account and starts a new one on this browser (`revokeOtherSessions`). Neither password is
 * ever echoed back or logged (FR-024). Wrong current passwords are throttled per account.
 */
export async function changePasswordAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return answer(unexpected());
  const session = await requireAccountSession(locale, "/account#password");
  if (!session) return answer(unexpected());
  const { id: userId, email, name } = session.user;

  const parsed = passwordChangeSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
  });
  if (!parsed.success) {
    return answer({ status: "error", fieldErrors: toPasswordFieldErrors(parsed.error) });
  }

  try {
    // A Google-only account has no password to change (specs/021-google-login FR-022).
    if (!(await hasPassword(userId))) return answer(unexpected());
    const decision = await checkPasswordChange(email);
    if (!decision.allowed) {
      logAccountEvent("password change refused", "failure", { userId, reason: "throttled" });
      return answer({ status: "error", formError: "tooManyAttempts", retryAfterSeconds: decision.retryAfterSeconds });
    }

    const requestHeaders = await headers();
    await runWithEmailLocale(locale, () =>
      auth.api.changePassword({
        body: { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword, revokeOtherSessions: true },
        headers: requestHeaders,
      }),
    );
  } catch (error) {
    if (isRedirect(error)) throw error;
    if (getAuthErrorCode(error) === "INVALID_PASSWORD") {
      try {
        await recordPasswordChangeFailure(email);
      } catch (recordError) {
        logAccountEvent("unexpected error", "failure", { userId, reason: `recordPasswordFailure:${describeError(recordError)}` });
      }
      logAccountEvent("password change refused", "failure", { userId, reason: "wrongPassword" });
      return answer({ status: "error", fieldErrors: { currentPassword: "currentPasswordWrong" } });
    }
    logAccountEvent("unexpected error", "failure", { userId, reason: `changePassword:${describeError(error)}` });
    return answer(unexpected());
  }

  logAccountEvent("password changed", "success", { userId });

  // The page's language, passed directly (FR-023): outside `runWithEmailLocale`, the email
  // context would fall back to the sign-up language. A failed notice doesn't undo the change.
  try {
    await sendEmail({
      ...buildPasswordChangedEmail({
        locale,
        name,
        forgotPasswordUrl: buildEmailLink(env.BETTER_AUTH_URL, locale, "/forgot-password"),
        changedAt: new Date(),
        timeZone: env.STORE_TIME_ZONE,
      }),
      to: email,
      type: "passwordChanged",
      locale,
    });
  } catch (error) {
    logAccountEvent("unexpected error", "failure", { userId, reason: `passwordChangedEmail:${describeError(error)}` });
  }

  return answer({ status: "success" });
}

// --- Set a password (specs/021-google-login US4, FR-022, contracts/routes.md) ---

/**
 * Sends the password reset email to the session's own address, so a Google-only account can add a
 * password. The steps and limits are those of "Forgot your password?"; nothing is posted but the
 * locale, so no other address can be asked for. An account that already has a password is refused.
 */
export async function requestPasswordLinkAction(
  _previous: AccountActionState,
  formData: FormData,
): Promise<AccountActionState> {
  const locale = parseActionLocale(formData.get("locale"));
  if (!locale) return answer(unexpected());
  const session = await requireAccountSession(locale, "/account#password");
  if (!session) return answer(unexpected());
  const { id: userId, email } = session.user;

  try {
    if (await hasPassword(userId)) return answer(unexpected());
    const result = await requestPasswordResetLink(email, locale, getClientIp(await headers()));
    if (result.ok) {
      logAccountEvent("password link sent", "success", { userId });
      return answer({ status: "success" });
    }
    if (result.error === "emailSendFailed") return answer({ status: "error", formError: "emailSendFailed" });
    return answer({ status: "error", formError: result.error, retryAfterSeconds: result.retryAfterSeconds });
  } catch (error) {
    if (isRedirect(error)) throw error;
    logAccountEvent("unexpected error", "failure", { userId, reason: `requestPasswordLink:${describeError(error)}` });
    return answer(unexpected());
  }
}

import "server-only";
import { APIError, getOAuthState } from "better-auth/api";
import { after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { buildEmailLink } from "@/lib/email/render";
import { sendEmail } from "@/lib/email/send-email";
import { buildGoogleLinkedEmail } from "@/lib/email/templates/google-linked";
import { getEmailLocale } from "./email-context";
import {
  GOOGLE_ACCOUNT_MISMATCH_CODE,
  GOOGLE_EMAIL_NOT_VERIFIED_CODE,
  googleAccountName,
} from "./google-rules";
import { describeError, logAuthEvent } from "./log";

/**
 * Better Auth database hooks for Google login (specs/021-google-login research R5–R7, R10, R11).
 * Each one acts only on a Google account row, or on rows written while a Google callback is
 * running (`getOAuthState()` is set then), so password sign-ups, logins and resets are untouched.
 */

const GOOGLE_PROVIDER_ID = "google";

/**
 * Values the start action put into the OAuth state (`additionalData`, data-model.md). The
 * `/sign-in/social` endpoint is not reachable over HTTP (the auth route allowlist), so only our
 * own action writes them; they are still checked here.
 */
const googleStateSchema = z.object({
  locale: z.enum(["en", "ar"]).catch("en"),
  replacedSessionId: z.string().min(1).max(255).optional().catch(undefined),
});

async function googleState(): Promise<z.infer<typeof googleStateSchema> | null> {
  const state: unknown = await getOAuthState();
  if (!state || typeof state !== "object") return null;
  return googleStateSchema.parse(state);
}

/**
 * Profile fields for a Google account (`mapProfileToUser`): the shortened name, no photo
 * (FR-008, FR-015), and the language of the page the login started from (FR-007). Better Auth
 * checks the required `locale` field before any database hook runs, so it is set here, while the
 * callback request (and so the OAuth state) is current.
 */
export async function googleProfileFields(name: unknown, email: unknown) {
  const state = await googleState();
  return {
    name: googleAccountName(typeof name === "string" ? name : undefined, typeof email === "string" ? email : ""),
    image: undefined,
    locale: state?.locale ?? "en",
  };
}

/** Refuses Google emails that Google hasn't verified (FR-014), and never stores a photo. */
export async function googleUserCreateBefore(user: { emailVerified?: boolean } & Record<string, unknown>) {
  if (!(await googleState())) return;
  if (user.emailVerified !== true) {
    throw new APIError("FORBIDDEN", { code: GOOGLE_EMAIL_NOT_VERIFIED_CODE, message: "Google email not verified" });
  }
  return { data: { ...user, image: null } };
}

/**
 * One Google account per store account (FR-013; the partial unique index is the guarantee), and
 * none of Google's tokens are kept (FR-015, research R10).
 */
export async function googleAccountCreateBefore(account: { providerId: string; userId: string } & Record<string, unknown>) {
  if (account.providerId !== GOOGLE_PROVIDER_ID) return;
  const existing = await prisma.account.count({ where: { userId: account.userId, providerId: GOOGLE_PROVIDER_ID } });
  if (existing > 0) {
    logAuthEvent("google login failure", "failure", { userId: account.userId, reason: "accountMismatch" });
    throw new APIError("CONFLICT", { code: GOOGLE_ACCOUNT_MISMATCH_CODE, message: "A different Google account is linked" });
  }
  return {
    data: {
      ...account,
      accessToken: null,
      refreshToken: null,
      idToken: null,
      accessTokenExpiresAt: null,
      refreshTokenExpiresAt: null,
      scope: null,
    },
  };
}

/**
 * After Google is linked to an account that already existed (it has another account row):
 * - if the account was never verified, its password is removed (FR-011), so whoever typed it
 *   can't use it. Better Auth creates this row before it marks the user verified
 *   (`oauth2/link-account.mjs` `handleOAuthUserInfo`), so `emailVerified` is still the old value
 *   here; the unverified-account e2e test protects that order.
 * - the owner gets the "Google login was added" email, after the response (FR-025, FR-026).
 * A new Google account has no other row, so it gets neither.
 */
export async function googleAccountCreateAfter(account: { id: string; providerId: string; userId: string; createdAt?: Date }) {
  if (account.providerId !== GOOGLE_PROVIDER_ID) return;
  const others = await prisma.account.count({ where: { userId: account.userId, id: { not: account.id } } });
  if (others === 0) return;

  const user = await prisma.user.findUnique({
    where: { id: account.userId },
    select: { id: true, email: true, name: true, locale: true, emailVerified: true },
  });
  if (!user) return;

  if (!user.emailVerified) {
    await prisma.account.deleteMany({ where: { userId: user.id, providerId: "credential" } });
    logAuthEvent("google link removed unverified password", "success", { userId: user.id });
  }
  logAuthEvent("google linked", "success", { userId: user.id });

  const linkedAt = account.createdAt ?? new Date();
  runAfterResponse(() => sendGoogleLinkedEmail(user, linkedAt));
}

async function sendGoogleLinkedEmail(
  user: { id: string; email: string; name: string; locale: string },
  linkedAt: Date,
): Promise<void> {
  const locale = getEmailLocale(user.locale);
  try {
    await sendEmail({
      ...buildGoogleLinkedEmail({
        locale,
        name: user.name,
        forgotPasswordUrl: buildEmailLink(env.BETTER_AUTH_URL, locale, "/forgot-password"),
        linkedAt,
        timeZone: env.STORE_TIME_ZONE,
      }),
      to: user.email,
      type: "googleLinked",
      locale,
    });
  } catch (error) {
    // The link is saved; a failed notice must not undo it or reach the customer (FR-026).
    logAuthEvent("email failure", "failure", { userId: user.id, reason: describeError(error) });
  }
}

/** `after()` when there is a request to attach to; otherwise (scripts) just start it. */
function runAfterResponse(task: () => Promise<void>): void {
  try {
    after(task);
  } catch {
    void task();
  }
}

/**
 * Ends the session a Google login replaced (an admin logging in again after 12 hours), the same
 * rule as the password login's `revokeReplacedSession` (specs/008-admin-panel research R2): only a
 * session of the same user, never the new one.
 */
export async function googleSessionCreateAfter(session: { id: string; userId: string }) {
  const state = await googleState();
  const replacedId = state?.replacedSessionId;
  if (!replacedId || replacedId === session.id) return;
  try {
    await prisma.session.deleteMany({ where: { id: replacedId, userId: session.userId } });
  } catch (error) {
    logAuthEvent("unexpected error", "failure", { userId: session.userId, reason: `revoke replaced session:${describeError(error)}` });
  }
}

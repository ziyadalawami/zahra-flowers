import "server-only";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { auth } from "./auth";
import { describeError, logAuthEvent } from "./log";
import { tokenSchema } from "./schemas";
import { checkTokenSignature, isNewestToken } from "./verify-token";

export type VerifyEmailResult =
  | { kind: "verified" }
  | { kind: "alreadyVerified" }
  | { kind: "expired"; email: string }
  | { kind: "invalid" };

/**
 * Verifies an email link on page load (contracts/routes.md "Verification on page load").
 * Order: format → signature → expiry → user → already verified → newest link → Better Auth.
 * Nothing about the account is revealed before the signature check passes (FR-035), and
 * verification never creates a session (FR-009).
 */
export async function verifyEmailToken(rawToken: unknown): Promise<VerifyEmailResult> {
  const parsedToken = tokenSchema.safeParse(rawToken);
  if (!parsedToken.success) return { kind: "invalid" };
  const token = parsedToken.data;

  const check = checkTokenSignature(token, env.BETTER_AUTH_SECRET, new Date());
  if (check.kind === "invalid") return { kind: "invalid" };
  if (check.kind === "expired") return { kind: "expired", email: check.email };

  const user = await prisma.user.findUnique({
    where: { email: check.email },
    select: { id: true, emailVerified: true, emailVerificationSentAt: true },
  });
  if (!user) return { kind: "invalid" };
  if (user.emailVerified) return { kind: "alreadyVerified" };
  if (!isNewestToken(check.iat, user.emailVerificationSentAt)) return { kind: "invalid" };

  try {
    await auth.api.verifyEmail({ query: { token } });
  } catch (error) {
    logAuthEvent("verified", "failure", { userId: user.id, reason: describeError(error) });
    return { kind: "invalid" };
  }
  logAuthEvent("verified", "success", { userId: user.id });
  return { kind: "verified" };
}

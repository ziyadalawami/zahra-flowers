import "server-only";
import { prisma } from "@/lib/db";
import { tokenSchema } from "./schemas";

/**
 * Better Auth 1.7.23 stores a reset link as a `verifications` row with identifier
 * `reset-password:{token}` and value = user id, and deletes it when used (research R7).
 */
export const RESET_IDENTIFIER_PREFIX = "reset-password:";

/** True when the token is well formed and its reset link still exists and hasn't expired. */
export async function isResetTokenUsable(raw: unknown): Promise<boolean> {
  const parsed = tokenSchema.safeParse(raw);
  if (!parsed.success) return false;
  const row = await prisma.verification.findFirst({
    where: { identifier: `${RESET_IDENTIFIER_PREFIX}${parsed.data}`, expiresAt: { gt: new Date() } },
    select: { id: true },
  });
  return row !== null;
}

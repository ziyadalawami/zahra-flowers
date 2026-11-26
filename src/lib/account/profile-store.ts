import "server-only";
import { prisma } from "@/lib/db";
import type { ProfileInput } from "./profile-schema";

/**
 * The customer's own profile (specs/009-user-profile research R1). The phone is a plain column,
 * not a Better Auth field; the name is read fresh by every session lookup, so nothing else needs
 * updating after a change (FR-007). The email is never written here (FR-006).
 */
export async function readProfile(userId: string): Promise<{ name: string; email: string; phone: string | null }> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, email: true, phone: true },
  });
  return user;
}

export async function updateProfile(userId: string, input: ProfileInput): Promise<void> {
  await prisma.user.update({ where: { id: userId }, data: { name: input.name, phone: input.phone } });
}

/**
 * Whether the account can log in with a password (specs/021-google-login data-model.md): a
 * `credential` row with a password. A Google-only account has none and sees "Set a password"
 * instead of "Change password" (FR-022).
 */
export async function hasPassword(userId: string): Promise<boolean> {
  const count = await prisma.account.count({
    where: { userId, providerId: "credential", password: { not: null } },
  });
  return count > 0;
}

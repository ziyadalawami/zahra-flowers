import "server-only";
import type { SavedAddress } from "../../../generated/prisma/client";
import { prisma } from "@/lib/db";
import { canAddAddress, isDefaultForNew, nextDefaultAfterDelete, sortSavedAddresses } from "./address-rules";
import type { SavedAddressInput } from "./address-schema";

/**
 * Saved addresses (specs/009-user-profile research R3, data-model.md "Store operations"). Every
 * query is scoped by `userId`, so another customer's id behaves exactly like an unknown one (I3).
 * Every write runs in one transaction that first locks the owner's user row, so the 10-address
 * limit and "exactly one default" (I1, I2) hold even when two tabs write at once; the partial
 * unique index `saved_addresses_one_default` backs up "at most one".
 */

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function lockUser(tx: Tx, userId: string): Promise<void> {
  // Parameterized raw SQL (constitution VI): Prisma has no SELECT … FOR UPDATE.
  await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
}

export async function listSavedAddresses(userId: string): Promise<SavedAddress[]> {
  return sortSavedAddresses(await prisma.savedAddress.findMany({ where: { userId } }));
}

export async function readSavedAddress(userId: string, id: string): Promise<SavedAddress | null> {
  return prisma.savedAddress.findFirst({ where: { id, userId } });
}

export async function countSavedAddresses(userId: string): Promise<number> {
  return prisma.savedAddress.count({ where: { userId } });
}

export type CreateAddressResult = { ok: true; id: string } | { ok: false; error: "limit" };

/** Adds an address; the first one becomes the default (FR-011, FR-012). */
export async function createSavedAddress(userId: string, input: SavedAddressInput): Promise<CreateAddressResult> {
  return prisma.$transaction(async (tx): Promise<CreateAddressResult> => {
    await lockUser(tx, userId);
    const count = await tx.savedAddress.count({ where: { userId } });
    if (!canAddAddress(count)) return { ok: false, error: "limit" };
    const created = await tx.savedAddress.create({
      data: { userId, ...input, isDefault: isDefaultForNew(count) },
      select: { id: true },
    });
    return { ok: true, id: created.id };
  });
}

export type AddressWriteResult = { ok: true } | { ok: false; error: "missing" };

/** Replaces an address's text; whether it is the default doesn't change. Last save wins. */
export async function updateSavedAddress(userId: string, id: string, input: SavedAddressInput): Promise<AddressWriteResult> {
  return prisma.$transaction(async (tx): Promise<AddressWriteResult> => {
    await lockUser(tx, userId);
    const { count } = await tx.savedAddress.updateMany({ where: { id, userId }, data: input });
    return count === 1 ? { ok: true } : { ok: false, error: "missing" };
  });
}

/** Makes one address the default and no other (FR-012). */
export async function setDefaultAddress(userId: string, id: string): Promise<AddressWriteResult> {
  return prisma.$transaction(async (tx): Promise<AddressWriteResult> => {
    await lockUser(tx, userId);
    const target = await tx.savedAddress.findFirst({ where: { id, userId }, select: { id: true } });
    if (!target) return { ok: false, error: "missing" };
    // Clear first: the partial unique index allows one default per user at any moment.
    await tx.savedAddress.updateMany({ where: { userId, isDefault: true, NOT: { id } }, data: { isDefault: false } });
    await tx.savedAddress.update({ where: { id }, data: { isDefault: true } });
    return { ok: true };
  });
}

export type DeleteAddressResult =
  | { ok: true; newDefault: { id: string; label: string | null; recipientName: string } | null }
  | { ok: false; error: "missing" };

/** Deletes an address; when it was the default, the newest remaining one takes over (US2-6). */
export async function deleteSavedAddress(userId: string, id: string): Promise<DeleteAddressResult> {
  return prisma.$transaction(async (tx): Promise<DeleteAddressResult> => {
    await lockUser(tx, userId);
    const target = await tx.savedAddress.findFirst({ where: { id, userId }, select: { isDefault: true } });
    if (!target) return { ok: false, error: "missing" };
    await tx.savedAddress.delete({ where: { id } });
    if (!target.isDefault) return { ok: true, newDefault: null };

    const next = nextDefaultAfterDelete(await tx.savedAddress.findMany({ where: { userId } }));
    if (!next) return { ok: true, newDefault: null };
    await tx.savedAddress.update({ where: { id: next.id }, data: { isDefault: true } });
    return { ok: true, newDefault: { id: next.id, label: next.label, recipientName: next.recipientName } };
  });
}

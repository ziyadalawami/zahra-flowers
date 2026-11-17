import "server-only";
import { prisma } from "@/lib/db";
import { photoFilePath } from "./photo-path";
import { PENDING_UPLOAD_TTL_MS } from "./photo-rules";

export { photoFilePath };

/**
 * Uploaded product photos, stored in `photo_files` (specs/008-admin-panel research R4, R7).
 * A file no product uses yet is "pending"; pending files older than 24 hours are swept.
 */

/** Deletes pending uploads older than 24 hours. Files in use are never touched (RESTRICT). */
export async function sweepUnattachedPhotos(now: Date = new Date()): Promise<number> {
  const { count } = await prisma.photoFile.deleteMany({
    where: { createdAt: { lt: new Date(now.getTime() - PENDING_UPLOAD_TTL_MS) }, productImage: null },
  });
  return count;
}

/** How many uploads this admin has that no product uses yet. */
export async function countPendingUploads(adminId: string): Promise<number> {
  return prisma.photoFile.count({ where: { createdById: adminId, productImage: null } });
}

export async function insertPhotoFile({
  bytes,
  width,
  height,
  adminId,
}: {
  bytes: Buffer;
  width: number;
  height: number;
  adminId: string;
}): Promise<{ fileId: string; previewUrl: string }> {
  const row = await prisma.photoFile.create({
    data: { bytes: new Uint8Array(bytes), byteSize: bytes.byteLength, width, height, createdById: adminId },
    select: { id: true },
  });
  return { fileId: row.id, previewUrl: photoFilePath(row.id) };
}

/** The JPEG bytes of one uploaded photo, or null. */
export async function readPhotoFile(id: string): Promise<Uint8Array | null> {
  const row = await prisma.photoFile.findUnique({ where: { id }, select: { bytes: true } });
  return row?.bytes ?? null;
}

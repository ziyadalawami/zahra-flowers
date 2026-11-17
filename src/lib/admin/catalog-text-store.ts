import "server-only";
import { prisma } from "@/lib/db";

/**
 * Category and occasion text as the admin panel reads and changes it (specs/008-admin-panel
 * FR-016, FR-017). Updates touch only names and descriptions, never `slug` or `position`.
 */

export type AdminCatalogRow = {
  id: string;
  slug: string;
  position: number;
  nameEn: string;
  nameAr: string;
  descriptionEn?: string;
  descriptionAr?: string;
  productCount: number;
};

export async function listAdminCategories(): Promise<AdminCatalogRow[]> {
  const rows = await prisma.category.findMany({
    orderBy: { position: "asc" },
    select: { id: true, slug: true, position: true, nameEn: true, nameAr: true, _count: { select: { products: true } } },
  });
  return rows.map(({ _count, ...row }) => ({ ...row, productCount: _count.products }));
}

export async function listAdminOccasions(): Promise<AdminCatalogRow[]> {
  const rows = await prisma.occasion.findMany({
    orderBy: { position: "asc" },
    select: {
      id: true,
      slug: true,
      position: true,
      nameEn: true,
      nameAr: true,
      descriptionEn: true,
      descriptionAr: true,
      _count: { select: { products: true } },
    },
  });
  return rows.map(({ _count, ...row }) => ({ ...row, productCount: _count.products }));
}

export async function readCategory(id: string) {
  return prisma.category.findUnique({ where: { id }, select: { id: true, slug: true, nameEn: true, nameAr: true } });
}

export async function readOccasion(id: string) {
  return prisma.occasion.findUnique({
    where: { id },
    select: { id: true, slug: true, nameEn: true, nameAr: true, descriptionEn: true, descriptionAr: true },
  });
}

/** Returns false when the category no longer exists. */
export async function updateCategoryText(id: string, text: { nameEn: string; nameAr: string }): Promise<boolean> {
  const { count } = await prisma.category.updateMany({ where: { id }, data: text });
  return count === 1;
}

/** Returns false when the occasion no longer exists. */
export async function updateOccasionText(
  id: string,
  text: { nameEn: string; nameAr: string; descriptionEn: string; descriptionAr: string },
): Promise<boolean> {
  const { count } = await prisma.occasion.updateMany({ where: { id }, data: text });
  return count === 1;
}

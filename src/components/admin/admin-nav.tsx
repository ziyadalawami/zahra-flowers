"use client";

import { useTranslations } from "next-intl";
import { CategoryNav } from "@/components/catalog/category-nav";
import { usePathname } from "@/i18n/navigation";

/** The panel's sections, in the order staff use them most. */
export const ADMIN_SECTIONS = [
  "orders",
  "customers",
  "delivery",
  "coupons",
  "products",
  "reviews",
  "categories",
  "occasions",
] as const;

/**
 * The panel's sections (specs/008-admin-panel contracts/ui-admin.md). Since the redesign
 * (2026-11-25) it is the same row as the shop's categories and the account pages (`CategoryNav`),
 * in its quiet look (brand round 2026-11-27): the current section sits on a dark shape, and when
 * the row is too wide it scrolls inside itself with ‹ › arrows, so the page never scrolls
 * horizontally (FR-026). A client
 * component only to read the path; a section's own pages (`/admin/orders/…`) keep it current.
 */
export function AdminNav() {
  const t = useTranslations("admin.nav");
  const pathname = usePathname();
  const current =
    ADMIN_SECTIONS.find((key) => pathname === `/admin/${key}` || pathname.startsWith(`/admin/${key}/`)) ?? null;

  return (
    <CategoryNav
      label={t("label")}
      // The first tab is the dashboard, the panel's home (`/admin`, specs/022-admin-dashboard FR-001).
      allLabel={t("dashboard")}
      basePath="/admin"
      categories={ADMIN_SECTIONS.map((slug) => ({ slug, name: t(slug) }))}
      currentSlug={current}
      look="quiet"
    />
  );
}

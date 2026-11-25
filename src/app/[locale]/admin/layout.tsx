import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { AdminNav } from "@/components/admin/admin-nav";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";

type LayoutProps = { children: ReactNode; params: Promise<{ locale: string }> };

/**
 * The admin panel's shell inside the store's header and footer (specs/008-admin-panel research
 * R16). It performs **no** access check: layouts are kept across client navigations, so a check
 * here would not run on every request. Every page calls `requireAdmin` and every action
 * `authorizeAdminAction` instead (research R2, FR-002).
 *
 * Redesign 2026-11-25: the "Admin panel" eyebrow and the section tabs match the storefront's
 * openings, and cards inside the panel are flat with a thin border (anything with `shadow-soft`
 * loses it), like the account and checkout cards.
 */
export default async function AdminLayout({ children, params }: LayoutProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin" });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-10 pb-16 sm:px-6 sm:pt-14 sm:pb-24 [&_.shadow-soft]:shadow-none">
      <div className="flex flex-col gap-2">
        {/* The site's eyebrow (a short rule and tracked caps), here a link back to the overview. */}
        <Link
          href="/admin"
          className="label-caps relative inline-flex min-h-11 w-fit items-center gap-3 text-primary transition-colors duration-150 hover:text-secondary-foreground"
        >
          <span aria-hidden="true" className="h-px w-10 bg-primary/50" />
          {t("panelTitle")}
          <PendingLinkIndicator />
        </Link>
        <AdminNav />
      </div>
      {children}
    </div>
  );
}

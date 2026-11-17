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
 */
export default async function AdminLayout({ children, params }: LayoutProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin" });

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-4 border-b border-border pb-4">
        <Link
          href="/admin"
          className="label-caps relative inline-flex min-h-11 w-fit items-center text-muted-foreground transition-colors duration-150 hover:text-primary"
        >
          {t("panelTitle")}
          <PendingLinkIndicator />
        </Link>
        <AdminNav />
      </div>
      {children}
    </div>
  );
}

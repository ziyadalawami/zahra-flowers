import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { AdminNav } from "@/components/admin/admin-nav";
import { ADMIN_CLIENT_NAMESPACES, pickMessages } from "@/i18n/client-messages";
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
  // The panel's client components also need the admin text, which storefront pages don't get
  // (client-messages.ts). This provider replaces the layout's messages for the panel.
  const clientMessages = pickMessages(await getMessages({ locale }), ADMIN_CLIENT_NAMESPACES);

  return (
    <NextIntlClientProvider messages={clientMessages}>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-10 pb-16 sm:px-6 sm:pt-14 sm:pb-24 [&_.shadow-soft]:shadow-none">
        <div className="flex flex-col gap-2">
          {/* The panel's label, in the plain label voice. A label, not a link: the first tab,
              Dashboard, is the panel's home (2026-11-26). */}
          <p className="label-text inline-flex min-h-11 items-center gap-3 text-primary">
            {t("panelTitle")}
          </p>
          <AdminNav />
        </div>
        {children}
      </div>
    </NextIntlClientProvider>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminStockPanel } from "@/components/admin/admin-stock-panel";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { countStockLevels } from "@/lib/admin/product-store";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string }> };

// Reads the session on every request; never indexed (specs/008-admin-panel FR-006, research R16).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin" });
  return buildPageMetadata({ title: t("home.title"), description: t("meta.description"), href: "/admin", noIndex: true });
}

const SECTIONS = [
  { href: "/admin/orders", key: "orders" },
  { href: "/admin/products", key: "products" },
  { href: "/admin/categories", key: "categories" },
  { href: "/admin/occasions", key: "occasions" },
] as const;

/**
 * The panel's home: the stock panel (specs/011-product-inventory FR-021) and links to its sections.
 * Other statistics stay out of scope (008 spec US1-4).
 */
export default async function AdminHomePage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  await requireAdmin(locale, "/admin");
  const t = await getTranslations({ locale, namespace: "admin" });
  const stockLevels = await countStockLevels();

  return (
    <>
      <AdminPageHeader title={t("home.title")} description={t("home.intro")} />
      <div className="mb-6">
        <AdminStockPanel {...stockLevels} />
      </div>
      <ul className="grid gap-4 sm:grid-cols-2">
        {SECTIONS.map((section) => (
          <li key={section.href}>
            <Link
              href={section.href}
              className="relative flex h-full flex-col gap-2 rounded-lg border border-border bg-card p-6 shadow-soft transition-colors duration-150 hover:border-primary"
            >
              <span className="font-display text-2xl text-foreground">{t(`nav.${section.key}`)}</span>
              <span className="text-muted-foreground">{t(`home.${section.key}Description`)}</span>
              <PendingLinkIndicator />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

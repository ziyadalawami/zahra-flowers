import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminStockPanel } from "@/components/admin/admin-stock-panel";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { countRefundsNeeded } from "@/lib/admin/order-admin-store";
import { countAwaiting } from "@/lib/reviews/review-moderation-store";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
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
  { href: "/admin/reviews", key: "reviews" },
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
  // Release lapsed card-order holds first (specs/015-card-payments research R9).
  await sweepOverduePayments("render");
  const t = await getTranslations({ locale, namespace: "admin" });
  const [stockLevels, refundsNeeded, reviewsAwaiting] = await Promise.all([
    countStockLevels(),
    countRefundsNeeded(),
    countAwaiting(),
  ]);

  return (
    <>
      <AdminPageHeader title={t("home.title")} description={t("home.intro")} />
      <div className="mb-6 flex flex-col gap-4">
        <AdminStockPanel {...stockLevels} />
        {refundsNeeded > 0 ? (
          // Paid orders that were cancelled and still need a refund by hand (015 FR-022).
          <Link
            href={{ pathname: "/admin/orders", query: { status: "CANCELLED", payment: "paid" } }}
            data-slot="admin-refunds-needed"
            className="relative inline-flex min-h-11 w-fit items-center font-medium text-destructive underline-offset-4 hover:underline"
          >
            {t("refundsNeeded", { count: refundsNeeded })}
            <PendingLinkIndicator />
          </Link>
        ) : null}
        {reviewsAwaiting > 0 ? (
          // Reviews waiting for a staff decision (specs/017-product-reviews FR-015).
          <Link
            href="/admin/reviews"
            data-slot="admin-reviews-awaiting"
            className="relative inline-flex min-h-11 w-fit items-center font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("reviewsAwaiting", { count: reviewsAwaiting })}
            <PendingLinkIndicator />
          </Link>
        ) : null}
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

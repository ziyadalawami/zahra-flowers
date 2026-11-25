import {
  ArrowRightIcon,
  CalendarHeartIcon,
  Flower2Icon,
  LayoutGridIcon,
  ReceiptTextIcon,
  StarIcon,
  TicketPercentIcon,
  TruckIcon,
  UsersRoundIcon,
} from "lucide-react";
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
import type { ADMIN_SECTIONS } from "@/components/admin/admin-nav";

type PageProps = { params: Promise<{ locale: string }> };

// Reads the session on every request; never indexed (specs/008-admin-panel FR-006, research R16).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "admin" });
  return buildPageMetadata({ title: t("home.title"), description: t("meta.description"), href: "/admin", noIndex: true });
}

/** Every section, in the tabs' order, with its icon (redesign 2026-11-25). */
const SECTIONS = [
  { key: "orders", icon: ReceiptTextIcon },
  { key: "customers", icon: UsersRoundIcon },
  { key: "delivery", icon: TruckIcon },
  { key: "coupons", icon: TicketPercentIcon },
  { key: "products", icon: Flower2Icon },
  { key: "reviews", icon: StarIcon },
  { key: "categories", icon: LayoutGridIcon },
  { key: "occasions", icon: CalendarHeartIcon },
] as const satisfies readonly { key: (typeof ADMIN_SECTIONS)[number]; icon: unknown }[];

/**
 * The panel's home: the stock panel (specs/011-product-inventory FR-021) and links to every
 * section, one card each with its icon, in the tabs' order.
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
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SECTIONS.map(({ key, icon: Icon }) => (
          <li key={key}>
            {/* A row on phones (icon beside the words), a tile from the small breakpoint up. */}
            <Link
              href={`/admin/${key}`}
              className="group relative flex h-full gap-4 rounded-md border border-border bg-card p-5 pe-12 transition-[border-color,translate] duration-200 hover:-translate-y-0.5 hover:border-primary/60 motion-reduce:hover:translate-y-0 sm:flex-col sm:gap-3 sm:p-6"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                <Icon aria-hidden="true" strokeWidth={1.25} className="size-5" />
              </span>
              <span className="flex min-w-0 flex-col gap-1 sm:gap-3">
                <span className="font-display text-2xl text-foreground">{t(`nav.${key}`)}</span>
                <span className="text-sm leading-relaxed text-muted-foreground">{t(`home.${key}Description`)}</span>
              </span>
              <ArrowRightIcon
                aria-hidden="true"
                strokeWidth={1.25}
                className="absolute end-5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground transition-[translate,color] duration-200 group-hover:text-primary sm:end-6 sm:top-9 sm:translate-y-0 rtl:-scale-x-100"
              />
              <PendingLinkIndicator />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AdminOrderDetail } from "@/components/admin/admin-order-detail";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { OrderStatusForm } from "@/components/admin/order-status-form";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireAdmin } from "@/lib/admin/access";
import { readAdminOrder } from "@/lib/admin/order-admin-store";
import { localizeOrder } from "@/lib/checkout/localize-order";
import { formatOrderNumber, parseOrderNumberParam } from "@/lib/checkout/order-rules";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = { params: Promise<{ locale: string; orderNumber: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { orderNumber } = await params;
  const parsed = parseOrderNumberParam(orderNumber);
  const t = await getTranslations({ locale, namespace: "admin.orders" });
  return buildPageMetadata({
    title: t("detail.title", { number: parsed ? formatOrderNumber(parsed) : "" }),
    description: t("description"),
    href: `/admin/orders/${parsed ?? "unknown"}`,
    noIndex: true,
  });
}

/** One order with its details, status form and history (specs/008-admin-panel US2-4–US2-7). */
export default async function AdminOrderPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const { orderNumber } = await params;
  const parsed = parseOrderNumberParam(orderNumber);
  await requireAdmin(locale, parsed ? `/admin/orders/${parsed}` : "/admin/orders");
  if (!parsed) notFound();
  const row = await readAdminOrder(parsed);
  if (!row) notFound();

  const t = await getTranslations({ locale, namespace: "admin.orders" });
  const order = localizeOrder(row, locale);

  return (
    <>
      <Link
        href="/admin/orders"
        className="relative inline-flex min-h-11 w-fit items-center font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("detail.backToList")}
        <PendingLinkIndicator />
      </Link>
      <AdminPageHeader title={t("detail.title", { number: order.displayNumber })} />
      <OrderStatusForm
        orderId={row.id}
        orderNumber={row.orderNumber}
        displayNumber={order.displayNumber}
        status={row.status}
      />
      <AdminOrderDetail
        orderId={row.id}
        order={order}
        attempts={row.paymentAttempts}
        customer={row.user}
        history={row.statusChanges.map((change) => ({
          id: change.id,
          fromStatus: change.fromStatus,
          toStatus: change.toStatus,
          changedAt: change.changedAt,
          actor: change.actor,
          adminName: change.changedBy?.name ?? null,
        }))}
      />
    </>
  );
}

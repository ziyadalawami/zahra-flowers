import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OrderList } from "@/components/orders/order-list";
import { OrdersEmpty } from "@/components/orders/orders-empty";
import { resolveLocale } from "@/i18n/resolve-locale";
import { requireCustomer } from "@/lib/checkout/access";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import { localizeOrderListItem } from "@/lib/checkout/localize-order";
import { listOrders } from "@/lib/checkout/order-store";
import { buildPageMetadata } from "@/lib/page-metadata";
import { AccountShell } from "@/components/account/account-shell";

type PageProps = { params: Promise<{ locale: string }> };

// One customer's orders: read on every request, never cached or indexed
// (specs/007-checkout contracts/routes.md "/orders"). No loading.tsx (research R11).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "orders" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/orders", noIndex: true });
}

export default async function OrdersPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const session = await requireCustomer(locale, "/orders", "orders");
  // Lapsed card orders show as cancelled, not "Pay now" (specs/015-card-payments research R9).
  await sweepOverduePayments("render", { userId: session.user.id });
  const t = await getTranslations({ locale, namespace: "orders" });
  const orders = (await listOrders(session.user.id)).map(localizeOrderListItem);

  return (
    <AccountShell current="orders" id="orders-title" title={t("title")} body={t("description")}>
      {/* The list keeps a readable width; the empty message is centred on the page. */}
      {orders.length === 0 ? <OrdersEmpty /> : <div className="max-w-4xl"><OrderList orders={orders} /></div>}
    </AccountShell>
  );
}

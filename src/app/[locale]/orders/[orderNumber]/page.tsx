import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { CartCountReset } from "@/components/orders/cart-count-reset";
import { OrderConfirmation } from "@/components/orders/order-confirmation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { getSession } from "@/lib/auth/session";
import type { CancelOrderNotice } from "./actions";
import { localizeOrder, localizeOrderTimeline } from "@/lib/checkout/localize-order";
import { formatOrderNumber, parseOrderNumberParam } from "@/lib/checkout/order-rules";
import { readOrderForOwner } from "@/lib/checkout/order-store";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string; orderNumber: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// One customer's order: read on every request, never cached or indexed
// (specs/007-checkout contracts/routes.md "/orders/{orderNumber}").
export const dynamic = "force-dynamic";

const CANCEL_NOTICES: ReadonlySet<string> = new Set<CancelOrderNotice>(["cancelled", "alreadyCancelled", "notCancellable"]);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { orderNumber } = await params;
  const t = await getTranslations({ locale, namespace: "orders.confirmation" });
  const parsed = parseOrderNumberParam(orderNumber);
  return buildPageMetadata({
    title: t("title", { number: parsed ? formatOrderNumber(parsed) : "" }),
    description: t("description"),
    href: `/orders/${parsed ?? orderNumber}`,
    noIndex: true,
  });
}

export default async function OrderPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const { orderNumber } = await params;
  const parsed = parseOrderNumberParam(orderNumber);
  // Someone else's order, an unknown number and no session all look the same (FR-024).
  if (!parsed) notFound();
  const session = await getSession();
  if (!session) notFound();
  const row = await readOrderForOwner(session.user.id, parsed);
  if (!row) notFound();

  const { placed, notice } = await searchParams;
  const justPlaced = placed === "1";
  // Only the known answers to a cancellation (specs/013-order-tracking-cancel contracts/routes-and-actions.md).
  const cancelNotice = typeof notice === "string" && CANCEL_NOTICES.has(notice) ? (notice as CancelOrderNotice) : null;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <CartCountReset placed={justPlaced} />
      <OrderConfirmation
        order={localizeOrder(row, locale)}
        placed={justPlaced}
        timeline={localizeOrderTimeline(row)}
        notice={cancelNotice}
      />
    </div>
  );
}

import { CircleAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { formatStorePrice } from "@/lib/money";
import { CheckoutAddressNotice } from "@/components/checkout/checkout-address-notice";
import { CheckoutEmpty } from "@/components/checkout/checkout-empty";
import { CheckoutSteps } from "@/components/checkout/checkout-steps";
import { OrderSummary } from "@/components/checkout/order-summary";
import { PlaceOrderForm } from "@/components/checkout/place-order-form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { redirect } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { readCartRows } from "@/lib/cart/cart-store";
import { localizeCart } from "@/lib/cart/localize-cart";
import { requireCustomer } from "@/lib/checkout/access";
import { parseCheckoutAddressNotice } from "@/lib/checkout/checkout-schema";
import { isDeliveryDateAllowed } from "@/lib/checkout/delivery-date";
import { readDeliveryAvailability } from "@/lib/checkout/delivery-store";
import { orderTotals } from "@/lib/checkout/order-pricing";
import type { ReviewedCart } from "@/lib/checkout/order-rules";
import { readDraft } from "@/lib/checkout/order-store";
import { env } from "@/lib/env";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// The summary is read on every request, so it always shows the live cart (FR-013, FR-018).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "checkout" });
  return buildPageMetadata({
    title: t("reviewTitle"),
    description: t("reviewDescription"),
    href: "/checkout/review",
    noIndex: true,
  });
}

export default async function CheckoutReviewPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const session = await requireCustomer(locale, "/checkout/review", "checkout");
  const userId = session.user.id;
  // "Save to my addresses" result (specs/009-user-profile research R6).
  const addressNotice = parseCheckoutAddressNotice((await searchParams).address);
  const t = await getTranslations({ locale, namespace: "checkout" });
  const tCart = await getTranslations({ locale, namespace: "cart.summary" });

  const cart = localizeCart(await readCartRows({ kind: "user", userId }), locale);
  // A short or sold-out line is fixed on the cart page first (specs/011-product-inventory FR-012).
  if (cart.needsAttention) {
    return redirect({ href: "/cart", locale });
  }

  const draft = await readDraft(userId);
  // A draft from before 012, or one whose slot was refused, chooses a slot first (research R5).
  const slotKey = draft?.deliverySlot;
  if (!draft || !slotKey) {
    return redirect({ href: "/checkout", locale });
  }

  const delivery = await readDeliveryAvailability({ now: new Date(), dates: [draft.deliveryDate] });
  const slot = delivery.config.slots.find((candidate) => candidate.key === slotKey);
  const statuses = delivery.availability[draft.deliveryDate];
  // The date left the window (e.g. the day turned over), or the slot can no longer be booked.
  const problem: "deliveryDateUnavailable" | "slotFull" | "slotOff" | "slotTooLate" | null =
    !isDeliveryDateAllowed(draft.deliveryDate, delivery.window) || !statuses || !slot
      ? "deliveryDateUnavailable"
      : statuses[slotKey] === "full"
        ? "slotFull"
        : statuses[slotKey] === "off"
          ? "slotOff"
          : statuses[slotKey] === "tooLate"
            ? "slotTooLate"
            : null;
  const dateAllowed = problem === null;

  let content: React.ReactNode;
  if (cart.lines.length === 0) {
    content = <CheckoutEmpty />;
  } else {
    const format = await getFormatter({ locale });
    // The total includes the current fee; "Place order" compares it with the live one (012 R7).
    const totals = orderTotals({ lines: cart.lines, deliveryFeeMinor: delivery.config.feeMinor });
    const total = formatStorePrice(format, totals.totalMinor, env.STORE_CURRENCY);
    const slotView = slot ? { key: slot.key, startMinute: slot.startMinute, endMinute: slot.endMinute } : null;
    const reviewed: ReviewedCart = {
      lines: cart.lines.map((line) => ({ slug: line.slug, quantity: line.quantity, unitPriceMinor: line.unitPriceMinor })),
      totalMinor: totals.totalMinor,
      delivery: {
        feeMinor: totals.deliveryFeeMinor,
        slot: slotKey,
        startMinute: slot?.startMinute ?? 0,
        endMinute: slot?.endMinute ?? 0,
      },
    };
    content = (
      <div className="flex max-w-3xl flex-col gap-10">
        {dateAllowed ? null : (
          <Alert role="alert" variant="destructive" data-slot="date-unavailable">
            <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
            <AlertDescription>{t(`errors.${problem ?? "deliveryDateUnavailable"}`)}</AlertDescription>
          </Alert>
        )}
        <OrderSummary cart={cart} details={{ ...draft, slot: slotView }} totals={totals} showPayment={false} />
        {dateAllowed ? (
          <div className="border-t border-border pt-8">
            <PlaceOrderForm
              checkoutKey={draft.checkoutKey}
              reviewedLines={JSON.stringify(reviewed)}
              confirmLabel={
                draft.recipientIsBuyer ? t("confirm.buyerPays", { total }) : t("confirm.recipientPays", { total })
              }
              cashNote={
                draft.recipientIsBuyer ? t("payment.buyerPays", { total }) : t("payment.recipientPays", { total })
              }
              cardNote={t("payment.cardNote", { total })}
              recipientPaysNothing={draft.recipientIsBuyer ? null : t("payment.recipientPaysNothing")}
              deliveryFeeText={
                totals.deliveryFeeMinor === 0
                  ? tCart("freeDelivery")
                  : formatStorePrice(format, totals.deliveryFeeMinor, env.STORE_CURRENCY)
              }
            />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-4xl leading-tight text-foreground sm:text-5xl">{t("reviewTitle")}</h1>
      {cart.lines.length > 0 ? <CheckoutSteps current="review" /> : null}
      {addressNotice ? <CheckoutAddressNotice notice={addressNotice} /> : null}
      {content}
    </div>
  );
}

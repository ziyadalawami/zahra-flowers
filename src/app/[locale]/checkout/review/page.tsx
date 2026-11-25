import { CircleAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { formatStorePrice } from "@/lib/money";
import { CheckoutAddressNotice } from "@/components/checkout/checkout-address-notice";
import { CheckoutEmpty } from "@/components/checkout/checkout-empty";
import { CheckoutSteps } from "@/components/checkout/checkout-steps";
import { CouponForm, type CouponPageNotice } from "@/components/checkout/coupon-form";
import { CouponNotice } from "@/components/checkout/coupon-notice";
import { OrderSummary } from "@/components/checkout/order-summary";
import { PageIntro } from "@/components/page-intro";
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
import { evaluateCouponById } from "@/lib/coupons/coupon-store";
import { env } from "@/lib/env";
import { CARD_MINIMUM_MINOR, cardPaymentAllowed } from "@/lib/payments/payment-rules";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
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
  const query = await searchParams;
  const addressNotice = parseCheckoutAddressNotice(query.address);
  // After applying, replacing or removing a code (specs/018-discount-coupons contracts/routes.md).
  const couponNotice: CouponPageNotice | null =
    query.coupon === "applied" || query.coupon === "replaced" || query.coupon === "removed" ? query.coupon : null;
  const t = await getTranslations({ locale, namespace: "checkout" });
  const tCart = await getTranslations({ locale, namespace: "cart.summary" });

  // Lapsed card orders give their coupon uses back before the coupon is checked (CLAUDE.md
  // "Payments"; specs/018-discount-coupons FR-006).
  await sweepOverduePayments("render", { userId });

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
    // The draft's coupon, checked again on every render; nothing is written here (018 research R5).
    const evaluated = draft.couponId
      ? await evaluateCouponById({ couponId: draft.couponId, userId, subtotalMinor: cart.totalMinor, now: new Date() })
      : null;
    const evaluation = evaluated?.evaluation ?? null;
    const discount =
      evaluated?.coupon && evaluation?.ok ? { code: evaluated.coupon.code, amountMinor: evaluation.discountMinor } : null;
    const refused = evaluated?.coupon && evaluation && !evaluation.ok ? { code: evaluated.coupon.code, evaluation } : null;
    // The total includes the current fee and discount; "Place order" compares it with the live one
    // (012 R7, 018 R6).
    const totals = orderTotals({
      lines: cart.lines,
      deliveryFeeMinor: delivery.config.feeMinor,
      discountMinor: discount?.amountMinor ?? 0,
    });
    const total = formatStorePrice(format, totals.totalMinor, env.STORE_CURRENCY);
    const nothingDue = totals.totalMinor === 0;
    // Card payment needs a total the provider accepts (018 FR-017, research R10).
    const cardAllowed = cardPaymentAllowed(totals.totalMinor, env.STORE_CURRENCY);
    const cardMinimum = CARD_MINIMUM_MINOR[env.STORE_CURRENCY.toUpperCase()] ?? 0;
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
      coupon: discount && draft.couponId ? { couponId: draft.couponId, discountMinor: discount.amountMinor } : null,
    };
    content = (
      <div className="flex flex-col gap-10">
        {dateAllowed ? null : (
          <Alert role="alert" variant="destructive" data-slot="date-unavailable">
            <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
            <AlertDescription>{t(`errors.${problem ?? "deliveryDateUnavailable"}`)}</AlertDescription>
          </Alert>
        )}
        {/* Two columns like the details page: the details, coupon and payment on the left, the
            products and totals in the "Your order" card on the right (redesign 2026-11-25). */}
        <OrderSummary
          cart={cart}
          details={{ ...draft, slot: slotView }}
          totals={totals}
          discount={discount}
          showPayment={false}
          split
          cardHeading={t("cart.heading")}
        >
        <div className="flex flex-col gap-4 border-t border-border pt-8">
          {refused && !refused.evaluation.ok ? (
            <CouponNotice
              code={refused.code}
              reason={refused.evaluation.reason}
              minimumMinor={refused.evaluation.minimumMinor}
              shortfallMinor={refused.evaluation.shortfallMinor}
              currency={env.STORE_CURRENCY}
            />
          ) : null}
          <CouponForm
            checkoutKey={draft.checkoutKey}
            currency={env.STORE_CURRENCY}
            applied={discount}
            removable={refused ? refused.code : null}
            notice={couponNotice}
          />
        </div>
        {dateAllowed ? (
          <div className="border-t border-border pt-8">
            <PlaceOrderForm
              checkoutKey={draft.checkoutKey}
              reviewedLines={JSON.stringify(reviewed)}
              confirmLabel={
                nothingDue
                  ? t("confirm.nothingDue")
                  : draft.recipientIsBuyer
                    ? t("confirm.buyerPays", { total })
                    : t("confirm.recipientPays", { total })
              }
              cashNote={
                nothingDue
                  ? t("payment.nothingDue")
                  : draft.recipientIsBuyer
                    ? t("payment.buyerPays", { total })
                    : t("payment.recipientPays", { total })
              }
              cardAllowed={cardAllowed}
              cardUnavailableNote={
                cardAllowed
                  ? null
                  : nothingDue
                    ? t("payment.cardUnavailableFree")
                    : t("payment.cardUnavailableSmall", {
                        minimum: formatStorePrice(format, cardMinimum, env.STORE_CURRENCY),
                      })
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
        </OrderSummary>
      </div>
    );
  }

  return (
    <>
      <PageIntro
        id="review-title"
        rule={false}
        eyebrow={cart.lines.length > 0 ? <CheckoutSteps current="review" /> : undefined}
        title={t("reviewTitle")}
      />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pb-16 sm:px-6 sm:pb-24">
        {addressNotice ? <CheckoutAddressNotice notice={addressNotice} /> : null}
        {content}
      </div>
    </>
  );
}

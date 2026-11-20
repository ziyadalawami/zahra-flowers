import { CircleAlertIcon } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { formatStorePrice } from "@/components/catalog/price";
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
import { deliveryWindow, isDeliveryDateAllowed } from "@/lib/checkout/delivery-date";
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

  const cart = localizeCart(await readCartRows({ kind: "user", userId }), locale);
  // A short or sold-out line is fixed on the cart page first (specs/011-product-inventory FR-012).
  if (cart.needsAttention) {
    return redirect({ href: "/cart", locale });
  }

  const draft = await readDraft(userId);
  if (!draft) {
    return redirect({ href: "/checkout", locale });
  }

  const window = deliveryWindow(new Date(), env.STORE_TIME_ZONE);
  const dateAllowed = isDeliveryDateAllowed(draft.deliveryDate, window);

  let content: React.ReactNode;
  if (cart.lines.length === 0) {
    content = <CheckoutEmpty />;
  } else {
    const format = await getFormatter({ locale });
    const total = formatStorePrice(format, cart.totalMinor, env.STORE_CURRENCY);
    const reviewed: ReviewedCart = {
      lines: cart.lines.map((line) => ({ slug: line.slug, quantity: line.quantity, unitPriceMinor: line.unitPriceMinor })),
      totalMinor: cart.totalMinor,
    };
    content = (
      <div className="flex max-w-3xl flex-col gap-10">
        {dateAllowed ? null : (
          <Alert role="alert" variant="destructive" data-slot="date-unavailable">
            <CircleAlertIcon strokeWidth={1.25} aria-hidden="true" />
            <AlertDescription>{t("errors.deliveryDateUnavailable")}</AlertDescription>
          </Alert>
        )}
        <OrderSummary cart={cart} details={draft} />
        {dateAllowed ? (
          <div className="border-t border-border pt-8">
            <PlaceOrderForm
              checkoutKey={draft.checkoutKey}
              reviewedLines={JSON.stringify(reviewed)}
              confirmLabel={
                draft.recipientIsBuyer ? t("confirm.buyerPays", { total }) : t("confirm.recipientPays", { total })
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

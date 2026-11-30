import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ViewTransition } from "react";
import { CartEmpty } from "@/components/cart/cart-empty";
import { CartLine } from "@/components/cart/cart-line";
import { CartNotices } from "@/components/cart/cart-notices";
import { CartSummary } from "@/components/cart/cart-summary";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageIntro } from "@/components/page-intro";
import { resolveLocale } from "@/i18n/resolve-locale";
import { readCartRows, resolveCartOwner } from "@/lib/cart/cart-store";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import { localizeCart } from "@/lib/cart/localize-cart";
import { readDeliveryConfig } from "@/lib/checkout/delivery-store";
import { orderTotals } from "@/lib/checkout/order-pricing";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Each shopper's own cart: read on every request, never cached or indexed
// (specs/006-shopping-cart contracts/routes.md "/cart").
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "cart" });
  return buildPageMetadata({
    title: t("title"),
    description: t("description"),
    href: "/cart",
    noIndexFollow: true,
  });
}

export default async function CartPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "cart" });
  // Set by checkout when a placement found too little stock (specs/011-product-inventory FR-019).
  const stockChanged = (await searchParams).notice === "stockChanged";
  // Reading never writes (research R9): a stale guest cart reads as empty.
  // Units held by lapsed card orders go back on sale before the cart is checked (015 R9).
  await sweepOverduePayments("render");
  const cart = localizeCart(await readCartRows(await resolveCartOwner()), locale);

  return (
    <>
    <PageIntro id="cart-title" title={t("title")} />
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
      {stockChanged ? (
        <Alert variant="warning" data-slot="cart-stock-changed" className="mb-8">
          <AlertDescription>{t("notices.stockChanged")}</AlertDescription>
        </Alert>
      ) : null}
      {cart.notices.length > 0 ? (
        // Folds away when dismissed (globals.css, "Folding away"); the margin is inside, so it goes too.
        <div data-slot="cart-notices-fold" className="fold-away">
          <div className="pb-8">
            <CartNotices notices={cart.notices} />
          </div>
        </div>
      ) : null}
      {cart.lines.length === 0 ? (
        <CartEmpty />
      ) : (
        <div className="flex flex-col gap-10 lg:flex-row lg:items-start">
          <ul aria-label={t("line.listLabel")} data-slot="cart-lines" className="flex min-w-0 flex-1 flex-col">
            {/* A removed line fades and the rest glide up (globals.css, "Removing a line"). */}
            {cart.lines.map((line) => (
              <ViewTransition
                key={line.slug}
                name={`cart-line-${line.slug}`}
                update="list-move"
                exit="list-gone"
                default="none"
              >
                <CartLine line={line} />
              </ViewTransition>
            ))}
          </ul>
          <div className="w-full lg:w-96">
            <CartSummary
              totalQuantity={cart.totalQuantity}
              totals={orderTotals({ lines: cart.lines, deliveryFeeMinor: (await readDeliveryConfig()).feeMinor })}
              needsAttention={cart.needsAttention}
            />
          </div>
        </div>
      )}
    </div>
    </>
  );
}

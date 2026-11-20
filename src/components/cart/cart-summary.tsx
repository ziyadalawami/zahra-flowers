import { getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/**
 * The cart's item count and total (specs/006-shopping-cart FR-008, contracts/ui-cart.md
 * "CartSummary"). The total is computed on the server in minor units. The Checkout button leads to
 * specs/007-checkout (FR-003); there are no delivery, tax or discount rows.
 */
export async function CartSummary({
  totalQuantity,
  totalMinor,
  needsAttention = false,
}: {
  totalQuantity: number;
  totalMinor: number;
  /** A line is short or out of stock: checkout waits (specs/011-product-inventory FR-012). */
  needsAttention?: boolean;
}) {
  const t = await getTranslations("cart.summary");
  return (
    <section
      data-slot="cart-summary"
      aria-labelledby="cart-summary-title"
      className="flex flex-col gap-4 rounded-md border border-border bg-card p-6 lg:sticky lg:top-24"
    >
      <h2 id="cart-summary-title" className="font-display text-2xl text-foreground">
        {t("title")}
      </h2>
      <p data-slot="cart-summary-items" className="text-muted-foreground">
        {t("items", { count: totalQuantity })}
      </p>
      <p className="flex items-baseline justify-between gap-4 border-t border-border pt-4">
        <span className="label-caps text-foreground">{t("total")}</span>
        <span data-slot="cart-total" className="text-2xl text-foreground">
          <Price amountMinor={totalMinor} />
        </span>
      </p>
      {needsAttention ? (
        <>
          <Alert variant="warning" data-slot="cart-needs-attention">
            <AlertDescription id="cart-needs-attention">{t("needsAttention")}</AlertDescription>
          </Alert>
          {/* Not a link: there is nowhere to go until the lines are fixed. */}
          <Button
            type="button"
            size="lg"
            className="w-full"
            disabled
            aria-disabled="true"
            aria-describedby="cart-needs-attention"
            data-slot="cart-checkout-unavailable"
          >
            {t("checkoutUnavailable")}
          </Button>
        </>
      ) : (
        <Button asChild size="lg" className="w-full">
          <Link href="/checkout" data-slot="cart-checkout" className="relative">
            {t("checkout")}
            <PendingLinkIndicator />
          </Link>
        </Button>
      )}
    </section>
  );
}

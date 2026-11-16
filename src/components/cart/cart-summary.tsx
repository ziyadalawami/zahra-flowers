import { getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";

/**
 * The cart's item count and total (specs/006-shopping-cart FR-008, contracts/ui-cart.md
 * "CartSummary"). The total is computed on the server in minor units. No checkout, delivery, tax or
 * discount rows: those belong to later features.
 */
export async function CartSummary({ totalQuantity, totalMinor }: { totalQuantity: number; totalMinor: number }) {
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
    </section>
  );
}

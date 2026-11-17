import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { Price } from "@/components/catalog/price";
import type { CartView } from "@/lib/cart/localize-cart";

type CheckoutCartListProps = {
  cart: Pick<CartView, "lines" | "totalMinor">;
  heading: string;
  headingId: string;
};

/**
 * The products being ordered, compact (specs/007-checkout contracts/ui-checkout.md
 * "CheckoutCartList"). Prices and totals come from the server in minor units.
 */
export async function CheckoutCartList({ cart, heading, headingId }: CheckoutCartListProps) {
  const t = await getTranslations("checkout.cart");
  return (
    <section aria-labelledby={headingId} data-slot="checkout-cart" className="flex flex-col gap-4">
      <h2 id={headingId} className="font-display text-2xl text-foreground">
        {heading}
      </h2>
      <ul className="flex flex-col divide-y divide-border">
        {cart.lines.map((line) => (
          <li key={line.slug} data-slot="checkout-line" className="flex items-center gap-4 py-3">
            <div className="relative aspect-[4/5] w-14 shrink-0 overflow-hidden rounded-sm bg-muted">
              {line.mainImage ? (
                <Image src={line.mainImage.path} alt={line.mainImage.alt} fill sizes="56px" className="object-cover" />
              ) : null}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="font-medium text-foreground">{line.name}</span>
              <span className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
                <span>{t("quantity", { count: line.quantity })}</span>
                <Price amountMinor={line.unitPriceMinor} />
              </span>
            </div>
            <Price amountMinor={line.lineTotalMinor} className="text-foreground" />
          </li>
        ))}
      </ul>
      <p className="flex items-baseline justify-between gap-4 border-t border-border pt-4">
        <span className="label-caps text-foreground">{t("total")}</span>
        <span data-slot="checkout-total" className="text-2xl text-foreground">
          <Price amountMinor={cart.totalMinor} />
        </span>
      </p>
    </section>
  );
}

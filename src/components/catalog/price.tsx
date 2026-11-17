import { getFormatter } from "next-intl/server";
import { env } from "@/lib/env";
import { minorToMajor } from "@/lib/money";
import { cn } from "@/lib/utils";

type PriceProps = {
  /** Amount in the store currency's smallest unit (cents). */
  amountMinor: number;
  /**
   * The amount's currency. Defaults to the store currency; stored orders pass the currency they
   * were placed in (specs/007-checkout research R9).
   */
  currency?: string;
  className?: string;
};

/**
 * The only place a price is rendered (specs/004-product-catalog FR-029, constitution
 * Principle VIII): the store's one currency, formatted for the page's language. Western digits
 * in both languages, like the rest of the site.
 */
export async function Price({ amountMinor, currency = env.STORE_CURRENCY, className }: PriceProps) {
  const format = await getFormatter();
  return (
    <span data-slot="price" className={cn("tabular-nums", className)}>
      {formatStorePrice(format, amountMinor, currency)}
    </span>
  );
}

/**
 * The price text `Price` renders, for places that need it inside other text (the shop's price
 * filter chip, specs/005-shop-discovery FR-024). Same format, so both always agree.
 */
export function formatStorePrice(
  format: Awaited<ReturnType<typeof getFormatter>>,
  amountMinor: number,
  currency: string,
): string {
  return format.number(minorToMajor(amountMinor, currency), {
    style: "currency",
    currency,
    numberingSystem: "latn",
  });
}

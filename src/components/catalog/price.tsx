import { getFormatter } from "next-intl/server";
import { env } from "@/lib/env";
import { minorToMajor } from "@/lib/money";
import { cn } from "@/lib/utils";

type PriceProps = {
  /** Amount in the store currency's smallest unit (cents). */
  amountMinor: number;
  className?: string;
};

/**
 * The only place a price is rendered (specs/004-product-catalog FR-029, constitution
 * Principle VIII): the store's one currency, formatted for the page's language. Western digits
 * in both languages, like the rest of the site.
 */
export async function Price({ amountMinor, className }: PriceProps) {
  const format = await getFormatter();
  const currency = env.STORE_CURRENCY;
  return (
    <span data-slot="price" className={cn("tabular-nums", className)}>
      {format.number(minorToMajor(amountMinor, currency), {
        style: "currency",
        currency,
        numberingSystem: "latn",
      })}
    </span>
  );
}

import Image from "next/image";
import { Price } from "@/components/catalog/price";
import { Link } from "@/i18n/navigation";
import type { CartLineView } from "@/lib/cart/localize-cart";
import { CartLineShell } from "./cart-line-shell";

/**
 * A line on the cart page (specs/006-shopping-cart contracts/ui-cart.md "CartLine"): the photo and
 * prices are rendered here on the server; the name and forms live in `CartLineShell`. The photo link
 * is hidden from assistive tech and the tab order because the name links to the same page.
 */
export function CartLine({ line }: { line: CartLineView }) {
  return (
    <CartLineShell
      slug={line.slug}
      name={line.name}
      quantity={line.quantity}
      availability={line.availability}
      unitPrice={<Price amountMinor={line.unitPriceMinor} />}
      lineTotal={<Price amountMinor={line.lineTotalMinor} />}
      photo={
        <Link
          href={`/products/${line.slug}`}
          tabIndex={-1}
          aria-hidden="true"
          className="block w-20 shrink-0 self-start sm:w-24"
        >
          <div className="relative aspect-[4/5] overflow-hidden rounded-sm bg-muted">
            {line.mainImage ? (
              <Image src={line.mainImage.path} alt={line.mainImage.alt} fill sizes="96px" className="object-cover" />
            ) : null}
          </div>
        </Link>
      }
    />
  );
}

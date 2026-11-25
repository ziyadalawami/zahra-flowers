import Image from "next/image";
import { Price } from "@/components/catalog/price";
import { RatingSummary } from "@/components/reviews/rating-summary";
import { StockBadge } from "@/components/catalog/stock-badge";
import { Card } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { WishlistItemView } from "@/lib/catalog/localize";
import { MoveToCartForm, RemoveFromWishlistForm } from "./wishlist-item-actions";
import { WishlistItemRow } from "./wishlist-item-row";

/**
 * One saved product on the wishlist page (specs/016-wishlist FR-011, FR-012, FR-014, FR-015,
 * contracts/ui-wishlist.md "WishlistItem"): photo and name linking to the product, the current
 * price, an "Out of stock" label when sold out, then "Move to cart" and "Remove".
 */
export function WishlistItem({ item }: { item: WishlistItemView }) {
  return (
    <WishlistItemRow productSlug={item.slug}>
      <Card className="h-full flex-row gap-4 rounded-md p-4 shadow-none! sm:py-4">
        <Link
          href={`/products/${item.slug}`}
          tabIndex={-1}
          aria-hidden="true"
          className="relative aspect-[4/5] w-24 shrink-0 self-start overflow-hidden rounded-sm bg-muted sm:w-32"
        >
          {item.mainImage ? (
            <Image src={item.mainImage.path} alt={""} fill sizes="(min-width: 640px) 128px, 96px" className="object-cover" />
          ) : null}
        </Link>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-col gap-1 text-start">
            <h2 className="text-xl leading-snug break-words text-foreground">
              <Link
                href={`/products/${item.slug}`}
                data-slot="wishlist-item-link"
                className="rounded-sm transition-colors duration-150 hover:text-primary"
              >
                {item.name}
              </Link>
            </h2>
            <RatingSummary rating={item.rating} variant="card" />
            <Price amountMinor={item.priceMinor} className="text-base text-muted-foreground" />
            {item.inStock ? null : <StockBadge className="self-start" />}
          </div>
          <div className="mt-auto flex flex-wrap items-center gap-2">
            <MoveToCartForm productSlug={item.slug} productName={item.name} available={item.inStock} />
            <RemoveFromWishlistForm productSlug={item.slug} productName={item.name} />
          </div>
        </div>
      </Card>
    </WishlistItemRow>
  );
}

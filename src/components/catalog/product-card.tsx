import Image from "next/image";
import { ViewTransition } from "react";
import { AddToCartForm } from "@/components/cart/add-to-cart-form";
import { Price } from "@/components/catalog/price";
import { RatingSummary } from "@/components/reviews/rating-summary";
import { CardStockBadge, StockSuffix } from "@/components/catalog/stock-badge";
import { WishlistHeartForm } from "@/components/wishlist/wishlist-heart-form";
import { Link } from "@/i18n/navigation";
import type { ProductCardView } from "@/lib/catalog/localize";
import { PRODUCT_MORPH_SHARE, PRODUCT_MORPH_TYPES, productMorphName } from "@/lib/catalog/product-morph";

type ProductCardProps = {
  product: ProductCardView;
  /** Load the main photo right away (the first cards on a page). */
  eager?: boolean;
};

/** How wide a card is at each breakpoint: 2 columns, then 3, then 4. */
const CARD_SIZES = "(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw";

/**
 * A product in the shop grid (specs/004-product-catalog contracts/ui-catalog.md): photo, name and
 * price in one link, then an "Add to cart" button (specs/006-shopping-cart research R11). A button
 * cannot sit inside a link, so the link no longer wraps the whole card.
 *
 * The hover photo (chosen by staff, specs/010-product-extras FR-022; for the samples the view from
 * above) opens over the main photo on hover and on keyboard focus like a bloom, with CSS only
 * (research R9; the motion is in globals.css). It is `display: none` unless the device can
 * hover, so touch devices never download it and a tap goes straight to the product (FR-012).
 *
 * The wishlist heart (specs/016-wishlist FR-001, research R4) sits in the photo's top-end corner,
 * outside the link (a button can't sit inside one), opposite the stock badge at the start.
 *
 * Opening the product carries the photo onto the product page (`product-morph.ts`).
 */
export function ProductCard({ product, eager = false }: ProductCardProps) {
  return (
    <article data-slot="product-card" data-product-slug={product.slug} className="relative flex h-full flex-col gap-3">
    <Link
      href={`/products/${product.slug}`}
      data-slot="product-card-link"
      transitionTypes={PRODUCT_MORPH_TYPES}
      className="group flex flex-col gap-3 rounded-xl"
    >
      <ViewTransition name={productMorphName(product.slug)} share={PRODUCT_MORPH_SHARE} default="none">
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-muted">
        <Image
          src={product.mainImage.path}
          alt={product.mainImage.alt}
          fill
          sizes={CARD_SIZES}
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : undefined}
          data-slot="product-card-main-photo"
          className="object-cover photo-steady"
        />
        {product.hoverImage ? (
          <Image
            src={product.hoverImage.path}
            // Decorative here: the main photo already names the product.
            alt={""}
            aria-hidden="true"
            data-slot="product-card-hover-photo"
            fill
            sizes={CARD_SIZES}
            loading="lazy"
            // Its motion (a slow bloom from the centre) lives in globals.css.
            className="hidden object-cover photo-steady [@media(hover:hover)]:block"
          />
        ) : null}
        {/* specs/011-product-inventory FR-007: the label stays visible; the link text says it too. */}
        {product.inStock ? null : <CardStockBadge />}
      </div>
      </ViewTransition>
      <div className="flex flex-col gap-1 px-1 pb-1 text-start">
        <h2 className="text-xl leading-snug break-words text-foreground transition-colors duration-300 group-hover:text-primary sm:text-2xl">
          {product.name}
          {product.inStock ? null : <StockSuffix />}
        </h2>
        {/* specs/017-product-reviews FR-019: nothing without published reviews. */}
        <RatingSummary rating={product.rating} variant="card" />
        <Price amountMinor={product.priceMinor} className="text-base text-muted-foreground" />
      </div>
    </Link>
    <WishlistHeartForm variant="card" productSlug={product.slug} productName={product.name} />
    <AddToCartForm
      variant="card"
      productSlug={product.slug}
      productName={product.name}
      available={product.inStock}
      className="mt-auto"
    />
    </article>
  );
}

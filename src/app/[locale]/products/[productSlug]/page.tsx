import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { AddToCartForm } from "@/components/cart/add-to-cart-form";
import { StockBadge } from "@/components/catalog/stock-badge";
import { FlowerInfo } from "@/components/catalog/flower-info";
import { Price } from "@/components/catalog/price";
import { ProductGallery } from "@/components/catalog/product-gallery";
import { ProductReviews } from "@/components/reviews/product-reviews";
import { RatingSummary } from "@/components/reviews/rating-summary";
import { WishlistHeartForm } from "@/components/wishlist/wishlist-heart-form";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeProductDetail, summarize } from "@/lib/catalog/localize";
import { getProductBySlug, getProductSlugs } from "@/lib/catalog/queries";
import { isValidSlug } from "@/lib/catalog/slug";
import { env } from "@/lib/env";
import { buildPageMetadata } from "@/lib/page-metadata";
import { buildProductJsonLd, serializeJsonLd } from "@/lib/reviews/review-json-ld";
import { getPublishedReviews } from "@/lib/reviews/review-queries";

type PageProps = { params: Promise<{ locale: string; productSlug: string }> };

// Prerendered per product and refreshed every five minutes; a product added after the build
// is rendered on its first visit (004 research R6).
export const revalidate = 300;

export async function generateStaticParams() {
  const slugs = await getProductSlugs();
  return slugs.map((productSlug) => ({ productSlug }));
}

/** The product for this address in the page's language, or a 404 (FR-020). */
async function loadProduct(params: PageProps["params"]) {
  const locale = await resolveLocale(params);
  const { productSlug } = await params;
  if (!isValidSlug(productSlug)) {
    notFound();
  }
  const row = await getProductBySlug(productSlug);
  if (!row) {
    notFound();
  }
  return { locale, product: localizeProductDetail(row, locale) };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { product } = await loadProduct(params);
  const [mainImage] = product.images;
  return buildPageMetadata({
    title: product.name,
    description: summarize(product.description),
    href: `/products/${product.slug}`,
    image: mainImage,
  });
}

/**
 * Product detail (specs/004-product-catalog US2 and US3, contracts/ui-catalog.md). The gallery
 * keeps its own column; the flower info and then the reviews (specs/017-product-reviews US3) are
 * the full-width sections below.
 */
export default async function ProductPage({ params }: PageProps) {
  const { locale, product } = await loadProduct(params);
  const t = await getTranslations("product");
  // Published reviews are part of the prerendered page (specs/017-product-reviews research R4);
  // only the review prompt is read per visitor, in the browser.
  const { reviews, total } = await getPublishedReviews(product.id);
  const productUrl = new URL(`/${locale}/products/${product.slug}`, env.BETTER_AUTH_URL).toString();
  const jsonLd = buildProductJsonLd({
    name: product.name,
    slug: product.slug,
    description: product.description.join(" "),
    priceMinor: product.priceMinor,
    inStock: product.inStock,
    url: productUrl,
    imageUrls: product.images.map((image) => new URL(image.path, env.BETTER_AUTH_URL).toString()),
    currency: env.STORE_CURRENCY,
    summary: product.rating,
    reviews: reviews.map((review) => ({
      rating: review.rating,
      body: review.body,
      displayName: review.displayName,
      publishedAt: review.date,
    })),
  });

  return (
    <article className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <Link
        href={`/shop/${product.category.slug}`}
        data-slot="product-category-link"
        className="label-caps inline-flex min-h-11 items-center gap-2 rounded-sm text-muted-foreground transition-colors duration-150 hover:text-primary"
      >
        <ArrowLeftIcon aria-hidden="true" strokeWidth={1.25} className="size-5 rtl:-scale-x-100" />
        <span aria-hidden="true">{product.category.name}</span>
        <span className="sr-only">{t("backToCategory", { category: product.category.name })}</span>
      </Link>

      <div className="mt-4 grid gap-8 lg:grid-cols-2 lg:gap-14">
        <ProductGallery images={product.images} />

        <div className="flex min-w-0 flex-col gap-6 lg:pt-4">
          <div className="flex flex-col gap-3">
            <h1 className="text-4xl leading-tight break-words text-foreground sm:text-5xl">
              {product.name}
            </h1>
            <div className="flex flex-wrap items-center gap-3">
              <Price amountMinor={product.priceMinor} className="text-2xl text-foreground" />
              {product.inStock ? null : <StockBadge />}
            </div>
            <RatingSummary rating={product.rating} variant="page" />
          </div>
          {/* The heart sits beside "Add to cart" and wraps below on narrow screens
              (specs/016-wishlist FR-001, research R4). */}
          <div className="flex flex-wrap items-end gap-3">
            <AddToCartForm
              variant="page"
              productSlug={product.slug}
              productName={product.name}
              available={product.inStock}
            />
            <WishlistHeartForm variant="page" productSlug={product.slug} productName={product.name} />
          </div>
          <section aria-labelledby="product-description-heading" className="border-t border-border pt-6">
            <h2 id="product-description-heading" className="label-caps text-muted-foreground">
              {t("descriptionHeading")}
            </h2>
            <div className="mt-3 flex flex-col gap-4 text-lg leading-relaxed text-foreground">
              {product.description.map((paragraph) => (
                <p key={paragraph} className="break-words">
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        </div>
      </div>

      <FlowerInfo info={product.flowerInfo} className="mt-14 sm:mt-20" />
      <ProductReviews
        productSlug={product.slug}
        rating={product.rating}
        reviews={reviews}
        total={total}
        className="mt-14 sm:mt-20"
      />
      {/* schema.org data built from the same views (FR-032a); `<` is escaped by serializeJsonLd. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
    </article>
  );
}

import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ListingPagination } from "@/components/catalog/listing-pagination";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { RatingSummary } from "@/components/reviews/rating-summary";
import { ReviewCard } from "@/components/reviews/review-card";
import { Link, redirect } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeProductDetail } from "@/lib/catalog/localize";
import { parseListingPage } from "@/lib/catalog/pagination";
import { getProductBySlug } from "@/lib/catalog/queries";
import { EMPTY_QUERY } from "@/lib/catalog/shop-query";
import { isValidSlug } from "@/lib/catalog/slug";
import { buildPageMetadata } from "@/lib/page-metadata";
import { getReviewPage } from "@/lib/reviews/review-queries";

type PageProps = {
  params: Promise<{ locale: string; productSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Reads `page`, so it is rendered per request; the reviews themselves come from a cache tagged
// `catalog` (specs/017-product-reviews research R4). No loading.tsx (004 research R15).
export const dynamic = "force-dynamic";

async function loadProduct(params: PageProps["params"]) {
  const locale = await resolveLocale(params);
  const { productSlug } = await params;
  if (!isValidSlug(productSlug)) notFound();
  const row = await getProductBySlug(productSlug);
  if (!row) notFound();
  return { locale, product: localizeProductDetail(row, locale) };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale, product } = await loadProduct(params);
  const t = await getTranslations({ locale, namespace: "reviews.meta" });
  return buildPageMetadata({
    title: t("allTitle", { product: product.name }),
    description: t("allDescription", { product: product.name }),
    href: `/products/${product.slug}/reviews`,
    noIndexFollow: true,
    canonical: { locale, href: `/products/${product.slug}` },
  });
}

/** Every published review of a product, ten a page (specs/017-product-reviews FR-023). */
export default async function ProductReviewsPage({ params, searchParams }: PageProps) {
  const { locale, product } = await loadProduct(params);
  const requested = parseListingPage(await searchParams);
  const { reviews, window } = await getReviewPage(product.id, requested);
  if (window.total === 0) {
    redirect({ href: `/products/${product.slug}#reviews`, locale });
  }
  if (window.outOfRange) {
    redirect({ href: { pathname: `/products/${product.slug}/reviews`, query: { page: String(window.page) } }, locale });
  }
  const t = await getTranslations({ locale, namespace: "reviews.section" });

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <Link
        href={`/products/${product.slug}`}
        className="label-text relative inline-flex min-h-11 w-fit items-center gap-2 rounded-sm text-muted-foreground transition-colors duration-150 hover:text-primary"
      >
        <ArrowLeftIcon aria-hidden="true" strokeWidth={1.25} className="size-5 rtl:-scale-x-100" />
        {t("backToProduct", { product: product.name })}
        <PendingLinkIndicator />
      </Link>
      <div className="flex flex-col gap-3">
        <h1 className="text-4xl leading-tight break-words text-foreground sm:text-5xl">
          {t("allHeading", { product: product.name })}
        </h1>
        <RatingSummary rating={product.rating} variant="page" href="#results" />
      </div>
      <div id="results" data-slot="reviews-list" className="flex scroll-mt-24 flex-col gap-6">
        {reviews.map((review) => (
          <ReviewCard key={review.id} review={review} headingLevel="h3" />
        ))}
      </div>
      <ListingPagination basePath={`/products/${product.slug}/reviews`} query={EMPTY_QUERY} window={window} />
    </div>
  );
}

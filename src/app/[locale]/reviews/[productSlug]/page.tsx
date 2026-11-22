import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { DeleteReviewForm } from "@/components/reviews/delete-review-form";
import { ReviewForm } from "@/components/reviews/review-form";
import { ReviewStatusBadge } from "@/components/reviews/review-status-badge";
import { Link } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeProductName } from "@/lib/cart/localize-cart";
import { localizeReviewProduct } from "@/lib/catalog/localize";
import { getProductBySlug } from "@/lib/catalog/queries";
import { isValidSlug } from "@/lib/catalog/slug";
import { requireCustomer } from "@/lib/checkout/access";
import { buildPageMetadata } from "@/lib/page-metadata";
import { toOwnReviewView } from "@/lib/reviews/localize-review";
import { rejectReasonKey } from "@/lib/reviews/review-status";
import { readReviewContext } from "@/lib/reviews/review-store";

type PageProps = { params: Promise<{ locale: string; productSlug: string }> };

// One customer's review of one product: read on every request, never indexed
// (specs/017-product-reviews contracts/routes.md). No loading.tsx (007 research R11).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const { productSlug } = await params;
  const t = await getTranslations({ locale, namespace: "reviews.meta" });
  const product = isValidSlug(productSlug) ? await getProductBySlug(productSlug) : null;
  return buildPageMetadata({
    title: product ? t("writeTitle", { product: localizeProductName(product, locale) }) : t("mineTitle"),
    description: t("writeDescription"),
    href: `/reviews/${productSlug}`,
    noIndex: true,
  });
}

/** Writing or editing a review (specs/017-product-reviews US1, US4, research R7). */
export default async function WriteReviewPage({ params }: PageProps) {
  const locale = await resolveLocale(params);
  const { productSlug } = await params;
  if (!isValidSlug(productSlug)) notFound();
  const session = await requireCustomer(locale, `/reviews/${productSlug}`, "reviews");
  const context = await readReviewContext(session.user.id, productSlug);
  if (!context) notFound();

  const t = await getTranslations({ locale, namespace: "reviews" });
  const product = localizeReviewProduct(context.product, locale);
  const review = context.review ? toOwnReviewView(context.review) : null;
  const productLink = (
    <Link
      href={`/products/${product.slug}`}
      className="relative w-fit text-primary underline underline-offset-4 hover:text-foreground"
    >
      {t("form.backToProduct", { product: product.name })}
      <PendingLinkIndicator />
    </Link>
  );

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex items-center gap-4">
        {product.image ? (
          <Image
            src={product.image.path}
            alt={product.image.alt}
            width={80}
            height={100}
            className="h-25 w-20 shrink-0 rounded-sm border border-border object-cover"
          />
        ) : null}
        <h1 className="text-3xl leading-tight text-foreground sm:text-4xl">
          {context.state === "ineligible"
            ? t("form.ineligibleTitle")
            : review
              ? t("form.editTitle", { product: product.name })
              : t("form.title", { product: product.name })}
        </h1>
      </div>

      {context.state === "ineligible" ? (
        <div className="flex flex-col gap-4">
          <p className="text-foreground">{t("form.ineligibleBody", { product: product.name })}</p>
          {productLink}
        </div>
      ) : (
        <>
          {review ? (
            <div data-slot="review-current-status" className="flex flex-col gap-2">
              <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                {t("form.statusLabel")} <ReviewStatusBadge status={review.status} />
              </p>
              {review.status === "REJECTED" && review.rejectReason ? (
                <p className="text-sm text-foreground">
                  {t("reason.label", { reason: t(`reason.${rejectReasonKey(review.rejectReason)}`) })}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-muted-foreground">{t("form.intro")}</p>
          )}
          <ReviewForm
            productSlug={product.slug}
            displayName={review?.displayName ?? ""}
            existing={
              review
                ? { rating: review.rating, body: review.body, submittedAt: review.submittedAt, photos: review.photos }
                : null
            }
          />
          {review ? <DeleteReviewForm reviewId={review.id} /> : null}
          {productLink}
        </>
      )}
    </div>
  );
}

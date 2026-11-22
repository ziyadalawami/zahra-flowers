import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { AccountStatus } from "@/components/account/account-form-parts";
import { MyReviewsList } from "@/components/reviews/my-reviews-list";
import { ReadyToReviewList } from "@/components/reviews/ready-to-review-list";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeProductName } from "@/lib/cart/localize-cart";
import { localizeReviewProduct } from "@/lib/catalog/localize";
import { getProductBySlug } from "@/lib/catalog/queries";
import { requireCustomer } from "@/lib/checkout/access";
import { buildPageMetadata } from "@/lib/page-metadata";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import { toOwnReviewView } from "@/lib/reviews/localize-review";
import { reviewProductSlugSchema } from "@/lib/reviews/review-schemas";
import { readMyReviews, readReadyToReview } from "@/lib/reviews/review-store";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// One customer's reviews: read on every request, never cached or indexed
// (specs/017-product-reviews contracts/routes.md). No loading.tsx (007 research R11).
export const dynamic = "force-dynamic";

const noticeSchema = z.enum(["submitted", "deleted", "missing"]).optional().catch(undefined);

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "reviews.meta" });
  return buildPageMetadata({ title: t("mineTitle"), description: t("mineDescription"), href: "/reviews", noIndex: true });
}

/** "My reviews" (specs/017-product-reviews FR-025, US1, US4). */
export default async function MyReviewsPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const session = await requireCustomer(locale, "/reviews", "reviews");
  // The page reads the customer's orders: cancel lapsed card orders first (015 research R9).
  await sweepOverduePayments("render");
  const t = await getTranslations({ locale, namespace: "reviews.mine" });

  const [rows, ready] = await Promise.all([readMyReviews(session.user.id), readReadyToReview(session.user.id)]);
  const items = rows.map((row) => ({ review: toOwnReviewView(row), product: localizeReviewProduct(row.product, locale) }));
  const readyProducts = ready.map((product) => localizeReviewProduct(product, locale));

  const query = await searchParams;
  const notice = noticeSchema.parse(query.notice);
  let noticeText: string | null = null;
  if (notice === "submitted") {
    const slug = reviewProductSlugSchema.safeParse(query.product);
    const product = slug.success ? await getProductBySlug(slug.data) : null;
    noticeText = product
      ? t("notice.submitted", { product: localizeProductName(product, locale) })
      : t("notice.submittedGeneric");
  } else if (notice) {
    noticeText = t(`notice.${notice}`);
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl leading-tight text-foreground sm:text-5xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("description")}</p>
      </div>
      {noticeText ? <AccountStatus focusKey={notice}>{noticeText}</AccountStatus> : null}

      <section aria-labelledby="ready-heading" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="ready-heading" className="text-2xl text-foreground">
            {t("readyHeading")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("readyIntro")}</p>
        </div>
        <ReadyToReviewList products={readyProducts} />
      </section>

      <section aria-labelledby="mine-heading" className="flex flex-col gap-4">
        <h2 id="mine-heading" className="text-2xl text-foreground">
          {t("heading")}
        </h2>
        <MyReviewsList items={items} />
      </section>
    </div>
  );
}

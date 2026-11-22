import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WishlistEmpty } from "@/components/wishlist/wishlist-empty";
import { WishlistItem } from "@/components/wishlist/wishlist-item";
import { WishlistPageNotice } from "@/components/wishlist/wishlist-page-notice";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeProductName } from "@/lib/cart/localize-cart";
import { localizeWishlistItem } from "@/lib/catalog/localize";
import { getProductBySlug } from "@/lib/catalog/queries";
import { requireCustomer } from "@/lib/checkout/access";
import { buildPageMetadata } from "@/lib/page-metadata";
import { sweepOverduePayments } from "@/lib/payments/payment-expiry";
import { wishlistPageNoticeSchema } from "@/lib/wishlist/page-notice";
import { pendingWishlistProductSchema } from "@/lib/wishlist/schemas";
import { readWishlist } from "@/lib/wishlist/wishlist-store";

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// One customer's saved products: read on every request, never cached or indexed
// (specs/016-wishlist contracts/routes.md, FR-018). No loading.tsx: links show
// PendingLinkIndicator (007 research R11).
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "wishlist.meta" });
  return buildPageMetadata({ title: t("title"), description: t("description"), href: "/wishlist", noIndex: true });
}

/** "My wishlist" (specs/016-wishlist US3, FR-009–FR-017, research R6). */
export default async function WishlistPage({ params, searchParams }: PageProps) {
  const locale = await resolveLocale(params);
  const session = await requireCustomer(locale, "/wishlist", "wishlist");
  // The page shows stock: release lapsed card-order holds first (specs/015-card-payments research R9).
  await sweepOverduePayments("render");
  const t = await getTranslations({ locale, namespace: "wishlist" });
  const items = (await readWishlist(session.user.id)).map((row) => localizeWishlistItem(row.product, locale));

  // A plain form post's result (FR-016): `?notice=` and the product it was about.
  const query = await searchParams;
  const notice = wishlistPageNoticeSchema.parse(query.notice);
  const noticeSlug = notice ? pendingWishlistProductSchema.parse(query.product) : undefined;
  const noticeProduct = noticeSlug ? await getProductBySlug(noticeSlug) : null;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl leading-tight text-foreground sm:text-5xl">{t("title")}</h1>
        <p data-slot="wishlist-count" className="text-muted-foreground">
          {t("count", { count: items.length })}
        </p>
      </div>
      {notice ? (
        <WishlistPageNotice
          notice={notice}
          productName={noticeProduct ? localizeProductName(noticeProduct, locale) : null}
        />
      ) : null}
      {items.length === 0 ? (
        <WishlistEmpty />
      ) : (
        <ul aria-label={t("listLabel")} data-slot="wishlist-list" className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <WishlistItem key={item.slug} item={item} />
          ))}
        </ul>
      )}
    </div>
  );
}

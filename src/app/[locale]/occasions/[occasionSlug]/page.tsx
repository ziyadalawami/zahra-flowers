import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { CategoryNav } from "@/components/catalog/category-nav";
import { ListingPagination } from "@/components/catalog/listing-pagination";
import { ListingSort } from "@/components/catalog/listing-sort";
import { ListingSummary } from "@/components/catalog/listing-summary";
import { ProductGrid } from "@/components/catalog/product-grid";
import { ShopResultsShell } from "@/components/catalog/shop-results-shell";
import { OccasionHeader } from "@/components/occasions/occasion-header";
import { OCCASION_PHOTO_ALT_KEYS, OCCASION_PHOTOS } from "@/components/occasions/occasion-photos";
import { Button } from "@/components/ui/button";
import { getOtherLocale } from "@/i18n/locale-config";
import { Link, redirect } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeOccasion } from "@/lib/catalog/localize";
import { isOccasionSlug } from "@/lib/catalog/occasions";
import { getShopOccasions } from "@/lib/catalog/queries";
import { parseListingPage } from "@/lib/catalog/pagination";
import { listingRedirectQuery, loadListing } from "@/lib/catalog/shop-page";
import { EMPTY_QUERY, isIndexableView, parseShopQuery, toQueryString } from "@/lib/catalog/shop-query";
import { isValidSlug } from "@/lib/catalog/slug";
import { buildPageMetadata } from "@/lib/page-metadata";

type PageProps = {
  params: Promise<{ locale: string; occasionSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// Rendered per request, like `/shop`, because the sort and the page come from the address and
// must work without JavaScript; the products come from the shop's cached catalog read
// (specs/010-product-extras research R10). No `loading.tsx`: it would turn 404s into 200s and
// hide the content until JavaScript runs (004 R15).

/** The occasion for this address in the page's language, or a 404 (005 FR-008). */
async function loadOccasion(params: PageProps["params"]) {
  const locale = await resolveLocale(params);
  const { occasionSlug } = await params;
  if (!isValidSlug(occasionSlug)) {
    notFound();
  }
  const rows = await getShopOccasions();
  const row = rows.find((occasion) => occasion.slug === occasionSlug);
  if (!row) {
    notFound();
  }
  return {
    locale,
    occasion: localizeOccasion(row, locale),
    // The twin word: the occasion's name in the other language, as on category pages.
    twin: localizeOccasion(row, getOtherLocale(locale)).name,
    occasions: rows.map((occasion) => localizeOccasion(occasion, locale)),
  };
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { locale, occasion } = await loadOccasion(params);
  const t = await getTranslations({ locale, namespace: "occasions" });
  const href = `/occasions/${occasion.slug}`;
  // Filter values are ignored here, but an address carrying them is still not a separate page
  // (specs/010-product-extras FR-014, research R13).
  const address = await searchParams;
  const indexable = isIndexableView(parseShopQuery(address), parseListingPage(address));
  return buildPageMetadata({
    title: occasion.name,
    description: t("pageDescription", { occasion: occasion.name }),
    href,
    // Link previews show the occasion's own studio photo.
    ...(isOccasionSlug(occasion.slug)
      ? {
          image: {
            path: OCCASION_PHOTOS[occasion.slug].src,
            alt: t(`photoAlt.${OCCASION_PHOTO_ALT_KEYS[occasion.slug]}`),
          },
        }
      : {}),
    ...(indexable ? {} : { noIndexFollow: true, canonical: { locale, href } }),
  });
}

/**
 * One occasion (specs/005-shop-discovery US1, FR-006): the shared page opening with its name and
 * description, then, like the shop, the occasions as tabs, the sort and the products that suit it
 * (redesign 2026-11-25).
 */
export default async function OccasionPage({ params, searchParams }: PageProps) {
  const { locale, occasion, occasions, twin } = await loadOccasion(params);
  const t = await getTranslations({ locale, namespace: "occasions" });
  const listing = await loadListing(locale, { kind: "occasion", occasionSlug: occasion.slug }, await searchParams);
  const { products, window, query } = listing;
  const basePath = `/occasions/${occasion.slug}`;
  if (window.outOfRange) {
    redirect({ href: { pathname: basePath, query: listingRedirectQuery(listing) }, locale });
  }

  return (
    <>
      <OccasionHeader occasion={occasion} twin={twin} />
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24">
        <ShopResultsShell>
          <div id="results" tabIndex={-1} className="flex scroll-mt-24 flex-col gap-8 outline-none">
            {/* The occasions as tabs, like the shop's categories; switching keeps the sort. */}
            <div className="flex flex-col gap-5">
              <CategoryNav
                label={t("listLabel")}
                categories={occasions}
                basePath="/occasions"
                currentSlug={occasion.slug}
                preserveQuery={toQueryString({ ...EMPTY_QUERY, sort: query.sort })}
              />
              {/* The same quiet ruled line as the shop's toolbar (brand round 2026-11-27), then the
                count when there is more than one page. */}
              {window.total > 0 ? (
                <>
                  <div data-slot="occasion-toolbar" className="flex items-center justify-end border-y border-border">
                    <ListingSort query={query} basePath={basePath} idPrefix="occasion" />
                  </div>
                  <div className="empty:hidden">
                    <ListingSummary window={window} active={false} />
                  </div>
                </>
              ) : null}
            </div>
            {window.total > 0 ? (
              <>
                <ProductGrid products={products} />
                <ListingPagination basePath={basePath} query={query} window={window} />
              </>
            ) : (
              <div
                data-slot="occasion-empty"
                className="mx-auto flex max-w-xl flex-col items-center gap-6 py-10 text-center"
              >
                <p className="text-lg leading-relaxed text-muted-foreground">{t("empty")}</p>
                <Button asChild variant="outline">
                  <Link href="/shop">{t("backToShop")}</Link>
                </Button>
              </div>
            )}
          </div>
        </ShopResultsShell>
      </div>
    </>
  );
}

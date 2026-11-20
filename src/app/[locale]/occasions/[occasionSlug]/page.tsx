import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ListingPagination } from "@/components/catalog/listing-pagination";
import { ListingResultsBar } from "@/components/catalog/listing-results-bar";
import { ListingSort } from "@/components/catalog/listing-sort";
import { ListingSummary } from "@/components/catalog/listing-summary";
import { ProductGrid } from "@/components/catalog/product-grid";
import { ShopResultsShell } from "@/components/catalog/shop-results-shell";
import { OccasionHeader } from "@/components/occasions/occasion-header";
import { Button } from "@/components/ui/button";
import { Link, redirect } from "@/i18n/navigation";
import { resolveLocale } from "@/i18n/resolve-locale";
import { localizeOccasion } from "@/lib/catalog/localize";
import { getShopOccasions } from "@/lib/catalog/queries";
import { parseListingPage } from "@/lib/catalog/pagination";
import { listingRedirectQuery, loadListing } from "@/lib/catalog/shop-page";
import { isIndexableView, parseShopQuery } from "@/lib/catalog/shop-query";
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
  const row = (await getShopOccasions()).find((occasion) => occasion.slug === occasionSlug);
  if (!row) {
    notFound();
  }
  return { locale, occasion: localizeOccasion(row, locale) };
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
    ...(indexable ? {} : { noIndexFollow: true, canonical: { locale, href } }),
  });
}

/**
 * One occasion: its own studio photo beside its name and description, then the products that
 * suit it (specs/005-shop-discovery US1, FR-006).
 */
export default async function OccasionPage({ params, searchParams }: PageProps) {
  const { locale, occasion } = await loadOccasion(params);
  const t = await getTranslations({ locale, namespace: "occasions" });
  const listing = await loadListing(locale, { kind: "occasion", occasionSlug: occasion.slug }, await searchParams);
  const { products, window, query } = listing;
  const basePath = `/occasions/${occasion.slug}`;
  if (window.outOfRange) {
    redirect({ href: { pathname: basePath, query: listingRedirectQuery(listing) }, locale });
  }

  return (
    <>
      <OccasionHeader occasion={occasion} />
      <div className="mx-auto w-full max-w-6xl px-4 pb-16 sm:px-6 sm:pb-20">
        {window.total > 0 ? (
          <ShopResultsShell>
            <div id="results" tabIndex={-1} className="flex scroll-mt-24 flex-col gap-8 outline-none">
              <ListingResultsBar
                summary={<ListingSummary window={window} active={false} />}
                sort={<ListingSort query={query} basePath={basePath} idPrefix="occasion" />}
              />
              <ProductGrid products={products} />
              <ListingPagination basePath={basePath} query={query} window={window} />
            </div>
          </ShopResultsShell>
        ) : (
          <div
            data-slot="occasion-empty"
            className="mx-auto flex max-w-xl flex-col items-center gap-6 py-6 text-center"
          >
            <p className="text-lg leading-relaxed text-muted-foreground">{t("empty")}</p>
            <Button asChild variant="outline">
              <Link href="/shop">{t("backToShop")}</Link>
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

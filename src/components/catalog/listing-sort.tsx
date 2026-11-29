"use client";

import { ChevronDownIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSyncExternalStore, useTransition, type ChangeEvent } from "react";
import { useShopTransition } from "@/components/catalog/shop-results-shell";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getPathname, useRouter } from "@/i18n/navigation";
import { toQueryString, toSearchParams, type ShopQuery } from "@/lib/catalog/shop-query";
import { isShopSort, SHOP_SORTS, type ShopSort } from "@/lib/catalog/shop-sort";

type ListingSortProps = {
  query: ShopQuery;
  /** The listing path without the locale: `/shop`, `/shop/{category}` or `/occasions/{slug}`. */
  basePath: string;
  /** Prefix for element ids, unique per rendered control. */
  idPrefix: string;
};

/** Message keys are camelCase; the address uses the short values (research R6). */
const OPTION_KEYS: Record<ShopSort, "recommended" | "priceAsc" | "priceDesc" | "newest" | "popular"> = {
  recommended: "recommended",
  "price-asc": "priceAsc",
  "price-desc": "priceDesc",
  newest: "newest",
  popular: "popular",
};

const subscribeNothing = () => () => {};

/**
 * "Sort by" for the listing pages (specs/010-product-extras US1, FR-001 to FR-007, research R12).
 * A real GET form with a native select and the current search and filters as hidden fields, so
 * it works before JavaScript loads (the "Sort" button submits it). After hydration a change
 * navigates at once inside the shared shop transition, and the button is hidden. Changing the
 * sort leaves out the page number, so the list starts at page 1 (FR-011).
 */
export function ListingSort({ query, basePath, idPrefix }: ListingSortProps) {
  const t = useTranslations("listing.sort");
  const locale = useLocale();
  const router = useRouter();
  const shared = useShopTransition();
  const [, startLocalTransition] = useTransition();
  const startTransition = shared?.startShopTransition ?? startLocalTransition;
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const selectId = `${idPrefix}-sort`;

  // Every current value except the sort, which the select itself sends.
  const hidden = [...toSearchParams(query).entries()].filter(([key]) => key !== "sort");

  function handleChange(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    if (!hydrated || !isShopSort(value)) return;
    startTransition(() => {
      router.push(`${basePath}${toQueryString({ ...query, sort: value })}`, { scroll: false });
    });
  }

  return (
    <form
      action={getPathname({ locale, href: basePath })}
      method="get"
      data-slot="listing-sort"
      className="flex flex-wrap items-center gap-x-3 gap-y-2"
    >
      {hidden.map(([key, value], index) => (
        <input key={`${key}-${index}`} type="hidden" name={key} value={value} />
      ))}
      {/* The visible word is dropped for a cleaner bar (redesign 2026-11-25); the select keeps
          "Sort by" as its name for screen readers. */}
      <Label htmlFor={selectId} className="sr-only">
        {t("label")}
      </Label>
      <div className="relative">
        <select
          key={toQueryString(query)}
          id={selectId}
          name="sort"
          defaultValue={query.sort}
          onChange={handleChange}
          // Quiet words like the header links (brand round 2026-11-27); the box fits the chosen
          // option where the browser supports it, so the chevron sits right after the word.
          className="min-h-11 cursor-pointer appearance-none rounded-md bg-transparent ps-0 pe-6 font-display text-[0.95rem] font-light pointer-coarse:text-base text-muted-foreground transition-colors duration-150 [field-sizing:content] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
        >
          {SHOP_SORTS.map((sort) => (
            <option key={sort} value={sort}>
              {t(`options.${OPTION_KEYS[sort]}`)}
            </option>
          ))}
        </select>
        <ChevronDownIcon
          aria-hidden="true"
          strokeWidth={1.25}
          className="pointer-events-none absolute end-0 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </div>
      <Button type="submit" variant="outline" className={hydrated ? "hidden" : undefined}>
        {t("apply")}
      </Button>
    </form>
  );
}

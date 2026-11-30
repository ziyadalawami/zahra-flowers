"use client";

import { SlidersHorizontalIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore, useTransition } from "react";
import { ShopFilters, type FilterOccasion } from "@/components/catalog/shop-filters";
import { useShopTransition } from "@/components/catalog/shop-results-shell";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useRouter } from "@/i18n/navigation";
import {
  countActive,
  filterFacets,
  toQueryString,
  type ProductFacets,
  type ShopQuery,
} from "@/lib/catalog/shop-query";
import { cn } from "@/lib/utils";

type MobileFiltersProps = {
  query: ShopQuery;
  /** Every product of the page's category, unfiltered, for the live count. */
  facets: readonly ProductFacets[];
  occasions: readonly FilterOccasion[];
  currency: string;
  basePath: string;
  className?: string;
};

const FORM_ID = "mobile-filters-form";
const TRIGGER_CLASSES =
  // Quiet words in the heading font, like the header links (brand round 2026-11-27).
  "inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md font-display text-[0.95rem] font-light text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none [&::-webkit-details-marker]:hidden";

const subscribeNothing = () => () => {};

function TriggerContent({ label, count }: { label: string; count: number }) {
  return (
    <>
      <SlidersHorizontalIcon aria-hidden="true" strokeWidth={1.25} className="size-5" />
      <span>{label}</span>
      {count > 0 ? (
        <span
          data-slot="filters-count"
          className="inline-flex min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs leading-6 text-primary-foreground tabular-nums"
        >
          {count}
        </span>
      ) : null}
    </>
  );
}

/**
 * Filters on phones (specs/005-shop-discovery FR-026, FR-027, research R7). Before JavaScript
 * runs, the "Filters" button is a native disclosure that shows the form inline with "Apply".
 * Afterwards it opens a sheet: choices there don't touch the page behind it, the footer button
 * shows how many products would match, and pressing it applies them. Closing any other way
 * throws the choices away.
 */
export function MobileFilters({ query, facets, occasions, currency, basePath, className }: MobileFiltersProps) {
  const t = useTranslations("filters");
  const router = useRouter();
  const shared = useShopTransition();
  const [, startLocalTransition] = useTransition();
  const startTransition = shared?.startShopTransition ?? startLocalTransition;
  const hydrated = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ShopQuery>(query);
  const activeCount = countActive(query);
  const label = t("open");

  if (!hydrated) {
    return (
      <details data-slot="mobile-filters" className={cn("soft-details group", className)}>
        <summary className={TRIGGER_CLASSES}>
          <TriggerContent label={label} count={activeCount} />
        </summary>
        <div className="soft-details-body mt-4 rounded-sm border border-border bg-card p-4">
          <ShopFilters
            query={query}
            occasions={occasions}
            currency={currency}
            basePath={basePath}
            mode="instant"
            idPrefix="mobile-inline"
          />
        </div>
      </details>
    );
  }

  const matchCount = filterFacets(facets, draft, currency).length;

  function handleOpenChange(next: boolean) {
    // Opening starts from what the page shows; closing without applying discards the draft.
    setDraft(query);
    setOpen(next);
  }

  function apply(next: ShopQuery) {
    setOpen(false);
    startTransition(() => {
      router.push(`${basePath}${toQueryString(next)}`, { scroll: false });
    });
  }

  return (
    <div data-slot="mobile-filters" className={className}>
      <Sheet open={open} onOpenChange={handleOpenChange}>
        <SheetTrigger className={TRIGGER_CLASSES}>
          <TriggerContent label={label} count={activeCount} />
        </SheetTrigger>
        <SheetContent closeLabel={t("close")} aria-describedby={undefined}>
          <SheetHeader>
            <SheetTitle>{t("title")}</SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto px-5 py-5">
            <ShopFilters
              query={query}
              occasions={occasions}
              currency={currency}
              basePath={basePath}
              mode="draft"
              idPrefix="mobile-sheet"
              formId={FORM_ID}
              onDraftChange={setDraft}
              onApply={apply}
            />
          </div>
          <SheetFooter>
            <Button type="submit" form={FORM_ID} data-slot="filters-show" className="w-full">
              {t("showCount", { count: matchCount })}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}

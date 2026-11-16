import { XIcon } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { formatStorePrice } from "@/components/catalog/price";
import { ColorSwatch } from "@/components/catalog/color-swatch";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { ColorKey } from "@/lib/catalog/colors";
import type { OccasionView } from "@/lib/catalog/localize";
import {
  isActive,
  toQueryString,
  withoutColor,
  withoutOccasion,
  withoutPrice,
  withoutSearch,
  type ShopQuery,
} from "@/lib/catalog/shop-query";
import { majorToMinor } from "@/lib/money";

type ActiveFiltersProps = {
  query: ShopQuery;
  /** `/shop` or `/shop/{category}`: where "Clear all" leads. */
  basePath: string;
  resultCount: number;
  occasions: readonly OccasionView[];
  currency: string;
};

type Chip = { key: string; label: string; href: string; color?: ColorKey };

const CHIP_CLASSES =
  "relative inline-flex min-h-11 items-center gap-2 rounded-sm border border-border bg-card ps-3 pe-2 text-sm text-foreground transition-colors duration-150 hover:border-primary hover:text-primary";

/**
 * What the shop is showing (specs/005-shop-discovery FR-014, FR-024): the number of matching
 * products, a removable chip for each active choice, and "Clear all". Every chip is a link to
 * the same page without that value, so it works without JavaScript.
 */
export async function ActiveFilters({ query, basePath, resultCount, occasions, currency }: ActiveFiltersProps) {
  if (!isActive(query)) {
    return null;
  }
  const t = await getTranslations("filters");
  const tSearch = await getTranslations("search");
  const tColors = await getTranslations("catalog.colors");
  const format = await getFormatter();
  const hrefFor = (next: ShopQuery) => `${basePath}${toQueryString(next)}`;
  const price = (major: number) => formatStorePrice(format, majorToMinor(major, currency), currency);

  const chips: Chip[] = [];
  if (query.qDisplay) {
    chips.push({ key: "q", label: tSearch("chip", { query: query.qDisplay }), href: hrefFor(withoutSearch(query)) });
  }
  for (const slug of query.occasions) {
    const name = occasions.find((occasion) => occasion.slug === slug)?.name ?? slug;
    chips.push({ key: `occasion-${slug}`, label: name, href: hrefFor(withoutOccasion(query, slug)) });
  }
  for (const color of query.colors) {
    chips.push({ key: `color-${color}`, label: tColors(color), href: hrefFor(withoutColor(query, color)), color });
  }
  if (query.minMajor !== null || query.maxMajor !== null) {
    const label =
      query.minMajor !== null && query.maxMajor !== null
        ? t("priceBetween", { min: price(query.minMajor), max: price(query.maxMajor) })
        : query.minMajor !== null
          ? t("priceFrom", { min: price(query.minMajor) })
          : t("priceUpTo", { max: price(query.maxMajor ?? 0) });
    chips.push({ key: "price", label, href: hrefFor(withoutPrice(query)) });
  }

  return (
    <div data-slot="active-filters" className="flex flex-col gap-3">
      <p aria-live="polite" className="text-base text-muted-foreground" data-slot="result-count">
        {t("resultCount", { count: resultCount })}
      </p>
      <ul className="flex flex-wrap items-center gap-2">
        {chips.map((chip) => (
          <li key={chip.key}>
            <Link href={chip.href} aria-label={t("remove", { label: chip.label })} className={CHIP_CLASSES}>
              {chip.color ? <ColorSwatch color={chip.color} /> : null}
              <span className="max-w-56 truncate">{chip.label}</span>
              <XIcon aria-hidden="true" strokeWidth={1.25} className="size-4" />
              <PendingLinkIndicator className="text-primary" />
            </Link>
          </li>
        ))}
        <li>
          <Link
            href={basePath}
            data-slot="filters-clear"
            className="label-caps relative inline-flex min-h-11 items-center rounded-sm px-3 text-primary underline-offset-4 hover:underline"
          >
            {t("clearAll")}
            <PendingLinkIndicator />
          </Link>
        </li>
      </ul>
    </div>
  );
}

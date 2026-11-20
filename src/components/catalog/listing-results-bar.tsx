import type { ReactNode } from "react";

type ListingResultsBarProps = {
  /** The result count or range (`ListingSummary`). */
  summary: ReactNode;
  /** The sort control, when the page offers one. */
  sort?: ReactNode;
};

/**
 * The row above a product grid (specs/010-product-extras contracts/ui-product-extras.md): the
 * summary at the start and the sort at the end. On phones the sort comes first and the summary
 * wraps under it.
 */
export function ListingResultsBar({ summary, sort }: ListingResultsBarProps) {
  return (
    <div
      data-slot="listing-results-bar"
      className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
    >
      <div className="min-w-0">{summary}</div>
      {sort ? <div className="shrink-0">{sort}</div> : null}
    </div>
  );
}

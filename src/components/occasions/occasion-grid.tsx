import type { OccasionView } from "@/lib/catalog/localize";
import { OccasionTile } from "./occasion-tile";

type OccasionGridProps = {
  occasions: readonly OccasionView[];
  /** Translated name of the list, for assistive tech. */
  label: string;
  /** Each occasion's product count, worded, by slug. */
  countLabels: ReadonlyMap<string, string>;
};

/**
 * The eight occasions on the overview page, spaced like the product grid: two columns on phones,
 * four from `lg`, every row level.
 */
export function OccasionGrid({ occasions, label, countLabels }: OccasionGridProps) {
  return (
    <ul
      data-slot="occasion-grid"
      aria-label={label}
      className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 sm:gap-y-12 lg:grid-cols-4"
    >
      {occasions.map((occasion) => (
        <li key={occasion.slug} className="min-w-0">
          <OccasionTile
            occasion={occasion}
            countLabel={countLabels.get(occasion.slug) ?? ""}
            sizes="(min-width: 1024px) 18rem, 50vw"
          />
        </li>
      ))}
    </ul>
  );
}

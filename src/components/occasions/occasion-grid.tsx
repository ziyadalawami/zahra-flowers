import type { OccasionView } from "@/lib/catalog/localize";
import { OccasionTile } from "./occasion-tile";

type OccasionGridProps = {
  occasions: readonly OccasionView[];
  /** Translated name of the list, for assistive tech. */
  label: string;
  headingLevel?: 2 | 3;
};

/** The eight occasion tiles: two columns on phones, four from `lg` (contracts/ui-discovery.md). */
export function OccasionGrid({ occasions, label, headingLevel = 2 }: OccasionGridProps) {
  return (
    <ul
      data-slot="occasion-grid"
      aria-label={label}
      className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4"
    >
      {occasions.map((occasion) => (
        <li key={occasion.slug} className="min-w-0">
          <OccasionTile occasion={occasion} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}

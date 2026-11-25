import type { OccasionView } from "@/lib/catalog/localize";
import { OccasionTile } from "./occasion-tile";

type OccasionGridProps = {
  occasions: readonly OccasionView[];
  /** Translated name of the list, for assistive tech. */
  label: string;
  headingLevel?: 2 | 3;
};

/**
 * The eight occasion photos on the overview page: two columns on phones, four from `lg`, every
 * row level (redesign 2026-11-25: the staggered columns left ragged gaps).
 */
export function OccasionGrid({ occasions, label, headingLevel = 2 }: OccasionGridProps) {
  return (
    <ul
      data-slot="occasion-grid"
      aria-label={label}
      className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-14"
    >
      {occasions.map((occasion) => (
        <li key={occasion.slug} className="min-w-0">
          <OccasionTile
            occasion={occasion}
            headingLevel={headingLevel}
            sizes="(min-width: 1024px) 25vw, 50vw"
            showDescription
          />
        </li>
      ))}
    </ul>
  );
}

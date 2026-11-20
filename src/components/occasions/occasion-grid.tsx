import type { OccasionView } from "@/lib/catalog/localize";
import { OccasionTile } from "./occasion-tile";

type OccasionGridProps = {
  occasions: readonly OccasionView[];
  /** Translated name of the list, for assistive tech. */
  label: string;
  headingLevel?: 2 | 3;
};

/**
 * The eight occasion photos on the overview page: two columns on phones, four from `lg`. Every
 * other column sits lower, so the grid reads like a gallery wall rather than a table.
 */
export function OccasionGrid({ occasions, label, headingLevel = 2 }: OccasionGridProps) {
  return (
    <ul
      data-slot="occasion-grid"
      aria-label={label}
      className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-14"
    >
      {occasions.map((occasion) => (
        <li key={occasion.slug} className="min-w-0 even:translate-y-8 lg:even:translate-y-14">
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

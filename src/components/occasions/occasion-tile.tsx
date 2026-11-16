import { OccasionIllustration } from "@/components/decor/occasions/occasion-illustration";
import { Link } from "@/i18n/navigation";
import type { OccasionView } from "@/lib/catalog/localize";

type OccasionTileProps = {
  occasion: OccasionView;
  /** Heading level of the name: 2 on the overview, 3 inside a home page section. */
  headingLevel?: 2 | 3;
};

/**
 * One occasion as a card linking to its page (specs/005-shop-discovery FR-005, FR-032,
 * contracts/ui-discovery.md). The illustration is decorative; the name is the link's
 * accessible name.
 */
export function OccasionTile({ occasion, headingLevel = 2 }: OccasionTileProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <Link
      href={`/occasions/${occasion.slug}`}
      data-slot="occasion-tile"
      className="group flex h-full flex-col items-center gap-3 rounded-sm border border-border/70 bg-card px-3 pt-4 pb-5 text-center transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-sm focus-visible:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:focus-visible:translate-y-0"
    >
      <span className="block w-full max-w-40 rounded-sm bg-secondary/40 px-2 py-2 transition-colors duration-200 group-hover:bg-secondary/60">
        <OccasionIllustration slug={occasion.slug} />
      </span>
      <Heading className="text-xl leading-snug text-foreground break-words transition-colors duration-150 group-hover:text-primary sm:text-2xl">
        {occasion.name}
      </Heading>
    </Link>
  );
}

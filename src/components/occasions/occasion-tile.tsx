import Image from "next/image";
import { Link } from "@/i18n/navigation";
import type { OccasionView } from "@/lib/catalog/localize";
import { cn } from "@/lib/utils";
import { OccasionBadge } from "./occasion-badge";
import { OCCASION_PHOTOS } from "./occasion-photos";

type OccasionTileProps = {
  occasion: OccasionView;
  /** Heading level of the name: 2 on the overview, 3 inside a home page section. */
  headingLevel?: 2 | 3;
  /** Its place in the list ("01"), shown beside the name in the home gallery. */
  number?: string;
  /** Show the one-line description under the name. */
  showDescription?: boolean;
  /** `sizes` for the photo, which depends on the layout around the tile. */
  sizes: string;
  className?: string;
};

/**
 * One occasion as its own studio photo with the name below, linking to its page
 * (specs/005-shop-discovery FR-005, FR-032; constitution VII as amended 2026-11-18). The photo
 * is decorative; the name is the link's accessible name. It slowly zooms on hover or focus.
 */
export function OccasionTile({
  occasion,
  headingLevel = 2,
  number,
  showDescription = false,
  sizes,
  className,
}: OccasionTileProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <Link
      href={`/occasions/${occasion.slug}`}
      data-slot="occasion-tile"
      className={cn("group flex h-full flex-col rounded-2xl", className)}
    >
      <span className="relative block aspect-[4/5] overflow-hidden rounded-2xl bg-muted">
        <Image
          src={OCCASION_PHOTOS[occasion.slug]}
          alt={""}
          fill
          sizes={sizes}
          placeholder={"blur"}
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] group-focus-visible:scale-[1.04]"
        />
        <OccasionBadge slug={occasion.slug} className="absolute start-3 bottom-3" />
      </span>
      <span className={cn("mt-4 flex items-baseline gap-3", !number && "justify-center")}>
        {number ? (
          <span aria-hidden="true" className="font-display text-lg text-primary italic tabular-nums">
            {number}
          </span>
        ) : null}
        <Heading className="text-2xl leading-snug break-words text-foreground transition-colors duration-150 group-hover:text-primary">
          {occasion.name}
        </Heading>
      </span>
      {showDescription ? (
        <span className={cn("mt-1.5 block text-base leading-relaxed text-muted-foreground", !number && "text-center")}>
          {occasion.description}
        </span>
      ) : null}
    </Link>
  );
}

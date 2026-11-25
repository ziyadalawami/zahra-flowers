import Image from "next/image";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { OccasionView } from "@/lib/catalog/localize";
import { OCCASION_PHOTOS } from "./occasion-photos";

type OccasionTileProps = {
  occasion: OccasionView;
  /** `sizes` for the photo, which depends on the layout around the tile. */
  sizes: string;
};

/**
 * One occasion on the overview: its studio photo with the name and description below, linking
 * to its page (specs/005-shop-discovery FR-005; constitution VII as amended 2026-11-18). Drawn
 * like a product card (redesign 2026-11-25, consistency pass): the same frame and radius,
 * start-aligned text, the photo zooming slightly on hover or focus. The photo is decorative; the
 * name is the link's accessible name.
 */
export function OccasionTile({ occasion, sizes }: OccasionTileProps) {
  return (
    <Link
      href={`/occasions/${occasion.slug}`}
      data-slot="occasion-tile"
      className="group relative flex h-full flex-col gap-3 rounded-xl"
    >
      <span className="relative block aspect-[4/5] overflow-hidden rounded-xl bg-muted">
        <Image
          src={OCCASION_PHOTOS[occasion.slug]}
          alt={""}
          fill
          sizes={sizes}
          placeholder={"blur"}
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] group-focus-visible:scale-[1.03] motion-reduce:transition-none"
        />
      </span>
      <span className="flex flex-col gap-1.5">
        <h2 className="text-xl leading-snug break-words text-foreground transition-colors duration-150 group-hover:text-primary sm:text-2xl">
          {occasion.name}
        </h2>
        <span className="text-base leading-relaxed text-muted-foreground">{occasion.description}</span>
      </span>
      <PendingLinkIndicator />
    </Link>
  );
}

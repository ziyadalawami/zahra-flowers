import Image from "next/image";
import { ArrowRightIcon } from "lucide-react";
import { PendingLinkIndicator } from "@/components/layout/pending-link-indicator";
import { Link } from "@/i18n/navigation";
import type { OccasionView } from "@/lib/catalog/localize";
import { OCCASION_PHOTOS } from "./occasion-photos";

type OccasionTileProps = {
  occasion: OccasionView;
  /** How many products it has, already worded ("6 products"). */
  countLabel: string;
  /** `sizes` for the photo, which depends on the layout around the tile. */
  sizes: string;
};

/**
 * One occasion on the overview: its studio photo with the name and description below, linking
 * to its page (specs/005-shop-discovery FR-005; constitution VII as amended 2026-11-18). Drawn
 * like a product card (redesign 2026-11-25, consistency pass): the same frame and radius,
 * start-aligned text, the photo zooming slightly on hover or focus. Under the description, the
 * number of products and an arrow, whose underline draws in and arrow steps on hover. The photo
 * is decorative.
 */
export function OccasionTile({ occasion, countLabel, sizes }: OccasionTileProps) {
  return (
    <Link
      href={`/occasions/${occasion.slug}`}
      data-slot="occasion-tile"
      className="group relative flex h-full flex-col gap-3 rounded-xl"
    >
      <span className="relative block isolate aspect-[4/5] overflow-hidden rounded-xl bg-muted">
        <Image
          src={OCCASION_PHOTOS[occasion.slug]}
          alt={""}
          fill
          sizes={sizes}
          placeholder={"blur"}
          className="object-cover transition-transform duration-700 ease-(--ease-photo) group-hover:scale-[1.03] group-focus-visible:scale-[1.03] motion-reduce:duration-0 pointer-fine:will-change-transform"
        />
      </span>
      <span className="flex flex-col gap-1.5">
        <h2 className="text-xl leading-snug break-words text-foreground transition-colors duration-150 group-hover:text-primary sm:text-2xl">
          {occasion.name}
        </h2>
        <span className="text-base leading-relaxed text-muted-foreground">{occasion.description}</span>
      </span>
      <span className="label-text mt-auto inline-flex w-fit items-center gap-2 pt-1 text-primary">
        <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-200 group-hover:bg-[length:100%_1px] group-focus-visible:bg-[length:100%_1px] rtl:bg-right-bottom">
          {countLabel}
        </span>
        <ArrowRightIcon
          aria-hidden="true"
          strokeWidth={1.25}
          className="size-4 transition-transform duration-200 group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1"
        />
      </span>
      <PendingLinkIndicator />
    </Link>
  );
}

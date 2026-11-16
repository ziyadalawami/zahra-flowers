import type { OccasionSlug } from "@/lib/catalog/occasions";
import { OCCASION_ILLUSTRATIONS } from "./index";

type OccasionIllustrationProps = { slug: OccasionSlug; className?: string };

/** The illustration for one occasion (decorative; specs/005-shop-discovery FR-003). */
export function OccasionIllustration({ slug, className }: OccasionIllustrationProps) {
  const Illustration = OCCASION_ILLUSTRATIONS[slug];
  return <Illustration className={className} />;
}

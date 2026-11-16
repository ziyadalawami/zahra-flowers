/**
 * The eight occasions allowed by constitution Principle VII, in their fixed display order
 * (specs/005-shop-discovery FR-001). The database holds their names and descriptions in both
 * languages; this list is the set of valid slugs, used to validate the address, the seed data
 * and the illustration registry.
 */
export const OCCASION_SLUGS = [
  "anniversary",
  "graduation",
  "new-baby",
  "get-well-soon",
  "thank-you",
  "congratulations",
  "sympathy",
  "just-because",
] as const;

export type OccasionSlug = (typeof OCCASION_SLUGS)[number];

const OCCASION_SLUG_SET: ReadonlySet<string> = new Set(OCCASION_SLUGS);

export function isOccasionSlug(value: string): value is OccasionSlug {
  return OCCASION_SLUG_SET.has(value);
}

/** Sorts and de-duplicates occasion slugs into display order. */
export function orderOccasions(slugs: Iterable<OccasionSlug>): OccasionSlug[] {
  const wanted = new Set(slugs);
  return OCCASION_SLUGS.filter((slug) => wanted.has(slug));
}

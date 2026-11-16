/** Lowercase Latin kebab-case, the only shape a category or product slug can have. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SLUG_MAX_LENGTH = 80;

/**
 * Checks a `[categorySlug]` or `[productSlug]` route segment before it reaches the database
 * (constitution Principle II; specs/004-product-catalog contracts/routes.md).
 */
export function isValidSlug(value: string): boolean {
  return value.length <= SLUG_MAX_LENGTH && SLUG_PATTERN.test(value);
}

/*
 * The header cart badge (specs/006-shopping-cart FR-021). Kept apart from cart-rules.ts, which
 * imports zod: the header is on every page, and importing from cart-rules put zod (about 29 KB)
 * in every page's JavaScript (mobile-perf 2026-11-30). Import nothing heavy here.
 */

/** Above this the header badge shows "99+" (FR-021). */
export const BADGE_MAX = 99;

/**
 * The header badge text (FR-021): nothing for an empty cart, the count up to 99, then "99+".
 * `formatNumber` formats for the page's language.
 */
export function formatBadgeCount(total: number, formatNumber: (value: number) => string): string | null {
  if (total <= 0) {
    return null;
  }
  return total > BADGE_MAX ? `${formatNumber(BADGE_MAX)}+` : formatNumber(total);
}

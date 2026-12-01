/*
 * Field lengths and the code-point counter the checkout and address forms use in the browser.
 * Kept apart from checkout-schema.ts, which imports zod (mobile-perf 2026-11-30);
 * checkout-schema.ts re-exports them. Lengths are in Unicode code points, so an emoji or an Arabic letter counts once.
 */
export const RECIPIENT_NAME_MAX = 100;
export const ADDRESS_STREET_MAX = 200;
export const ADDRESS_AREA_MAX = 100;
export const ADDRESS_CITY_MAX = 100;
export const ADDRESS_NOTES_MAX = 300;
export const GIFT_MESSAGE_MAX = 250;

/** The number of Unicode code points: what the gift-message counter shows. */
export function countCodePoints(text: string): number {
  return [...text].length;
}

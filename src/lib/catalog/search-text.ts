/**
 * Normalizes text for name search (specs/005-shop-discovery FR-012, research R4). Applied to
 * both product names and the visitor's query, so they compare in the same form:
 *
 * 1. Unicode NFKC, then lowercase.
 * 2. Arabic short vowels and marks (U+064B–U+065F, U+0670) and tatweel (U+0640) removed.
 * 3. Alef forms (أ إ آ ٱ) → ا, ta marbuta ة → ه, alef maqsura ى → ي.
 * 4. Runs of whitespace collapsed to one space, then trimmed.
 *
 * Pure and dependency-free: it runs on the server and in the browser (the filter count).
 */
const ARABIC_MARKS = /[ً-ٰٟـ]/g;
const ALEF_FORMS = /[أإآٱ]/g;
const WHITESPACE = /\s+/g;

export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(ARABIC_MARKS, "")
    .replace(ALEF_FORMS, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(WHITESPACE, " ")
    .trim();
}

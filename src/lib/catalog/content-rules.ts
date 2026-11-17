import { normalizeSearchText } from "./search-text";

/**
 * Constitution Principle VII content rules (v1.3.0): no religious occasions and no birthdays in
 * any text the store shows, in either language (specs/005-shop-discovery SC-008, research R16).
 * Used by `content-rules.test.ts` for the seed data and messages, and by the admin panel's input
 * schemas for everything an admin types (specs/008-admin-panel FR-017). Pure.
 */

export const ENGLISH_FORBIDDEN = [
  "birthday",
  "birthdays",
  "christmas",
  "xmas",
  "easter",
  "halloween",
  "eid",
  "ramadan",
  "hanukkah",
  "diwali",
  "valentine",
  "valentines",
] as const;

// Whole phrases, compared after normalization. A bare "عيد" is deliberately absent: it occurs
// inside ordinary words such as "سعيد" (happy).
export const ARABIC_FORBIDDEN: readonly string[] = [
  "عيد الميلاد",
  "أعياد الميلاد",
  "ميلاد",
  "رمضان",
  "الفصح",
  "الكريسماس",
  "عيد الفطر",
  "عيد الأضحى",
  "هالوين",
  "عيد الحب",
].map(normalizeSearchText);

const ENGLISH_PATTERN = new RegExp(`\\b(${ENGLISH_FORBIDDEN.join("|")})\\b`, "i");

/** The first forbidden word or phrase in `text`, or null when it follows the rules. */
export function findReligiousTerm(text: string): string | null {
  const english = ENGLISH_PATTERN.exec(text);
  if (english) return english[0];
  const normalized = normalizeSearchText(text);
  return ARABIC_FORBIDDEN.find((phrase) => normalized.includes(phrase)) ?? null;
}

import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import { CATEGORY_SEEDS } from "../../prisma/seed-data/categories";
import { OCCASION_SEEDS } from "../../prisma/seed-data/occasions";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { normalizeSearchText } from "@/lib/catalog/search-text";

// Constitution Principle VII content rules (v1.3.0) as an automated guard:
// no religious occasions and no birthdays in any text the store shows, in either language
// (specs/005-shop-discovery SC-008, research R16).

const ENGLISH_FORBIDDEN = [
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
];

// Whole phrases, compared after normalization. A bare "عيد" is deliberately absent: it occurs
// inside ordinary words such as "سعيد" (happy).
const ARABIC_FORBIDDEN = [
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

function collectStrings(value: unknown, path: string, out: { path: string; text: string }[]) {
  if (typeof value === "string") {
    out.push({ path, text: value });
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => collectStrings(item, `${path}[${index}]`, out));
  } else if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      collectStrings(item, path ? `${path}.${key}` : key, out);
    }
  }
}

function findViolations(source: unknown, label: string): string[] {
  const strings: { path: string; text: string }[] = [];
  collectStrings(source, label, strings);
  const problems: string[] = [];
  for (const { path, text } of strings) {
    const english = ENGLISH_PATTERN.exec(text);
    if (english) {
      problems.push(`${path}: "${english[0]}"`);
    }
    const normalized = normalizeSearchText(text);
    for (const phrase of ARABIC_FORBIDDEN) {
      if (normalized.includes(phrase)) {
        problems.push(`${path}: "${phrase}"`);
      }
    }
  }
  return problems;
}

describe("content rules (constitution VII)", () => {
  it("message files mention no birthday or religious occasion", () => {
    expect(findViolations(en, "en")).toEqual([]);
    expect(findViolations(ar, "ar")).toEqual([]);
  });

  it("sample data mentions no birthday or religious occasion", () => {
    expect(findViolations(CATEGORY_SEEDS, "categories")).toEqual([]);
    expect(findViolations(OCCASION_SEEDS, "occasions")).toEqual([]);
    expect(findViolations(PRODUCT_SEEDS, "products")).toEqual([]);
  });

  it("catches the forbidden words and allows ordinary ones", () => {
    expect(findViolations({ a: "Made for birthdays." }, "x")).toHaveLength(1);
    expect(findViolations({ a: "تناسب أعياد الميلاد" }, "x")).not.toHaveLength(0);
    expect(findViolations({ a: "Happy Eid" }, "x")).toHaveLength(1);
    expect(findViolations({ a: "باقات لكل خبر سعيد" }, "x")).toEqual([]);
    expect(findViolations({ a: "Fresh and cheerful" }, "x")).toEqual([]);
  });
});

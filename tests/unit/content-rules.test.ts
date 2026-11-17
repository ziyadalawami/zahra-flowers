import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import { CATEGORY_SEEDS } from "../../prisma/seed-data/categories";
import { OCCASION_SEEDS } from "../../prisma/seed-data/occasions";
import { PRODUCT_SEEDS } from "../../prisma/seed-data/products";
import { findReligiousTerm } from "@/lib/catalog/content-rules";

// Constitution Principle VII content rules (v1.3.0) as an automated guard:
// no religious occasions and no birthdays in any text the store shows, in either language
// (specs/005-shop-discovery SC-008, research R16). The word lists live in
// src/lib/catalog/content-rules.ts, which the admin panel also uses (specs/008-admin-panel FR-017).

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
    const term = findReligiousTerm(text);
    if (term) problems.push(`${path}: "${term}"`);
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

  it("finds a single term directly", () => {
    expect(findReligiousTerm("Christmas roses")).toBe("Christmas");
    expect(findReligiousTerm("باقة رمضان")).not.toBeNull();
    expect(findReligiousTerm("A bright spring bouquet")).toBeNull();
    expect(findReligiousTerm("باقة ربيعية مشرقة")).toBeNull();
  });
});

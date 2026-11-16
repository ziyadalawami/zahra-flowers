import { describe, expect, it } from "vitest";
import { normalizeSearchText } from "@/lib/catalog/search-text";

// specs/005-shop-discovery FR-012, research R4.

describe("normalizeSearchText", () => {
  it("lowercases Latin text", () => {
    expect(normalizeSearchText("TULIP Carnival")).toBe("tulip carnival");
  });

  it("removes Arabic short vowels and marks", () => {
    expect(normalizeSearchText("تُولِيب")).toBe(normalizeSearchText("توليب"));
    expect(normalizeSearchText("وَرْدَةٌ")).toBe(normalizeSearchText("وردة"));
  });

  it("treats every alef form as plain alef", () => {
    for (const word of ["أزهار", "إزهار", "آزهار", "ٱزهار"]) {
      expect(normalizeSearchText(word)).toBe("ازهار");
    }
  });

  it("treats ta marbuta as ha and alef maqsura as ya", () => {
    expect(normalizeSearchText("وردة")).toBe(normalizeSearchText("ورده"));
    expect(normalizeSearchText("زهرى")).toBe(normalizeSearchText("زهري"));
  });

  it("removes tatweel", () => {
    expect(normalizeSearchText("ورـــد")).toBe("ورد");
  });

  it("collapses whitespace and trims", () => {
    expect(normalizeSearchText("  rose \t  garden\n")).toBe("rose garden");
  });

  it("leaves symbols as plain characters", () => {
    expect(normalizeSearchText("50% <b>_x")).toBe("50% <b>_x");
  });
});

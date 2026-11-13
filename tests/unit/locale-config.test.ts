import { describe, expect, it } from "vitest";
import {
  getDirection,
  getOtherLocale,
  LOCALE_COOKIE_MAX_AGE_SECONDS,
} from "@/i18n/locale-config";

describe("locale config", () => {
  it("maps each locale to its text direction", () => {
    expect(getDirection("en")).toBe("ltr");
    expect(getDirection("ar")).toBe("rtl");
  });

  it("returns the other locale for the language switch", () => {
    expect(getOtherLocale("en")).toBe("ar");
    expect(getOtherLocale("ar")).toBe("en");
  });

  it("remembers the language choice for one year", () => {
    expect(LOCALE_COOKIE_MAX_AGE_SECONDS).toBe(365 * 24 * 60 * 60);
  });
});

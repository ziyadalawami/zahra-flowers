import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";
import { lifespanMessage } from "@/lib/catalog/lifespan";
import { LIFESPAN_UNITS } from "@/lib/catalog/product-schema";

// specs/004-product-catalog research R14, FR-026.

describe("lifespanMessage", () => {
  it("uses the range message when the ends differ", () => {
    expect(lifespanMessage(5, 7, "DAY")).toEqual({
      key: "lifespan.range.day",
      values: { count: 7, min: "5", max: "7" },
    });
  });

  it("uses the single message when both ends are equal", () => {
    expect(lifespanMessage(2, 2, "WEEK")).toEqual({
      key: "lifespan.single.week",
      values: { count: 2, n: "2" },
    });
  });

  it("maps every unit to its own key", () => {
    const keys = LIFESPAN_UNITS.map((unit) => lifespanMessage(1, 1, unit).key);
    expect(keys).toEqual([
      "lifespan.single.day",
      "lifespan.single.week",
      "lifespan.single.month",
      "lifespan.single.year",
    ]);
  });

  it.each([
    [8, 7],
    [0, 3],
    [1.5, 2],
  ])("rejects %d to %d", (min, max) => {
    expect(() => lifespanMessage(min, max, "DAY")).toThrow(RangeError);
  });
});

describe("lifespan messages", () => {
  function render(messages: typeof en, locale: "en" | "ar", min: number, max: number) {
    const t = createTranslator({ locale, messages, namespace: "flowerInfo" });
    const message = lifespanMessage(min, max, "DAY");
    return message.key.startsWith("lifespan.single")
      ? t(message.key as "lifespan.single.day", message.values as { count: number; n: string })
      : t(message.key as "lifespan.range.day", message.values as { count: number; min: string; max: string });
  }

  it.each([
    [1, 1, "1 day"],
    [3, 3, "3 days"],
    [5, 7, "5–7 days"],
  ])("English: %d to %d reads %s", (min, max, text) => {
    expect(render(en, "en", min, max)).toBe(text);
  });

  it.each([
    [1, 1, "يوم واحد"],
    [2, 2, "يومان"],
    [5, 5, "5 أيام"],
    [14, 14, "14 يومًا"],
    [5, 7, "من 5 إلى 7 أيام"],
    [10, 14, "من 10 إلى 14 يومًا"],
  ])("Arabic: %d to %d reads %s", (min, max, text) => {
    expect(render(ar as typeof en, "ar", min, max)).toBe(text);
  });
});

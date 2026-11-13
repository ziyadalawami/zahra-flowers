import { describe, expect, it } from "vitest";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";

type MessageTree = { [key: string]: string | MessageTree };

function flatten(tree: MessageTree, prefix = ""): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") {
      result.set(path, value);
    } else {
      for (const [nestedPath, nestedValue] of flatten(value, path)) {
        result.set(nestedPath, nestedValue);
      }
    }
  }
  return result;
}

const MESSAGES: Record<string, Map<string, string>> = {
  en: flatten(en),
  ar: flatten(ar),
};

describe("translation files", () => {
  it("have identical key sets in every locale", () => {
    const enKeys = [...MESSAGES.en.keys()];
    const arKeys = [...MESSAGES.ar.keys()];
    const missingInAr = enKeys.filter((key) => !MESSAGES.ar.has(key));
    const missingInEn = arKeys.filter((key) => !MESSAGES.en.has(key));

    expect({ missingInAr, missingInEn }).toEqual({ missingInAr: [], missingInEn: [] });
  });

  it.each(Object.keys(MESSAGES))("has no empty values in %s", (locale) => {
    const empty = [...MESSAGES[locale].entries()]
      .filter(([, value]) => value.trim() === "")
      .map(([key]) => key);

    expect(empty).toEqual([]);
  });

  it("uses camelCase keys", () => {
    const badKeys = [...MESSAGES.en.keys()].filter((path) =>
      path.split(".").some((segment) => !/^[a-z][a-zA-Z0-9]*$/.test(segment)),
    );
    expect(badKeys).toEqual([]);
  });
});

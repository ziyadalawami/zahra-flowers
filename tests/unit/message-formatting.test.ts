import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import type { AppLocale } from "@/i18n/routing";
import { INTL_FORMATS } from "@/lib/locale-format";
import ar from "../../messages/ar.json";
import en from "../../messages/en.json";

// specs/019-admin-customers-formatting FR-014, FR-016, FR-021, research R7, R9, R10 (check 1).
//
// Numbers inside messages take the runtime's default digits unless they name the `latn` format:
// `#` and a bare `{x, number}` can't be pinned (intl-messageformat formats them with the locale
// alone). Rendering with `ar-u-nu-arab` makes any unpinned number show as Arabic-Indic digits,
// even on a runtime whose `ar` default is already Western.

type Messages = { [key: string]: string | Messages };

const FILES = { en: en as Messages, ar: ar as Messages };
const ARABIC_INDIC = /[٠-٩۰-۹]/;
const REQUIRED_CATEGORIES = {
  en: ["one", "other"],
  ar: ["zero", "one", "two", "few", "many", "other"],
} as const;

/** Every message as [dotted key, text]. */
function entries(messages: Messages, prefix = ""): [string, string][] {
  return Object.entries(messages).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [[path, value] as [string, string]] : entries(value, path);
  });
}

/** The index of the brace that closes the one at `open`. */
function closingBrace(text: string, open: number): number {
  let depth = 0;
  for (let index = open; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    if (text[index] === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  throw new Error(`Unbalanced braces in: ${text}`);
}

type PluralBlock = { argument: string; selectors: string[]; branches: string[] };

/** Every `{name, plural, …}` block with its selectors and branch texts (nested ones too). */
function pluralBlocks(text: string): PluralBlock[] {
  const blocks: PluralBlock[] = [];
  const pattern = /\{\s*(\w+)\s*,\s*plural\s*,/g;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    const end = closingBrace(text, match.index);
    const body = text.slice(match.index + match[0].length, end);
    const selectors: string[] = [];
    const branches: string[] = [];
    let index = 0;
    while (index < body.length) {
      const selector = /^\s*(=?\w+)\s*\{/.exec(body.slice(index));
      if (!selector) break;
      const open = index + selector[0].length - 1;
      const close = closingBrace(body, open);
      selectors.push(selector[1]);
      branches.push(body.slice(open + 1, close));
      index = close + 1;
    }
    blocks.push({ argument: match[1], selectors, branches });
  }
  return blocks;
}

/** Argument names used as numbers (plural or number) and every other argument and tag. */
function argumentsOf(text: string) {
  const numeric = new Set([...text.matchAll(/\{\s*(\w+)\s*,\s*(?:plural|number|selectordinal)\b/g)].map((match) => match[1]));
  const all = new Set([...text.matchAll(/\{\s*(\w+)\s*[,}]/g)].map((match) => match[1]));
  const tags = new Set([...text.matchAll(/<(\w+)>/g)].map((match) => match[1]));
  return { numeric, plain: [...all].filter((name) => !numeric.has(name)), tags: [...tags] };
}

describe.each(Object.entries(FILES))("messages/%s.json", (locale, messages) => {
  const all = entries(messages);

  it("never uses # in a plural branch", () => {
    const offenders = all.filter(([, text]) => pluralBlocks(text).some((block) => block.branches.some((branch) => branch.includes("#"))));
    expect(offenders.map(([key]) => key)).toEqual([]);
  });

  it("names the latn format on every number argument", () => {
    const offenders = all.filter(([, text]) =>
      [...text.matchAll(/\{\s*\w+\s*,\s*number\s*(?:,\s*([^}\s]+)\s*)?\}/g)].some((match) => match[1] !== "latn"),
    );
    expect(offenders.map(([key]) => key)).toEqual([]);
  });

  it("has no date or time arguments (dates are formatted by the helpers)", () => {
    const offenders = all.filter(([, text]) => /\{\s*\w+\s*,\s*(date|time)\b/.test(text));
    expect(offenders.map(([key]) => key)).toEqual([]);
  });

  it("gives every plural all of the language's categories", () => {
    const required = REQUIRED_CATEGORIES[locale as keyof typeof REQUIRED_CATEGORIES];
    const offenders = all.flatMap(([key, text]) =>
      pluralBlocks(text).flatMap((block) => {
        const has = (category: string) => block.selectors.includes(category) || (category === "zero" && block.selectors.includes("=0"));
        const missing = required.filter((category) => !has(category));
        return missing.length > 0 ? [`${key} (${block.argument}): missing ${missing.join(", ")}`] : [];
      }),
    );
    expect(offenders).toEqual([]);
  });

  it("renders every number with Western digits", () => {
    const t = createTranslator({
      // A BCP 47 tag asking for Arabic-Indic digits; not an app locale, but Intl accepts it.
      locale: `${locale}-u-nu-arab` as AppLocale,
      messages,
      formats: INTL_FORMATS,
      onError: (error) => {
        throw error;
      },
    });
    const offenders: string[] = [];
    for (const [key, text] of all) {
      const { numeric, plain, tags } = argumentsOf(text);
      if (numeric.size === 0) continue;
      for (const sample of [0, 1, 2, 3, 11, 100, 1234]) {
        const values: Record<string, string | number | ((chunks: string) => string)> = {};
        for (const name of numeric) values[name] = sample;
        for (const name of plain) values[name] = "x";
        for (const tag of tags) values[tag] = (chunks: string) => chunks;
        // `markup` accepts tags and plain values alike and returns a string.
        const output = t.markup(key as never, values as never);
        if (ARABIC_INDIC.test(output)) offenders.push(`${key} (${sample}): ${output}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

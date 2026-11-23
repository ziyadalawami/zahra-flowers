import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// specs/019-admin-customers-formatting FR-021, research R10 (check 3).

const SRC_DIR = join(import.meta.dirname, "..", "..", "src");
const SOURCE_FILE = /\.(ts|tsx)$/;

/**
 * Numbers and dates are formatted only through `src/lib/locale-format.ts` (and prices through
 * `formatStorePrice` in `money.ts`), so every value gets Western digits and the one style for its
 * kind. `format.list` / `Intl.ListFormat` stay allowed: they join words, not numbers.
 */
const DIRECT_FORMATTING =
  /\bformat\.(number|dateTime)\(|\.toLocale(Date|Time)?String\(|new Intl\.(NumberFormat|DateTimeFormat)\(/;

/** The formatting modules themselves, and non-display uses (store-date arithmetic, env checks). */
const ALLOWED = new Set(["lib/locale-format.ts", "lib/money.ts", "lib/checkout/delivery-date.ts", "lib/env.ts"]);

describe("formatting goes through locale-format.ts", () => {
  it("calls no formatter directly elsewhere in src/", () => {
    const files = readdirSync(SRC_DIR, { recursive: true, encoding: "utf8" })
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => SOURCE_FILE.test(file) && !ALLOWED.has(file));
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const lines = readFileSync(join(SRC_DIR, file), "utf8").split("\n");
      lines.forEach((line, index) => {
        const match = DIRECT_FORMATTING.exec(line);
        if (match) violations.push(`src/${file}:${index + 1} → "${match[0]}" (use a helper from src/lib/locale-format.ts)`);
      });
    }

    expect(violations).toEqual([]);
  }, 30_000);
});

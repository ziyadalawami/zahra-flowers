import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC_DIR = join(import.meta.dirname, "..", "..", "src");
const SOURCE_FILE = /\.(ts|tsx|css)$/;

/**
 * Physical-direction Tailwind utilities break the RTL layout (constitution
 * Principle I). Use logical ones instead: ms/me, ps/pe, start/end, text-start/end,
 * border-s/e, rounded-s/e.
 */
const PHYSICAL_DIRECTION =
  /(?<![\w-])(-?(ml|mr|pl|pr|left|right)-[\w[\]./]+|text-(left|right)|(border|rounded)-(l|r)(-|\b))/;

describe("RTL-safe styling", () => {
  it("uses no physical-direction utilities in src/", () => {
    const files = readdirSync(SRC_DIR, { recursive: true, encoding: "utf8" }).filter(
      (file) => SOURCE_FILE.test(file),
    );
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const lines = readFileSync(join(SRC_DIR, file), "utf8").split("\n");
      lines.forEach((line, index) => {
        const match = PHYSICAL_DIRECTION.exec(line);
        if (match) {
          violations.push(`src/${file}:${index + 1} → "${match[0]}"`);
        }
      });
    }

    expect(violations).toEqual([]);
    // Reads every file in src/: alongside the other test files' workers this can pass the
    // default 5 s, so it gets more time. The check itself is unchanged.
  }, 30_000);
});

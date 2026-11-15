import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COLOR_TOKENS, CONTRAST_PAIRS } from "@/lib/design-tokens";

const CSS = readFileSync(join(import.meta.dirname, "..", "..", "src", "app", "globals.css"), "utf8");

/** Hex values declared in the `:root { … }` block of globals.css. */
function readRootColors(): Map<string, string> {
  const root = /:root\s*\{([^}]*)\}/.exec(CSS)?.[1] ?? "";
  const colors = new Map<string, string>();
  for (const [, name, hex] of root.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    colors.set(name, hex.toLowerCase());
  }
  return colors;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const [light, dark] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe("theme tokens (specs/003-design-system FR-001, FR-002)", () => {
  const cssColors = readRootColors();

  it("design-tokens.ts matches globals.css", () => {
    for (const token of COLOR_TOKENS) {
      expect(cssColors.get(token.name), token.name).toBe(token.hex);
    }
  });

  it.each(CONTRAST_PAIRS)(
    "$foreground on $background meets $minRatio:1",
    ({ foreground, background, minRatio }) => {
      const fg = cssColors.get(foreground);
      const bg = cssColors.get(background);
      expect(fg, foreground).toBeDefined();
      expect(bg, background).toBeDefined();
      expect(contrastRatio(fg ?? "", bg ?? "")).toBeGreaterThanOrEqual(minRatio);
    },
  );

  it("the known black/white pair is 21:1 (sanity check of the formula)", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
  });
});

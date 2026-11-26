import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

// specs/020-roles-security-hardening FR-036, research R10.

const SRC_DIR = join(import.meta.dirname, "..", "..", "src");
const SOURCE_FILE = /\.(ts|tsx)$/;
const IMPORT = /import\s+(?:type\s+)?(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\})?\s*from\s*["']([^"']+)["']/g;
const BIND_CALL = /\b(\w+)\.bind\(/g;

/** The file an import path points to, or null for packages and missing files. */
function resolveImport(fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = join(SRC_DIR, specifier.slice(2));
  else if (specifier.startsWith(".")) base = resolve(dirname(fromFile), specifier);
  else return null;
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts")]) {
    if (SOURCE_FILE.test(candidate) && existsSync(candidate)) return candidate;
  }
  return null;
}

function isServerActionFile(file: string): boolean {
  return /^\s*["']use server["']/.test(readFileSync(file, "utf8"));
}

/** Local names in `source` that are imported from a `"use server"` file. */
function importedServerActions(file: string, source: string): Set<string> {
  const names = new Set<string>();
  for (const match of source.matchAll(IMPORT)) {
    const [, defaultName, named, specifier] = match;
    const target = resolveImport(file, specifier);
    if (!target || !isServerActionFile(target)) continue;
    if (defaultName) names.add(defaultName);
    for (const part of (named ?? "").split(",")) {
      const local = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (local) names.add(local);
    }
  }
  return names;
}

describe("Server Actions are never bound", () => {
  it("finds no .bind() on an imported Server Action in src/", () => {
    const files = readdirSync(SRC_DIR, { recursive: true, encoding: "utf8" })
      .filter((file) => SOURCE_FILE.test(file))
      .map((file) => join(SRC_DIR, file));

    const offenders: string[] = [];
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      if (!source.includes(".bind(")) continue;
      const actions = importedServerActions(file, source);
      // A bound action passed in as a prop or hook argument is caught where it's imported.
      source.split("\n").forEach((line, index) => {
        for (const [, receiver] of line.matchAll(BIND_CALL)) {
          if (actions.has(receiver) || receiver === "action") {
            offenders.push(`${file.slice(SRC_DIR.length + 1).replaceAll("\\", "/")}:${index + 1}`);
          }
        }
      });
    }

    expect(offenders, "Pass Server Actions straight to useActionState; send the locale as a hidden field").toEqual(
      [],
    );
  });
});

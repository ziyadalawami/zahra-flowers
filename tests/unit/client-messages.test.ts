import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ADMIN_CLIENT_NAMESPACES, CLIENT_NAMESPACES, pickMessages } from "@/i18n/client-messages";
import en from "../../messages/en.json";

/**
 * The browser only gets the message groups in `client-messages.ts`. This walks every client
 * component ("use client") and every file it imports, collects the groups their
 * `useTranslations` calls read, and checks each one is sent: the storefront list for the store,
 * plus `admin` for the admin panel.
 */

const SRC = resolve(__dirname, "../../src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

const FILES = sourceFiles(SRC);
const isClient = (path: string) => /^\s*["']use client["']/.test(readFileSync(path, "utf8"));

function resolveImport(from: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) base = join(SRC, specifier.slice(2));
  else if (specifier.startsWith(".")) base = resolve(dirname(from), specifier);
  else return null;
  for (const candidate of [`${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function reachable(roots: string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    const text = readFileSync(file, "utf8");
    for (const match of text.matchAll(/^\s*import\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']/gm)) {
      const target = resolveImport(file, match[1]);
      if (target) queue.push(target);
    }
  }
  return seen;
}

/** Top-level groups a file's `useTranslations` calls read (root calls: the keys passed to `t`). */
function namespacesIn(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const groups: string[] = [];
  for (const call of text.matchAll(/useTranslations\(([^)]*)\)/g)) {
    // String literals that name a message group (a condition such as `kind === "category"` doesn't).
    const literals = [...call[1].matchAll(/["'`]([\w.]+)["'`]/g)]
      .map((m) => m[1])
      .filter((namespace) => namespace.split(".")[0] in en);
    if (literals.length > 0) {
      groups.push(...literals.map((namespace) => namespace.split(".")[0]));
    } else {
      groups.push(...[...text.matchAll(/\bt\(\s*["'`]([\w]+)\./g)].map((m) => m[1]));
    }
  }
  return groups;
}

/**
 * Client files reached from these route files. A client component is only ever rendered inside
 * one of them, so each gets the provider of its route: the admin panel and the style guide (which
 * shows admin pieces) send the admin text too.
 */
function clientFilesUnder(routes: string[]): string[] {
  const clientRoots = [...reachable(routes)].filter(isClient);
  return [...reachable(clientRoots)];
}

const APP = join(SRC, "app");
const isAdminRoute = (path: string) => /^app[\\/]\[locale\][\\/](admin|style-guide)[\\/]/.test(relative(SRC, path));
const ROUTE_FILES = FILES.filter((file) => file.startsWith(APP));

function missing(files: string[], allowed: readonly string[]): string[] {
  const problems: string[] = [];
  for (const file of files) {
    for (const namespace of namespacesIn(file)) {
      if (!allowed.includes(namespace)) problems.push(`${relative(SRC, file)}: ${namespace}`);
    }
  }
  return problems;
}

describe("client messages", () => {
  const storeFiles = clientFilesUnder(ROUTE_FILES.filter((file) => !isAdminRoute(file)));
  const adminFiles = clientFilesUnder(ROUTE_FILES.filter(isAdminRoute));

  it("finds the client components", () => {
    expect(storeFiles.length).toBeGreaterThan(30);
    expect(adminFiles.length).toBeGreaterThan(20);
  });

  it("sends the store every group its client components use", () => {
    expect(missing(storeFiles, CLIENT_NAMESPACES)).toEqual([]);
  });

  it("sends the admin panel and the style guide every group their client components use", () => {
    expect(missing(adminFiles, ADMIN_CLIENT_NAMESPACES)).toEqual([]);
  });

  it("lists only groups that exist", () => {
    for (const namespace of ADMIN_CLIENT_NAMESPACES) expect(en).toHaveProperty(namespace);
  });

  it("keeps only the listed groups", () => {
    const picked = pickMessages({ nav: { home: "Home" }, emails: { x: "y" }, admin: { a: "b" } }, CLIENT_NAMESPACES);
    expect(picked).toEqual({ nav: { home: "Home" } });
  });
});

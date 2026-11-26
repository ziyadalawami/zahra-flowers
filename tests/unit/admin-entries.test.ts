import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// specs/020-roles-security-hardening FR-005–FR-008, SC-001, research R1,
// contracts/admin-entries.md. Hiding admin links is not access control: every admin page and
// every admin action must check the role on the server before it reads or changes anything. A new
// admin page or action fails here until it has the check and is added to the list below.

const ADMIN_DIR = join(import.meta.dirname, "..", "..", "src", "app", "[locale]", "admin");

/** Every admin page, relative to `src/app/[locale]/admin/`. */
const ADMIN_PAGES = [
  "page.tsx",
  "orders/page.tsx",
  "orders/[orderNumber]/page.tsx",
  "products/page.tsx",
  "products/new/page.tsx",
  "products/[productId]/page.tsx",
  "categories/page.tsx",
  "categories/[categoryId]/page.tsx",
  "occasions/page.tsx",
  "occasions/[occasionId]/page.tsx",
  "delivery/page.tsx",
  "reviews/page.tsx",
  "reviews/[id]/page.tsx",
  "coupons/page.tsx",
  "coupons/new/page.tsx",
  "coupons/[couponId]/page.tsx",
  "customers/page.tsx",
  "customers/[userId]/page.tsx",
];

/** Every admin Server Action, by file (relative to the admin folder) and export name. */
const ADMIN_ACTIONS: Record<string, string[]> = {
  "orders/actions.ts": ["changeOrderStatusAction", "markRefundedAction"],
  "products/actions.ts": ["uploadProductPhotoAction", "saveProductAction", "deleteProductAction"],
  "categories/actions.ts": ["saveCategoryAction"],
  "occasions/actions.ts": ["saveOccasionAction"],
  "delivery/actions.ts": ["saveDeliverySettingsAction"],
  "reviews/actions.ts": ["moderateReviewAction"],
  "coupons/actions.ts": ["saveCouponAction", "setCouponEnabledAction"],
};

/** Awaits a page may run before the role check: they only read the URL. */
const URL_ONLY_AWAIT = /^await (resolveLocale\(|params\b|searchParams\b|props\.(params|searchParams)\b)/;

function adminFiles(): string[] {
  return readdirSync(ADMIN_DIR, { recursive: true, encoding: "utf8" }).map((file) => file.replaceAll("\\", "/"));
}

function read(relative: string): string {
  return readFileSync(join(ADMIN_DIR, relative), "utf8");
}

/** The body of the function whose declaration starts at `start` (braces counted, strings ignored). */
function functionBody(source: string, start: number): string {
  const open = source.indexOf("{", source.indexOf(")", start));
  let depth = 0;
  for (let index = open; index < source.length; index += 1) {
    if (source[index] === "{") depth += 1;
    if (source[index] === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(open + 1, index);
    }
  }
  throw new Error("unbalanced braces");
}

/** The `await …` expressions in `body`, in order, as they start. */
function awaits(body: string): string[] {
  return [...body.matchAll(/await\s+[^;]*/g)].map((match) => match[0].replace(/\s+/g, " "));
}

function isServerActionFile(source: string): boolean {
  return /^\s*["']use server["']/.test(source);
}

describe("admin entry list (contracts/admin-entries.md)", () => {
  it("lists exactly the admin pages that exist", () => {
    const pages = adminFiles().filter((file) => file === "page.tsx" || file.endsWith("/page.tsx"));
    expect(pages.sort()).toEqual([...ADMIN_PAGES].sort());
  });

  it("lists exactly the admin Server Actions that exist", () => {
    const found: Record<string, string[]> = {};
    for (const file of adminFiles().filter((name) => /\.(ts|tsx)$/.test(name))) {
      const source = read(file);
      if (!isServerActionFile(source)) continue;
      found[file] = [...source.matchAll(/^export (?:async function|const) (\w+)/gm)].map((match) => match[1]).sort();
    }
    const expected = Object.fromEntries(Object.entries(ADMIN_ACTIONS).map(([file, names]) => [file, [...names].sort()]));
    expect(found).toEqual(expected);
  });

  it.each(ADMIN_PAGES)("%s checks the admin role before anything else", (file) => {
    const source = read(file);
    const start = source.search(/export default async function/);
    expect(start, "the page must be an async default export").toBeGreaterThanOrEqual(0);
    const steps = awaits(functionBody(source, start));
    const check = steps.findIndex((step) => step.startsWith("await requireAdmin("));
    expect(check, "the page must call requireAdmin").toBeGreaterThanOrEqual(0);
    expect(steps.slice(0, check).filter((step) => !URL_ONLY_AWAIT.test(step))).toEqual([]);
  });

  it.each(Object.entries(ADMIN_ACTIONS).flatMap(([file, names]) => names.map((name) => [file, name])))(
    "%s %s calls authorizeAdminAction first",
    (file, name) => {
      const source = read(file);
      const start = source.search(new RegExp(`export async function ${name}\\b`));
      expect(start).toBeGreaterThanOrEqual(0);
      const [first] = awaits(functionBody(source, start));
      expect(first ?? "", "the first await must be the admin check").toMatch(/^await authorizeAdminAction\(/);
    },
  );
});

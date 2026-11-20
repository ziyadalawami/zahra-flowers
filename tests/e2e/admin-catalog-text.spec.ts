import type { Page } from "@playwright/test";
import { signUpAdminAndLogIn } from "./helpers/admin";
import { expectNoSeriousA11yIssues } from "./helpers/axe";
import { waitForHydration } from "./helpers/checkout";
import { expect, sql, test } from "./helpers/users";

// specs/008-admin-panel US6 (FR-016, FR-017). Runs in the serial `catalog-mutating` project and
// restores the original text after each test.

test.describe.configure({ mode: "serial", timeout: 120_000 });

type CategoryText = { id: string; slug: string; name_en: string; name_ar: string };
type OccasionText = CategoryText & { description_en: string; description_ar: string };

let categories: CategoryText[] = [];
let occasions: OccasionText[] = [];

test.beforeAll(async () => {
  categories = await sql<CategoryText>("select id, slug, name_en, name_ar from categories order by position");
  occasions = await sql<OccasionText>(
    "select id, slug, name_en, name_ar, description_en, description_ar from occasions order by position",
  );
});

test.afterEach(async () => {
  for (const row of categories) {
    await sql("update categories set name_en = $2, name_ar = $3 where id = $1", [row.id, row.name_en, row.name_ar]);
  }
  for (const row of occasions) {
    await sql(
      "update occasions set name_en = $2, name_ar = $3, description_en = $4, description_ar = $5 where id = $1",
      [row.id, row.name_en, row.name_ar, row.description_en, row.description_ar],
    );
  }
});

function textForm(page: Page) {
  return page.locator('[data-slot="catalog-text-form"]');
}

test("the lists show every category and occasion in order with counts, and nothing can be added or moved (US6-1, US6-3)", async ({
  page,
}) => {
  await signUpAdminAndLogIn(page);
  for (const locale of ["en", "ar"] as const) {
    await page.goto(`/${locale}/admin/categories`);
    const rows = page.locator('[data-slot="admin-catalog-row"]');
    await expect(rows).toHaveCount(4);
    expect(await rows.evaluateAll((items) => items.map((item) => item.getAttribute("data-slug")))).toEqual(
      categories.map((row) => row.slug),
    );
    await expect(rows.first()).toContainText(categories[0].name_en);
    await expect(rows.first()).toContainText(categories[0].name_ar);
    await expect(rows.first()).toContainText(locale === "en" ? /\d+ products?|No products/ : /منتج|لا منتجات/);
    await expectNoSeriousA11yIssues(page);

    await page.goto(`/${locale}/admin/occasions`);
    await expect(page.locator('[data-slot="admin-catalog-row"]')).toHaveCount(8);
    // Each occasion row shows its photo (the illustrations became photos in the Zahra redesign).
    await expect(page.locator('[data-slot="admin-catalog-row"] img').first()).toBeAttached();
    await expectNoSeriousA11yIssues(page);
  }
  await page.goto(`/en/admin/categories/${categories[0].id}`);
  await expect(page.locator('[data-slot="catalog-slug"]')).toHaveText(categories[0].slug);
  await expect(textForm(page).locator('input[name="slug"], input[name="position"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: /add|delete|move/i })).toHaveCount(0);
  await expectNoSeriousA11yIssues(page);
  await page.goto(`/ar/admin/occasions/${occasions[0].id}`);
  await expectNoSeriousA11yIssues(page);
});

test("a new category name shows in the shop's links and filters (US6-2)", async ({ page }) => {
  const category = categories[0];
  await signUpAdminAndLogIn(page);
  await page.goto(`/ar/admin/categories/${category.id}`);
  await waitForHydration(page);
  const newName = `${category.name_ar} الجديدة`;
  await page.getByLabel("الاسم بالعربية").fill(newName);
  await textForm(page).getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByRole("status").filter({ hasText: "حُفظت الفئة" })).toBeVisible();
  const [row] = await sql<CategoryText>("select name_en, name_ar, slug, id from categories where id = $1", [category.id]);
  expect(row.name_ar).toBe(newName);
  expect(row.slug).toBe(category.slug);

  await page.goto("/ar/shop");
  await expect(page.locator("main")).toContainText(newName);
});

test("a new occasion description shows on its page and on the home page (US6-4)", async ({ page }) => {
  const occasion = occasions[0];
  await signUpAdminAndLogIn(page);
  await page.goto(`/en/admin/occasions/${occasion.id}`);
  await waitForHydration(page);
  const description = `Fresh flowers to welcome a new chapter, ${Date.now()}.`;
  await page.getByLabel("Description in English").fill(description);
  await textForm(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "The occasion is saved" })).toBeVisible();

  await page.goto(`/en/occasions/${occasion.slug}`);
  await expect(page.locator("main")).toContainText(description);
  await page.goto("/en");
  await expect(page.locator("main")).toContainText(occasion.name_en);
});

test("empty, too long and religious names are refused with field messages (FR-016, FR-017)", async ({ page }) => {
  await signUpAdminAndLogIn(page);
  await page.goto(`/en/admin/categories/${categories[1].id}`);
  await waitForHydration(page);
  await page.getByLabel("Name in English").fill("");
  await page.getByLabel("Name in Arabic").fill("ب".repeat(51));
  await textForm(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByLabel("Name in English")).toBeFocused();
  await expect(textForm(page)).toContainText("Fill in this field.");
  await expect(textForm(page)).toContainText("This is too long. Shorten it.");

  await page.getByLabel("Name in English").fill(categories[1].name_en);
  await page.getByLabel("Name in Arabic").fill("هدايا عيد الميلاد");
  await textForm(page).getByRole("button", { name: "Save" }).click();
  await expect(textForm(page)).toContainText("This text names an occasion the store doesn't feature");

  await page.goto(`/en/admin/occasions/${occasions[1].id}`);
  await waitForHydration(page);
  await page.getByLabel("Name in English").fill("Christmas");
  await textForm(page).getByRole("button", { name: "Save" }).click();
  await expect(textForm(page)).toContainText("This text names an occasion the store doesn't feature");
  const [row] = await sql<OccasionText>("select name_en from occasions where id = $1", [occasions[1].id]);
  expect(row.name_en).toBe(occasions[1].name_en);
});

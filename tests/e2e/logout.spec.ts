import type { Locator, Page } from "@playwright/test";
import { tabTo } from "./helpers/keyboard";
import { PASSWORD, expect, logIn, signUpAndVerify, test } from "./helpers/users";

function accountButton(page: Page, name: string): Locator {
  return page.getByRole("banner").getByRole("button", { name: `Account menu for ${name}` });
}

function loginLink(page: Page, name = "Log in"): Locator {
  return page.getByRole("banner").getByRole("link", { name });
}

test.describe("log out (US3)", () => {
  test("logging out from the account menu goes Home and shows 'Log in' (US3-1, FR-019)", async ({
    page,
  }) => {
    const { email, name } = await signUpAndVerify(page);
    await logIn(page, { email });
    await page.goto("/en/shop");

    await accountButton(page, name).click();
    await page.getByRole("menuitem", { name: "Log out" }).click();

    await expect(page).toHaveURL(/\/en$/);
    await expect(loginLink(page)).toBeVisible();
    await expect(accountButton(page, name)).toHaveCount(0);

    // Going Back must not show a stale logged-in header (US3-2).
    await page.goBack();
    await expect(loginLink(page)).toBeVisible();
    await expect(accountButton(page, name)).toHaveCount(0);
  });

  test("logging out in Arabic goes to the Arabic Home page", async ({ page }) => {
    const { email, name } = await signUpAndVerify(page);
    await logIn(page, { email });
    await page.goto("/ar/about");

    await page.getByRole("banner").getByRole("button", { name: `قائمة حساب ${name}` }).click();
    await page.getByRole("menuitem", { name: "تسجيل الخروج" }).click();

    await expect(page).toHaveURL(/\/ar$/);
    await expect(loginLink(page, "تسجيل الدخول")).toBeVisible();
  });

  test("logging out on one browser leaves other browsers logged in (US3-3)", async ({
    page,
    browser,
  }) => {
    const { email, name } = await signUpAndVerify(page);
    await logIn(page, { email });

    const otherContext = await browser.newContext();
    const other = await otherContext.newPage();
    await logIn(other, { email });
    await expect(accountButton(other, name)).toBeVisible();

    await accountButton(page, name).click();
    await page.getByRole("menuitem", { name: "Log out" }).click();
    await expect(loginLink(page)).toBeVisible();

    await other.reload();
    await expect(accountButton(other, name)).toBeVisible();
    await otherContext.close();
  });

  test("logging out from the mobile menu works at 375px", async ({ page }) => {
    const { email } = await signUpAndVerify(page);
    await logIn(page, { email });
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto("/en/contact");

    await page.getByRole("button", { name: "Open menu" }).click();
    await page.locator("#mobile-menu-panel").getByRole("button", { name: "Log out" }).click();

    await expect(page).toHaveURL(/\/en$/);
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.locator("#mobile-menu-panel").getByRole("link", { name: "Log in" })).toBeVisible();
  });

  test("the whole log in / log out flow works with only the keyboard (SC-008)", async ({ page }) => {
    const { email, name } = await signUpAndVerify(page);
    await page.goto("/en");
    await expect(loginLink(page)).toBeVisible();

    await tabTo(page, loginLink(page));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/en\/login/);

    await tabTo(page, page.getByLabel("Email"));
    await page.keyboard.type(email);
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Password", { exact: true })).toBeFocused();
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/en$/);

    const button = accountButton(page, name);
    await expect(button).toBeVisible();
    await tabTo(page, button);
    await page.keyboard.press("Enter");
    const myOrders = page.getByRole("menuitem", { name: "My orders" });
    const logOut = page.getByRole("menuitem", { name: "Log out" });
    await expect(myOrders).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(myOrders).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(logOut).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(loginLink(page)).toBeVisible();
    await expect(page).toHaveURL(/\/en$/);
  });
});

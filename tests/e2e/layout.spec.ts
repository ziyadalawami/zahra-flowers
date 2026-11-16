import { expect, test } from "@playwright/test";

/** [path, label of the nav item that should be marked current (null = none)] */
const PAGES: ReadonlyArray<readonly [string, string | null]> = [
  ["/en", "Home"],
  ["/en/shop", "Shop"],
  ["/en/occasions", "Occasions"],
  ["/en/occasions/sympathy", "Occasions"],
  ["/en/about", "About"],
  ["/en/contact", "Contact"],
  ["/en/cart", null],
  ["/en/login", null],
];

test.describe("shared layout (US1)", () => {
  for (const [path, activeLabel] of PAGES) {
    test(`${path} shows the shared header and footer`, async ({ page }) => {
      await page.goto(path);

      const banner = page.getByRole("banner");
      await expect(banner).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page).toHaveTitle(/ \| Flower Store$/);

      await expect(
        banner.getByRole("link", { name: "Flower Store", exact: true }),
      ).toHaveAttribute("href", "/en");
      await expect(banner.getByRole("link", { name: "Cart" })).toHaveAttribute(
        "href",
        "/en/cart",
      );
      await expect(banner.getByRole("link", { name: "Log in" })).toHaveAttribute(
        "href",
        path === "/en/login" ? "/en/login" : `/en/login?next=${encodeURIComponent(path)}`,
      );

      const mainNav = page.getByRole("navigation", { name: "Main navigation" });
      if (activeLabel) {
        await expect(mainNav.getByRole("link", { name: activeLabel })).toHaveAttribute(
          "aria-current",
          "page",
        );
      }
      await expect(mainNav.locator('[aria-current="page"]')).toHaveCount(activeLabel ? 1 : 0);

      await expect(page.getByRole("contentinfo")).toContainText(
        String(new Date().getFullYear()),
      );
    });
  }

  test("cart opens its coming-soon page and login opens the login page", async ({ page }) => {
    await page.goto("/en");
    await page.getByRole("banner").getByRole("link", { name: "Cart" }).click();
    await expect(page).toHaveURL(/\/en\/cart$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your cart");

    await page.getByRole("banner").getByRole("link", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/en\/login\?next=%2Fen%2Fcart$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Log in");
  });

  test("header is fully keyboard operable (SC-008, FR-019)", async ({ page }) => {
    await page.goto("/en");
    // The account area appears once the session check finishes.
    await expect(page.getByRole("banner").getByRole("link", { name: "Log in" })).toBeVisible();
    const focused = page.locator(":focus");
    const expectedOrder = [
      "Skip to main content",
      "Flower Store",
      "Home",
      "Shop",
      "Occasions",
      "About",
      "Contact",
      "Search products",
      "Search",
      "Switch to Arabic",
      "Log in",
      "Cart",
    ];

    for (const name of expectedOrder) {
      await page.keyboard.press("Tab");
      await expect(focused).toHaveAccessibleName(name);
      await expect(focused).toBeVisible();
    }

    await page.getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Shop" })
      .focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/en\/shop$/);
  });
});

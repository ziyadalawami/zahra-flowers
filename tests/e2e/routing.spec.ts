import { expect, test } from "@playwright/test";

const VALID_PATHS = ["", "/shop", "/about", "/contact", "/cart", "/login"];

function locationPath(location: string | undefined, baseURL: string | undefined) {
  return new URL(location ?? "", baseURL).pathname;
}

test.describe("redirects without a language code", () => {
  test("/ and /shop go to English without a remembered choice", async ({ request, baseURL }) => {
    const home = await request.get("/", { maxRedirects: 0 });
    expect(home.status()).toBe(307);
    expect(locationPath(home.headers().location, baseURL)).toBe("/en");

    const shop = await request.get("/shop", { maxRedirects: 0 });
    expect(shop.status()).toBe(307);
    expect(locationPath(shop.headers().location, baseURL)).toBe("/en/shop");
  });

  test("/ goes to the remembered language", async ({ request, baseURL }) => {
    const response = await request.get("/", {
      maxRedirects: 0,
      headers: { cookie: "NEXT_LOCALE=ar" },
    });
    expect(response.status()).toBe(307);
    expect(locationPath(response.headers().location, baseURL)).toBe("/ar");
  });
});

test.describe("not-found page (US5)", () => {
  test("English 404 keeps the layout and links home", async ({ page }) => {
    const response = await page.goto("/en/does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
    await expect(page.getByRole("main").getByRole("link", { name: "Back to home" })).toHaveAttribute(
      "href",
      "/en",
    );
  });

  test("Arabic 404 is translated and right-to-left", async ({ page }) => {
    const response = await page.goto("/ar/does-not-exist");
    expect(response?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("الصفحة غير موجودة");
  });

  test("unsupported language code ends on a 404 in English", async ({ page }) => {
    const response = await page.goto("/fr/shop");
    expect(response?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("unsupported language code uses the remembered language", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL });
    await context.addCookies([{ name: "NEXT_LOCALE", value: "ar", url: baseURL ?? "" }]);
    const page = await context.newPage();

    const response = await page.goto("/fr/shop");
    expect(response?.status()).toBe(404);
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await context.close();
  });
});

test.describe("valid pages", () => {
  for (const locale of ["en", "ar"]) {
    for (const path of VALID_PATHS) {
      test(`/${locale}${path} returns 200`, async ({ request }) => {
        const response = await request.get(`/${locale}${path}`, { maxRedirects: 0 });
        expect(response.status()).toBe(200);
      });
    }
  }
});

import { expect, test, type Page } from "@playwright/test";
import { waitForHydration } from "./helpers/checkout";

const COOKIE_NAME = "NEXT_LOCALE";
const ONE_DAY_SECONDS = 24 * 60 * 60;
const ENGLISH_UI_WORDS = /\b(Home|Shop|About|Contact|Cart|Log in)\b/;

async function expectDocument(page: Page, lang: string, dir: string) {
  const html = page.locator("html");
  await expect(html).toHaveAttribute("lang", lang);
  await expect(html).toHaveAttribute("dir", dir);
}

test.describe("switching language (US2)", () => {
  test("switches to Arabic on the same page and back", async ({ page }) => {
    await page.goto("/en/contact");
    // A click while the switch's Suspense boundary is still hydrating can be dropped.
    await waitForHydration(page);
    await page.getByRole("banner").getByRole("link", { name: "Switch to Arabic" }).click();

    await expect(page).toHaveURL(/\/ar\/contact$/);
    await expectDocument(page, "ar", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("لديك سؤال عن طلب؟ راسلنا");
    await expect(
      page.getByRole("banner").getByRole("link", { name: "التبديل إلى الإنجليزية" }),
    ).toHaveText(/EN/);

    await page
      .getByRole("banner")
      .getByRole("link", { name: "التبديل إلى الإنجليزية" })
      .click();
    await expect(page).toHaveURL(/\/en\/contact$/);
    await expectDocument(page, "en", "ltr");
  });

  test("serves RTL markup from the server (no flash of LTR)", async ({ request }) => {
    const html = await (await request.get("/ar")).text();
    expect(html).toMatch(/<html[^>]*\blang="ar"/);
    expect(html).toMatch(/<html[^>]*\bdir="rtl"/);
  });

  test("shows no English interface text in Arabic", async ({ page }) => {
    await page.goto("/ar");
    for (const region of [page.getByRole("banner"), page.getByRole("contentinfo")]) {
      expect(await region.innerText()).not.toMatch(ENGLISH_UI_WORDS);
    }
  });

  test("switches in under one second (SC-002)", async ({ page }) => {
    await page.goto("/en");
    const switchLink = page.getByRole("banner").getByRole("link", { name: "Switch to Arabic" });
    // Time the switch itself, on a page that has settled. Right after load the browser is still
    // painting the hero, and Playwright waits for the link to hold still before it clicks;
    // that wait is page-load time, not switch time.
    await expect(page.getByRole("banner").getByRole("link", { name: "Log in" })).toBeVisible();
    await (await switchLink.elementHandle())?.waitForElementState("stable");

    const started = Date.now();
    await switchLink.click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("باقات نربطها بأيدينا، وتصل في يومك");
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

test.describe("remembered preference (US3)", () => {
  test("first visit is English even with an Arabic browser", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, locale: "ar-SA" });
    const page = await context.newPage();

    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
    await expectDocument(page, "en", "ltr");
    expect(await context.cookies()).toEqual([]);
    await context.close();
  });

  test("the switch remembers Arabic for a year", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL });
    const page = await context.newPage();
    await page.goto("/en");
    await waitForHydration(page);
    await page.getByRole("banner").getByRole("link", { name: "Switch to Arabic" }).click();
    await expect(page).toHaveURL(/\/ar$/);

    const cookie = (await context.cookies()).find((c) => c.name === COOKIE_NAME);
    expect(cookie?.value).toBe("ar");
    expect(cookie?.path).toBe("/");
    expect(cookie?.expires ?? 0).toBeGreaterThanOrEqual(
      Date.now() / 1000 + 364 * ONE_DAY_SECONDS,
    );

    // A new browser session that only carries the cookie.
    const returning = await browser.newContext({ baseURL, storageState: await context.storageState() });
    const returningPage = await returning.newPage();
    await returningPage.goto("/");
    await expect(returningPage).toHaveURL(/\/ar$/);
    await returningPage.goto("/shop");
    await expect(returningPage).toHaveURL(/\/ar\/shop$/);

    await returning.close();
    await context.close();
  });

  test("opening a shared English link keeps the remembered choice", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL });
    await context.addCookies([{ name: COOKIE_NAME, value: "ar", url: baseURL ?? "" }]);
    const page = await context.newPage();

    await page.goto("/en/about");
    await expectDocument(page, "en", "ltr");
    const cookie = (await context.cookies()).find((c) => c.name === COOKIE_NAME);
    expect(cookie?.value).toBe("ar");
    await context.close();
  });

  test("an invalid remembered value falls back to English", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL });
    await context.addCookies([{ name: COOKIE_NAME, value: "fr", url: baseURL ?? "" }]);
    const page = await context.newPage();

    await page.goto("/");
    await expect(page).toHaveURL(/\/en$/);
    await context.close();
  });
});

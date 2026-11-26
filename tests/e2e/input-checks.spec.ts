import type { Browser, Page } from "@playwright/test";
import { fillAddressForm, SAMPLE_ADDRESS } from "./helpers/account";
import { captureForm, replayForm } from "./helpers/replay";
import { expect, logIn, randomIp, signUpAndVerify, sql, test } from "./helpers/users";

// specs/020-roles-security-hardening US4 (FR-022, FR-024–FR-026), research R5, R6.

test.describe.configure({ timeout: 120_000 });

const BROKEN_QUERIES = [
  "sort=__proto__",
  "sort=price-desc&page=-3",
  "page=999999999999",
  "page=abc",
  "min=abc&max=-1",
  "min=900000000000000000000&max=1",
  "min=%D9%A1%D9%A0&max=%D9%A0",
  "color=%3Cscript%3E&color=&color=red",
  `q=${"rose".repeat(250)}`,
  "q=%00%FF",
];

async function noJsTwin(browser: Browser, page: Page, baseURL: string | undefined): Promise<Page> {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    storageState: await page.context().storageState(),
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  return context.newPage();
}

test("broken shop and search options load the page with defaults, never an error (FR-025, US4-3)", async ({ page }) => {
  const [category] = await sql<{ slug: string }>("select slug from categories order by position limit 1");
  const [occasion] = await sql<{ slug: string }>("select slug from occasions order by position limit 1");
  const [product] = await sql<{ slug: string }>("select slug from products order by position limit 1");
  const paths = ["/en/shop", `/en/shop/${category.slug}`, `/en/occasions/${occasion.slug}`, `/ar/shop`, `/en/products/${product.slug}/reviews`];
  for (const path of paths) {
    for (const query of BROKEN_QUERIES) {
      const response = await page.goto(`${path}?${query}`);
      expect(response?.status(), `${path}?${query}`).toBe(200);
      await expect(page.getByRole("heading", { level: 1 }), `${path}?${query}`).toBeVisible();
    }
  }
});

test("an over-long field gets a translated field error and keeps the other entries (FR-024, US4-1)", async ({
  page,
  browser,
  baseURL,
}) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const twin = await noJsTwin(browser, page, baseURL);
  await twin.goto("/en/account/addresses/new");
  await fillAddressForm(twin, SAMPLE_ADDRESS);
  const form = twin.locator("form", { has: twin.locator('input[name="recipientName"]') }).first();
  const captured = await captureForm(form, form.locator('button[type="submit"]').last());

  const response = await replayForm(twin.request, captured, { overrides: { recipientName: "x".repeat(5000) } });
  expect(response.status()).toBe(200);
  const html = await response.text();
  expect(html).toMatch(/Please keep this to \d+ characters or fewer\./);
  expect(html).toContain(SAMPLE_ADDRESS.addressStreet);
  expect(await sql("select id from saved_addresses where user_id = (select id from users where email = $1)", [account.email.toLowerCase()])).toEqual([]);
  await twin.context().close();
});

test("posts bigger than their page allows are refused before they are read (FR-026)", async ({ page }) => {
  const twoMegabytes = "x".repeat(2 * 1024 * 1024);
  const cart = await page.request.post("/en/cart", { multipart: { locale: "en", filler: twoMegabytes }, maxRedirects: 0 });
  expect(cart.status()).toBe(413);

  // Photo pages take up to 11 MB, so the size check lets the same post through (the page then
  // refuses a guest as usual).
  const upload = await page.request.post("/en/admin/products/new", { multipart: { locale: "en", filler: twoMegabytes }, maxRedirects: 0 });
  expect(upload.status()).not.toBe(413);
});

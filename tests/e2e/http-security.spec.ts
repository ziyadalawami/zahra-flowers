import { addFromProductPage, cartCount } from "./helpers/cart";
import { captureForm, replayForm } from "./helpers/replay";
import { expect, logIn, randomIp, signUpAndVerify, test } from "./helpers/users";

// specs/020-roles-security-hardening US5 (FR-029–FR-034), research R7–R9,
// contracts/http-security.md. Runs against the production build the e2e server serves.

const EXPECTED_HEADERS: Record<string, string> = {
  "x-frame-options": "DENY",
  "content-security-policy": "frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "strict-transport-security": "max-age=63072000; includeSubDomains",
  "referrer-policy": "strict-origin-when-cross-origin",
};

const SESSION_COOKIE = /^(__Secure-)?better-auth\.session_token$/;

test("every response carries the browser protections and no X-Powered-By (FR-034)", async ({ page }) => {
  for (const path of ["/en", "/ar/shop", "/en/no-such-page", "/api/cart"]) {
    const response = await page.request.get(path, { maxRedirects: 0 });
    const headers = response.headers();
    for (const [name, value] of Object.entries(EXPECTED_HEADERS)) {
      expect(headers[name], `${name} on ${path}`).toBe(value);
    }
    expect(headers["x-powered-by"], path).toBeUndefined();
  }
});

test("the login and guest cart cookies are hidden from scripts and other sites (US5-1, US5-6)", async ({ page }) => {
  await addFromProductPage(page, "sunset-tulips");
  const cart = (await page.context().cookies()).find((cookie) => cookie.name === "cart_token");
  expect(cart, "the guest cart cookie").toBeTruthy();
  expect(cart?.httpOnly).toBe(true);
  expect(cart?.sameSite).toBe("Lax");
  expect(cart?.path).toBe("/");
  expect(cart?.value).toMatch(/^[A-Za-z0-9_-]{43}$/);

  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const session = (await page.context().cookies()).find((cookie) => SESSION_COOKIE.test(cookie.name));
  expect(session, "the session cookie").toBeTruthy();
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  // The e2e server runs on http://localhost, so the Secure flag (and the __Secure- prefix) is off
  // here; tests/unit/cookie-settings.test.ts checks that https turns it on.
  expect(session?.secure).toBe(false);
});

test("after logging out, the old session cookie no longer works (US5-2, FR-031)", async ({ page, browser, baseURL }) => {
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const session = (await page.context().cookies()).find((cookie) => SESSION_COOKIE.test(cookie.name));
  expect(session).toBeTruthy();

  const signOut = await page.request.post("/api/auth/sign-out", { data: {}, headers: { origin: baseURL ?? "" } });
  expect(signOut.ok()).toBe(true);

  // Another browser that copied the old cookie is a guest.
  const replay = await browser.newContext({ baseURL });
  if (session) await replay.addCookies([session]);
  const answer = await replay.request.get("/api/auth/get-session");
  expect(JSON.stringify(await answer.json().catch(() => null))).not.toContain(account.email.toLowerCase());
  await replay.close();
});

test("forms and sign-out posted from another website change nothing (US5-5, FR-032)", async ({ page, browser, baseURL }) => {
  // A store form replayed from another origin.
  const noJs = await browser.newContext({ baseURL, javaScriptEnabled: false, extraHTTPHeaders: { "X-Forwarded-For": randomIp() } });
  const guest = await noJs.newPage();
  await guest.goto("/en/products/sunset-tulips");
  const form = guest.locator('[data-slot="add-to-cart"]');
  const captured = await captureForm(form, form.locator('button[type="submit"]').last());
  const crossSite = await replayForm(guest.request, captured, { headers: { origin: "https://evil.example" } });
  expect(crossSite.ok(), "a cross-site action post is refused").toBe(false);
  expect(await cartCount(guest)).toBe(0);
  await noJs.close();

  // Sign-out from another origin leaves the session alone.
  const account = await signUpAndVerify(page);
  await logIn(page, { email: account.email });
  const refused = await page.request.post("/api/auth/sign-out", { data: {}, headers: { origin: "https://evil.example" } });
  expect(refused.ok()).toBe(false);
  const still = await page.request.get("/api/auth/get-session");
  expect(JSON.stringify(await still.json())).toContain(account.email.toLowerCase());
});

import type { Page } from "@playwright/test";
import { waitForEmail } from "./helpers/outbox";
import {
  PASSWORD,
  expect,
  expireEmailThrottle,
  logIn,
  signUp,
  signUpAndVerify,
  sql,
  test,
  uniqueEmail,
} from "./helpers/users";

const DAY_S = 24 * 60 * 60;

/** Submits the login form once, without waiting for any particular result. */
async function submitLogin(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/en/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

/** Session expiry times in epoch milliseconds (read as UTC, whatever the machine's time zone). */
async function sessionExpiry(email: string): Promise<number[]> {
  const rows = await sql<{ expires_ms: string }>(
    `select (extract(epoch from s.expires_at at time zone 'UTC') * 1000)::bigint as expires_ms
     from sessions s join users u on u.id = s.user_id where u.email = $1 order by s.expires_at`,
    [email.toLowerCase()],
  );
  return rows.map((row) => Number(row.expires_ms));
}

test.describe("log in (US2)", () => {
  test("logging in from /en/shop returns to /en/shop and shows the account menu (US2-1, US2-2)", async ({
    page,
  }) => {
    const { email, name } = await signUpAndVerify(page, { name: "Layla" });
    await page.goto("/en/shop");
    const banner = page.getByRole("banner");
    await banner.getByRole("link", { name: "Log in" }).click();
    await expect(page).toHaveURL("/en/login?next=%2Fen%2Fshop");

    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByRole("button", { name: "Log in", exact: true }).click();

    await expect(page).toHaveURL(/\/en\/shop$/);
    await expect(banner.getByRole("button", { name: `Account menu for ${name}` })).toBeVisible();
    await expect(banner.getByRole("link", { name: "Log in" })).toHaveCount(0);
  });

  test("without `next` login goes Home; the mobile menu shows the account (US2-2, FR-020)", async ({
    page,
  }) => {
    const { email, name } = await signUpAndVerify(page, { name: "Omar" });
    await logIn(page, { email });
    await expect(page).toHaveURL(/\/en$/);

    await page.setViewportSize({ width: 375, height: 800 });
    await page.getByRole("button", { name: "Open menu" }).click();
    const panel = page.locator("#mobile-menu-panel");
    await expect(panel).toContainText(name);
    await expect(panel).toContainText(email);
    await expect(panel.getByRole("button", { name: "Log out" })).toBeVisible();
    await expect(page.getByRole("banner").getByRole("link", { name: "Log in" })).toHaveCount(0);
  });

  test("wrong password and unknown email show the same error (US2-3, FR-013)", async ({ page }) => {
    const { email } = await signUpAndVerify(page);
    const alert = page.getByRole("main").getByRole("alert");

    await submitLogin(page, email, "wrong-password-1");
    await expect(alert).toContainText("The email or password is incorrect.");
    await expect(alert.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute(
      "href",
      "/en/forgot-password",
    );
    const knownText = await alert.innerText();

    await submitLogin(page, uniqueEmail("nobody"), "wrong-password-1");
    await expect(alert).toContainText("The email or password is incorrect.");
    expect(await alert.innerText()).toBe(knownText);
  });

  test("an unverified account must verify first, but only with the right password (US2-4, FR-014)", async ({
    page,
  }) => {
    const before = Date.now() - 1000;
    const { email } = await signUp(page);
    await waitForEmail(email, "verification", { after: before });
    const alert = page.getByRole("main").getByRole("alert");

    await submitLogin(page, email, "wrong-password-1");
    await expect(alert).toContainText("The email or password is incorrect.");

    await submitLogin(page, email, PASSWORD);
    await expect(alert).toContainText("Please verify your email address before logging in.");
    await expect(page).toHaveURL(/\/en\/login/);
    await expect(page.getByRole("banner").getByRole("link", { name: "Log in" })).toBeVisible();
    expect(await sessionExpiry(email)).toHaveLength(0);
  });

  test("the resend button on the unverified error sends a new email (US2-4)", async ({ page }) => {
    const { email } = await signUp(page);
    await expireEmailThrottle(email);
    await submitLogin(page, email, PASSWORD);
    const alert = page.getByRole("main").getByRole("alert");
    await expect(alert).toContainText("Please verify your email address before logging in.");

    const before = Date.now() - 1000;
    await alert.getByRole("button", { name: "Resend verification email" }).click();
    await expect(page.getByRole("main").getByRole("status")).toBeVisible();
    await waitForEmail(email, "verification", { after: before });
  });

  test("the session lasts 30 days, is HttpOnly, and is not extended by use (US2-5, FR-017)", async ({
    page,
    context,
  }) => {
    const { email, name } = await signUpAndVerify(page);
    await logIn(page, { email });
    const loggedInAt = Date.now() / 1000;

    const cookie = (await context.cookies()).find((c) => c.name.endsWith("session_token"));
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe("Lax");
    expect(Math.abs((cookie?.expires ?? 0) - (loggedInAt + 30 * DAY_S))).toBeLessThan(120);
    const [rowExpiry] = await sessionExpiry(email);
    expect(Math.abs(rowExpiry / 1000 - (loggedInAt + 30 * DAY_S))).toBeLessThan(120);

    // A new tab in the same browser is logged in too.
    const other = await context.newPage();
    for (const path of ["/en/shop", "/en/about", "/en"]) {
      await other.goto(path);
      await expect(
        other.getByRole("banner").getByRole("button", { name: `Account menu for ${name}` }),
      ).toBeVisible();
    }

    const cookieAfter = (await context.cookies()).find((c) => c.name.endsWith("session_token"));
    expect(cookieAfter?.expires).toBe(cookie?.expires);
    expect(await sessionExpiry(email)).toEqual([rowExpiry]);
  });

  // `isAdmin` was added by specs/008-admin-panel contracts/routes.md for the account menu's link.
  test("get-session returns only the public fields (contracts/routes.md)", async ({ page }) => {
    const { email, name } = await signUpAndVerify(page);
    await logIn(page, { email });

    const response = await page.request.get("/api/auth/get-session");
    expect(response.headers()["cache-control"]).toContain("no-store");
    const body: unknown = await response.json();
    expect(body).toEqual({
      user: { id: expect.any(String), name, email, isAdmin: false },
      session: { expiresAt: expect.any(String) },
    });
    expect(JSON.stringify(body)).not.toContain("token");
  });

  test("auth pages redirect a logged-in user Home (FR-018)", async ({ page }) => {
    const { email } = await signUpAndVerify(page);
    await logIn(page, { email });
    for (const path of ["/en/login", "/en/signup", "/en/forgot-password"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/en$/);
    }
  });

  test("an off-site `next` lands on Home (FR-016)", async ({ page }) => {
    const { email } = await signUpAndVerify(page);
    await logIn(page, { email, next: "//evil.com" });
    await expect(page).toHaveURL(/\/en$/);
  });

  test("the account menu works with the keyboard and closes on outside click (FR-021)", async ({
    page,
  }) => {
    const { email, name } = await signUpAndVerify(page);
    await logIn(page, { email });
    const button = page.getByRole("button", { name: `Account menu for ${name}` });
    const menu = page.getByRole("menu");
    const myAccount = page.getByRole("menuitem", { name: "My account" });
    const myOrders = page.getByRole("menuitem", { name: "My orders" });
    const logOut = page.getByRole("menuitem", { name: "Log out" });

    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(menu).toContainText(email);
    // 009-user-profile makes "My account" the first item, before 007's "My orders"; the arrow
    // keys move between items and wrap around.
    await expect(myAccount).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(myOrders).toBeFocused();
    // 016's "My wishlist" and 017's "My reviews" follow "My orders".
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "My wishlist" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "My reviews" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(logOut).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(myAccount).toBeFocused();
    await page.keyboard.press("End");
    await expect(logOut).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    await page.keyboard.press("ArrowDown");
    await expect(myAccount).toBeFocused();
    // Any click outside the menu; the top corner of the page content is always plain space.
    await page.getByRole("main").click({ position: { x: 8, y: 8 } });
    await expect(menu).toBeHidden();
    await expect(button).toHaveAttribute("aria-expanded", "false");
  });

  test("a 100-character name never causes horizontal scrolling (FR-022)", async ({ page }) => {
    const name = "N".repeat(100);
    const { email } = await signUpAndVerify(page, { name });
    await logIn(page, { email });

    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 800 });
      if (width === 320) {
        await page.getByRole("button", { name: "Open menu" }).click();
        await expect(page.locator("#mobile-menu-panel")).toContainText(name);
      } else {
        await page.getByRole("button", { name: `Account menu for ${name}` }).click();
        await expect(page.getByRole("menu")).toContainText(name);
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
      await page.keyboard.press("Escape");
    }
  });
});

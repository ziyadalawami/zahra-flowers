import type { Browser, Page } from "@playwright/test";
import { linkPath, waitForEmail } from "./helpers/outbox";
import { answerFakeGoogle, providerIds } from "./helpers/google";
import { captureForm, noJsForm, replayForm, type CapturedForm } from "./helpers/replay";
import { expect, findUser, PASSWORD, randomIp, signUpAndVerify, test, uniqueEmail } from "./helpers/users";

// specs/020-roles-security-hardening FR-036, SC-009, research R10. Each auth form is posted 20
// times as a plain form post (what a browser without JavaScript, or a script, sends). Before the
// fix, such a post to a `.bind()`-bound action never answered and kept a CPU core busy.
//
// The form is read from the page's HTML rather than filled in on screen: the (auth) pages have a
// `loading.tsx`, so without JavaScript their streamed content stays hidden behind "Loading…"
// (CLAUDE.md "No loading.tsx"). The server's answer is checked in the response body instead.

const SUBMITS = 20;
const LIMIT_TEXT = "Too many attempts|Please wait";

test.describe.configure({ timeout: 180_000 });

/** The auth form on `path`, as a JavaScript-off browser would post it, from a fresh client IP. */
function authForm(browser: Browser, baseURL: string | undefined, path: string) {
  return noJsForm(browser, { baseURL, path, ip: randomIp() });
}

/** Posts the form 20 times; every answer must be a normal page containing `answer`. */
async function postRepeatedly(
  page: Page,
  form: CapturedForm,
  fields: () => Record<string, string>,
  answer: RegExp,
): Promise<void> {
  for (let attempt = 0; attempt < SUBMITS; attempt += 1) {
    const response = await replayForm(page.request, form, { extra: fields() });
    expect(response.status(), `submit ${attempt + 1}`).toBe(200);
    expect(await response.text(), `submit ${attempt + 1}`).toMatch(answer);
  }
  await page.context().close();
}

test("login answers every plain form post", async ({ browser, baseURL }) => {
  const { page, form } = await authForm(browser, baseURL, "/en/login");
  const email = uniqueEmail("nojs-login");
  await postRepeatedly(
    page,
    form,
    () => ({ email, password: "wrong-password-1" }),
    new RegExp(`The email or password is incorrect|${LIMIT_TEXT}`),
  );
});

test("sign-up answers every plain form post", async ({ browser, baseURL }) => {
  const { page, form } = await authForm(browser, baseURL, "/en/signup");
  await postRepeatedly(
    page,
    form,
    () => ({ name: "Nour", email: uniqueEmail("nojs-signup"), password: PASSWORD }),
    new RegExp(`Check your email|${LIMIT_TEXT}`),
  );
});

test("forgot password answers every plain form post", async ({ browser, baseURL }) => {
  const { page, form } = await authForm(browser, baseURL, "/en/forgot-password");
  await postRepeatedly(
    page,
    form,
    () => ({ email: uniqueEmail("nojs-forgot") }),
    new RegExp(`Check your email|${LIMIT_TEXT}`),
  );
});

test("reset password answers every plain form post", async ({ page: setup, browser, baseURL }) => {
  const { email } = await signUpAndVerify(setup);
  const before = Date.now() - 1000;
  await setup.goto("/en/forgot-password");
  await setup.getByLabel("Email").fill(email);
  await setup.getByRole("button", { name: "Send reset link" }).click();
  const link = linkPath(await waitForEmail(email, "passwordReset", { after: before }));

  const { page, form } = await authForm(browser, baseURL, link);
  await postRepeatedly(
    page,
    form,
    () => ({ password: "new-flowers-456", confirmPassword: "something-else-1" }),
    /The passwords do not match/,
  );
});

test("resend verification answers every plain form post", async ({ browser, baseURL }) => {
  const { page, form } = await authForm(browser, baseURL, "/en/verify-email/not-a-real-token");
  await postRepeatedly(
    page,
    form,
    () => ({ email: uniqueEmail("nojs-resend") }),
    new RegExp(`If this address needs verifying, we(&#x27;|')ve sent a new link|${LIMIT_TEXT}`),
  );
});

test("the Google button works as a plain form post (specs/021-google-login FR-005)", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    extraHTTPHeaders: { "X-Forwarded-For": randomIp() },
  });
  const page = await context.newPage();
  await page.goto("/en/login");
  const google = page.locator('form[data-slot="google-login"]');
  await expect(google).toBeAttached();
  const form = await captureForm(google, google.locator('button[type="submit"]'));

  // The action answers the plain post with a redirect to (fake) Google; cookies stay in the context.
  const response = await replayForm(page.request, form);
  expect(response.status()).toBe(303);
  const location = response.headers().location ?? "";
  expect(location).toContain("/test-google/authorize");

  const email = uniqueEmail("nojs-google");
  await page.goto(location);
  await answerFakeGoogle(page, { email, name: "Salma" });
  await expect(page).toHaveURL(/\/en$/);
  expect(await findUser(email)).toMatchObject({ name: "Salma", email_verified: true });
  expect(await providerIds(email)).toEqual(["google"]);
  await context.close();
});

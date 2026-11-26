import type { APIResponse } from "@playwright/test";
import { deviceKeyFor } from "./helpers/cart";
import { continueToReview, customerWithCart, fillCheckoutDetails, waitForHydration } from "./helpers/checkout";
import { applyCode, couponError, createCoupon, discountRow } from "./helpers/coupons";
import { countEmails } from "./helpers/outbox";
import { noJsForm, replayForm } from "./helpers/replay";
import { insertReviewer } from "./helpers/reviews";
import { expect, randomIp, sql, test, uniqueEmail } from "./helpers/users";

// specs/020-roles-security-hardening US3 (FR-015–FR-019), research R3, contracts/rate-limits.md.
// Each test uses its own client IP, so it starts with a clean device count. When a window ends is
// covered by the unit tests (tests/unit/throttle.test.ts), not by waiting here.

test.describe.configure({ timeout: 180_000 });

const MINUTES_MESSAGE = /Too many attempts\. Try again in \d+ minutes?\./;

/** The translated refusal in a response, so two answers can be compared word for word. */
async function refusalText(response: APIResponse): Promise<string> {
  const match = (await response.text()).match(MINUTES_MESSAGE);
  expect(match, "the response says how many minutes to wait").not.toBeNull();
  return match?.[0] ?? "";
}

test("a device can send 5 sign-ups an hour; the 6th is refused and sends nothing (US3-2)", async ({ browser, baseURL }) => {
  const { page, form } = await noJsForm(browser, { baseURL, path: "/en/signup", ip: randomIp() });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await replayForm(page.request, form, {
      extra: { name: "Rana", email: uniqueEmail("limit-signup"), password: "flowers-123" },
    });
    expect(await response.text()).toContain("Check your email");
  }

  const sixth = uniqueEmail("limit-signup-6");
  const refused = await replayForm(page.request, form, { extra: { name: "Rana", email: sixth, password: "flowers-123" } });
  expect(await refusalText(refused)).toMatch(/Try again in (59|60) minutes/);
  expect(await sql("select id from users where email = $1", [sixth])).toEqual([]);
  expect(await countEmails(sixth, "verification")).toBe(0);
  await page.context().close();
});

test("a device can send 5 reset requests in 15 minutes, for any addresses; the answer never reveals an account (US3-3, US3-4)", async ({
  browser,
  baseURL,
}) => {
  const known = (await insertReviewer("Known")).email;
  const { page, form } = await noJsForm(browser, { baseURL, path: "/en/forgot-password", ip: randomIp() });
  for (const email of [known, uniqueEmail("r1"), uniqueEmail("r2"), uniqueEmail("r3"), uniqueEmail("r4")]) {
    const response = await replayForm(page.request, form, { extra: { email } });
    expect(await response.text()).toContain("Check your email");
  }

  const knownTwo = (await insertReviewer("Known two")).email;
  const forKnown = await refusalText(await replayForm(page.request, form, { extra: { email: knownTwo } }));
  const forUnknown = await refusalText(await replayForm(page.request, form, { extra: { email: uniqueEmail("r6") } }));
  expect(forKnown).toBe(forUnknown);
  expect(await countEmails(knownTwo, "passwordReset")).toBe(0);
  await page.context().close();
});

test("a device can send 5 verification resends in 15 minutes; the answer never reveals an account (US3-7)", async ({
  browser,
  baseURL,
}) => {
  const { page, form } = await noJsForm(browser, { baseURL, path: "/en/verify-email/not-a-real-token", ip: randomIp() });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await replayForm(page.request, form, { extra: { email: uniqueEmail("v") } });
  }
  const known = (await insertReviewer("Known")).email;
  const forKnown = await refusalText(await replayForm(page.request, form, { extra: { email: known } }));
  const forUnknown = await refusalText(await replayForm(page.request, form, { extra: { email: uniqueEmail("v6") } }));
  expect(forKnown).toBe(forUnknown);
  await page.context().close();
});

test("the sign-up refusal is in Arabic with Western digits (US3-7, SC-008)", async ({ browser, baseURL }) => {
  const { page, form } = await noJsForm(browser, { baseURL, path: "/ar/signup", ip: randomIp() });
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await replayForm(page.request, form, { extra: { name: "رنا", email: uniqueEmail("ar-limit"), password: "flowers-123" } });
  }
  const html = await (
    await replayForm(page.request, form, { extra: { name: "رنا", email: uniqueEmail("ar-limit-6"), password: "flowers-123" } })
  ).text();
  const message = html.match(/محاولات كثيرة جداً\. حاول مرة أخرى بعد [^.<]+\./)?.[0] ?? "";
  expect(message).toMatch(/[0-9]+ دقيقة/);
  expect(message).not.toMatch(/[٠-٩]/);
  await page.context().close();
});

test.describe("coupons", () => {
  const ip = randomIp();
  test.use({ extraHTTPHeaders: { "X-Forwarded-For": ip } });

  test("30 failed codes from one device, across accounts, stop every account on it (US3-6)", async ({ page }) => {
    const good = await createCoupon();
    await customerWithCart(page, [["sunset-tulips", 1]]);
    await page.goto("/en/checkout");
    await fillCheckoutDetails(page);
    await continueToReview(page);
    await waitForHydration(page);

    // 29 failures by two other accounts on this device, then this customer's first failure.
    const others = [(await insertReviewer("Other one")).email, (await insertReviewer("Other two")).email];
    for (let n = 0; n < 29; n += 1) {
      await sql(
        `insert into coupon_attempt_failures (id, user_id, device_key, created_at)
         values ($1, (select id from users where email = $2), $3, now())`,
        [`e2ecaf${n}${Date.now()}`, others[n % 2], deviceKeyFor(ip)],
      );
    }
    await applyCode(page, "WRONG-DEVICE-CODE");
    await expect(couponError(page)).toContainText("isn't valid");

    // This customer has failed only once, but the device has reached 30.
    await applyCode(page, good.code);
    await expect(couponError(page)).toContainText(/Too many codes tried\. Try again in 1[45] minutes\./);
    await expect(discountRow(page)).toHaveCount(0);
  });
});

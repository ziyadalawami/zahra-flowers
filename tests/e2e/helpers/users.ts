import { createHmac, randomBytes, randomInt } from "node:crypto";
import { test as base, expect, type Page } from "@playwright/test";
import pg from "pg";
import { linkPath, waitForEmail } from "./outbox";

export const PASSWORD = "flowers-123";

/** A fresh address per test, so tests never share accounts (research R14). */
export function uniqueEmail(prefix = "user"): string {
  return `${prefix}-${Date.now()}-${randomBytes(4).toString("hex")}@example.com`;
}

/** An address the `file` transport refuses to send to (contracts/emails.md). */
export function failingEmail(): string {
  return `fail-${Date.now()}-${randomBytes(4).toString("hex")}@send-fail.test`;
}

export function randomIp(): string {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

/**
 * Every test gets its own client IP, so failed logins in one test never throttle another
 * (research R6 "E2E tests").
 */
export const test = base.extend({
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ "X-Forwarded-For": randomIp() });
  },
});

export { expect };

// --- Database access for arranging and checking state (parameterized SQL only) ---

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });

export async function sql<T extends pg.QueryResultRow>(text: string, params: unknown[] = []) {
  return (await pool.query<T>(text, params)).rows;
}

export async function findUser(email: string) {
  const rows = await sql<{ id: string; name: string; email_verified: boolean; locale: string }>(
    "select id, name, email_verified, locale from users where email = $1",
    [email.toLowerCase()],
  );
  return rows[0] ?? null;
}

export async function countSessions(email: string): Promise<number> {
  const rows = await sql<{ count: string }>(
    "select count(*) from sessions s join users u on u.id = s.user_id where u.email = $1",
    [email.toLowerCase()],
  );
  return Number(rows[0].count);
}

function emailKey(email: string): string {
  return createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "")
    .update(`email:${email.trim().toLowerCase()}`)
    .digest("hex");
}

/** Moves this address's email throttle events back, so the next request isn't "too soon". */
export async function expireEmailThrottle(email: string): Promise<void> {
  await sql(
    "update auth_throttle_events set created_at = created_at - interval '2 minutes' where email_key = $1",
    [emailKey(email)],
  );
}

/**
 * Makes this address's emails look `secondsAgo` old, so a test can watch the 60-second wait run
 * out quickly. The time comes from this machine's clock, like the app's (the database container's
 * clock can drift from it), and is written as UTC without a zone, as Prisma stores it.
 */
export async function setEmailThrottleAge(email: string, secondsAgo: number): Promise<void> {
  const sentAt = new Date(Date.now() - secondsAgo * 1000).toISOString().replace("Z", "");
  await sql("update auth_throttle_events set created_at = $2::timestamp where email_key = $1", [
    emailKey(email),
    sentAt,
  ]);
}

/** Makes every reset link of this account expired (FR-024). */
export async function expireResetLinks(email: string): Promise<void> {
  await sql(
    `update verifications set expires_at = now() - interval '1 minute'
     where identifier like 'reset-password:%' and value = (select id from users where email = $1)`,
    [email.toLowerCase()],
  );
}

/** Signs a verification token like Better Auth does (HS256 with the shared secret). */
export function signVerificationToken(payload: Record<string, unknown>, secret?: string): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256" });
  const body = encode(payload);
  const signature = createHmac("sha256", secret ?? process.env.BETTER_AUTH_SECRET ?? "")
    .update(`${header}.${body}`)
    .digest("base64url");
  return `${header}.${body}.${signature}`;
}

// --- UI flows ---

export async function fillSignUp(
  page: Page,
  { name, email, password = PASSWORD }: { name: string; email: string; password?: string },
): Promise<void> {
  await page.getByLabel(/^(Name|الاسم)$/).fill(name);
  await page.getByLabel(/^(Email|البريد الإلكتروني)$/).fill(email);
  await page.getByLabel(/^(Password|كلمة المرور)$/).fill(password);
}

/** Signs up through the UI and waits for the "check your email" panel. */
export async function signUp(
  page: Page,
  { locale = "en", name = "Sara", email = uniqueEmail(), password = PASSWORD } = {},
): Promise<{ email: string; name: string; password: string }> {
  await page.goto(`/${locale}/signup`);
  await waitForAuthFormHydration(page);
  await fillSignUp(page, { name, email, password });
  await page.getByRole("button", { name: locale === "en" ? "Create account" : "إنشاء الحساب" }).click();
  await expect(page.getByRole("status")).toContainText(email);
  return { email, name, password };
}

/** Signs up and verifies through the newest verification email. */
export async function signUpAndVerify(
  page: Page,
  options: { locale?: "en" | "ar"; name?: string; email?: string; password?: string } = {},
): Promise<{ email: string; name: string; password: string }> {
  const before = Date.now() - 1000;
  const account = await signUp(page, options);
  const email = await waitForEmail(account.email, "verification", { after: before });
  await page.goto(linkPath(email));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    options.locale === "ar" ? "تم تأكيد بريدك الإلكتروني" : "Your email is verified",
  );
  return account;
}

/**
 * Waits until the page is hydrated (like `waitForHydration` in ./checkout, which imports this
 * file). An auth form submitted before hydration is a plain post to a `.bind()`-bound action,
 * which never answers (CLAUDE.md "Forms"), so the test would sit on the form until it times out.
 */
export async function waitForAuthFormHydration(page: Page): Promise<void> {
  const javaScriptOn = await page.evaluate(() => "__next_f" in self).catch(() => false);
  if (!javaScriptOn) return;
  await expect(page.locator('[data-slot="cart-toasts"]')).toBeAttached();
  await page.waitForFunction(() => document.readyState === "complete");
}

/** Logs in from the login page (optionally with a return path) and waits to leave it. */
export async function logIn(
  page: Page,
  { email, password = PASSWORD, next }: { email: string; password?: string; next?: string },
): Promise<void> {
  await page.goto(next ? `/en/login?next=${encodeURIComponent(next)}` : "/en/login");
  await waitForAuthFormHydration(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
